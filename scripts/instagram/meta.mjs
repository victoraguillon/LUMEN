// scripts/instagram/meta.mjs
// Cliente mínimo de la Instagram Graph API (vía oficial de Meta, sin
// contraseñas): verificación de la cuenta/token y publicación de historias,
// reels (Fase 2) y carruseles (Fase 3), reutilizando createContainer(),
// waitContainerReady() y publishContainer() de este mismo módulo.

export class MetaError extends Error {
  constructor(message, payload) {
    super(message);
    this.payload = payload;
  }
}

export class InstagramMeta {
  constructor({ userId, token, version, fetchImpl } = {}) {
    this.userId = userId;
    this.token = token;
    this.version = version || process.env.GRAPH_API_VERSION || "v21.0";
    this.fetch = fetchImpl || fetch;
    if (!this.userId || !this.token) {
      throw new MetaError("Faltan credenciales: IG_USER_ID e INSTAGRAM_ACCESS_TOKEN (GitHub Secrets).");
    }
  }

  async graph(path, { method = "GET", params = {} } = {}) {
    const url = new URL(`https://graph.facebook.com/${this.version}/${path}`);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
    url.searchParams.set("access_token", this.token);
    let res;
    try {
      res = method === "GET"
        ? await this.fetch(url)
        : await this.fetch(url, { method, headers: { "Content-Type": "application/x-www-form-urlencoded" } });
    } catch (err) {
      throw new MetaError(`Sin conexión con graph.facebook.com (${path}): ${err.message}`);
    }
    const text = await res.text();
    let data = {};
    try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 300) }; }
    if (!res.ok || data.error) {
      const e = data.error || {};
      // Diagnóstico accionable en el log de Actions (sin exponer el token).
      let hint = "";
      if (e.code === 200 || /api access blocked/i.test(e.message || "") || /ads_management|permission/i.test(e.message || "")) {
        hint =
          " · La app de Meta no tiene permiso sobre esta cuenta: regenera el token con la app LUMEN y los permisos instagram_basic + instagram_content_publish, " +
          "con un usuario que sea rol de la app (y con tarea MANAGE/CREATE_CONTENT en la Página vinculada); prueba el mismo token en el Graph API Explorer para confirmar.";
      } else if (e.code === 190) {
        hint = " · Token caducado o inválido: genera uno nuevo de larga duración (~60 días) y actualiza INSTAGRAM_ACCESS_TOKEN.";
      } else if (e.code === 10 || /not approved|advanced access/i.test(e.message || "")) {
        hint = " · Falta aprobación (App Review / Advanced Access) o la app está en modo desarrollo para este usuario.";
      }
      throw new MetaError(
        `Graph API ${method} ${path} → HTTP ${res.status}` +
          (e.message ? `: ${e.message} (código ${e.code || "?"})${hint}` : ` → ${text.slice(0, 300)}`),
        data
      );
    }
    return data;
  }

  // Fase 0: confirma que el ID es la cuenta de Instagram vinculada y que el
  // token sirve. Devuelve usuario sin exponer jamás el token. OJO: en el
  // nodo IG vía Facebook Login no existe el campo `account_type` (solo está
  // en Instagram Login); pedirlo devuelve error #100 y tumba la verificación.
  async verify() {
    const [ig, me] = await Promise.all([
      this.graph(`${this.userId}`, {
        params: { fields: "id,username,name,media_count" },
      }),
      this.graph("me", { params: { fields: "id,name" } }).catch((e) => ({ error: e.message })),
    ]);
    return { ig, me };
  }

  async createContainer(params) {
    const data = await this.graph(`${this.userId}/media`, { method: "POST", params });
    if (!data.id) throw new MetaError("La API no devolvió el ID del contenedor", data);
    return data.id;
  }

  // REELS/carrueles: hay que esperar el procesamiento antes de publicar.
  async waitContainerReady(containerId, { timeoutMs = 10 * 60 * 1000, pollMs = 15000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const data = await this.graph(`${containerId}`, {
        params: { fields: "id,status_code,status" },
      });
      if (data.status_code === "FINISHED") return data;
      if (data.status_code === "ERROR") {
        throw new MetaError(`Meta no pudo procesar el contenedor ${containerId}: ${data.status || "ERROR"}`, data);
      }
      if (Date.now() > deadline) {
        throw new MetaError(`Tiempo agotado esperando el contenedor ${containerId} (estado: ${data.status_code || "?"})`);
      }
      await new Promise((r) => setTimeout(r, pollMs));
    }
  }

  async publishContainer(containerId) {
    const data = await this.graph(`${this.userId}/media_publish`, {
      method: "POST",
      params: { creation_id: containerId },
    });
    if (!data.id) throw new MetaError("La API no devolvió el ID de la publicación", data);
    return data.id;
  }

  // Historia (Fase 1). Las historias no llevan caption en la API.
  async publishStory(imageUrl, { preview = false } = {}) {
    const containerId = await this.createContainer({
      image_url: imageUrl,
      media_type: "STORIES",
    });
    if (preview) return { containerId, mediaId: null, preview: true };
    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await this.waitContainerReady(containerId);
        const mediaId = await this.publishContainer(containerId);
        return { containerId, mediaId, preview: false };
      } catch (e) {
        lastError = e;
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
    throw new MetaError(
      `Graph API POST /media_publish → HTTP ${lastError?.payload?.raw?.slice(0, 100) || "unknown"}: the container ${containerId} could not be published after 3 attempts`,
      lastError?.payload
    );
  }

  // Reel (Fase 2). El vídeo debe estar en una URL pública accesible por Meta;
  // se crea el contenedor, se espera su procesamiento (status_code) y se
  // publica. En preview se crea y valida el contenedor sin publicar.
  async publishReel(videoUrl, { caption = "", thumbOffsetMs = 1000, preview = false, shareToFeed = true, timeoutMs, pollMs } = {}) {
    const containerId = await this.createContainer({
      media_type: "REELS",
      video_url: videoUrl,
      caption: String(caption || "").slice(0, 2200),
      thumb_offset: String(Math.max(0, Math.round(thumbOffsetMs))),
      share_to_feed: shareToFeed ? "true" : "false",
    });
    await this.waitContainerReady(containerId, { timeoutMs, pollMs });
    if (preview) return { containerId, mediaId: null, preview: true };
    const mediaId = await this.publishContainer(containerId);
    return { containerId, mediaId, preview: false };
  }

  // Carrusel (Fase 3): un contenedor hijo por lámina (is_carousel_item=true),
  // se espera que Meta los procese, se crea el padre CAROUSEL con los IDs de
  // los hijos y las URLs deben ser públicas. En preview se crea y valida el
  // padre sin publicar.
  async publishCarousel(imageUrls, { caption = "", preview = false, timeoutMs, pollMs } = {}) {
    if (!Array.isArray(imageUrls) || imageUrls.length < 2 || imageUrls.length > 20) {
      throw new MetaError("Un carrusel necesita entre 2 y 20 imágenes");
    }
    const childIds = [];
    for (const imageUrl of imageUrls) {
      const childId = await this.createContainer({
        image_url: imageUrl,
        is_carousel_item: "true",
      });
      await this.waitContainerReady(childId, { timeoutMs, pollMs });
      childIds.push(childId);
    }
    const containerId = await this.createContainer({
      media_type: "CAROUSEL",
      children: childIds.join(","),
      caption: String(caption || "").slice(0, 2200),
    });
    await this.waitContainerReady(containerId, { timeoutMs, pollMs });
    if (preview) return { containerId, childIds, mediaId: null, preview: true };
    const mediaId = await this.publishContainer(containerId);
    return { containerId, childIds, mediaId, preview: false };
  }
}

export function credentialsFromEnv(env = process.env) {
  return {
    userId:
      env.IG_USER_ID || env.INSTAGRAM_USER_ID || env.IG_ID || env.META_IG_USER_ID || "",
    token:
      env.INSTAGRAM_ACCESS_TOKEN ||
      env.IG_ACCESS_TOKEN ||
      env.META_ACCESS_TOKEN ||
      env.LUMEN_IG_TOKEN ||
      "",
  };
}
