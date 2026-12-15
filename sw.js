// LUMEN - Service Worker único (v67) en la RAÍZ (/sw.js)
// v66: rediseño visual, navegación inferior, hoja de oración y tipografías Inter/Sora/Cormorant
// v65: evangelio y devocional a todos los aprobados + apartado de Halloween en Fe y Mundo Actual
// v64: racha solo al completar + aviso diario 18:00 VE con el conteo exacto
// v63: sugerencia diaria de formación en el panel Hoy
// v62: restaura el título visible de las oraciones; la voz sigue leyendo solo la oración
// v61: planes litúrgicos, referencias bíblicas completas y oración sin títulos
// v60: carga el santoral antes de resolver la frase del día
// v59: restaura la proporción original de la foto de bienvenida
// v58: tipografía superior más legible sin cambiar la agrupación de Actividades
// v57: navegación superior compacta y Actividades dentro de Comunidad
// v56: enlace de Descargas en el menú y pulido de búsqueda/rosario
// v55: planes litúrgicos, descargas offline, búsqueda global y audio/foco
// v49: limpieza F4 – utilidades de layout, iconos PWA reales y screenshots (bump de caché)
// v48: compartir: selector de formato (historia / post 4:5 / post cuadrado) + emailCheck anti-rebote (migración 17)
// v47: shell SPA solo se cachea en "/" (no se contamina con legales) + sincronización offline robusta
// v46: evangelio: formato simplificado + CORS reflejado + _apiUrl + share multi-imagen paginada
// v44: coordinaciones con fotos + sesión persistente tras aprobación de cuenta + enlaces legales
// v43: páginas standalone legales fuera del shell SPA + registro persistente
// v42: share adaptativo (lienzo que crece según el texto más largo) + temas por sección + imagenes data: URLs en Actividades
// v41: asset de galería Jovenmisión renombrado
// v40: fix overflow offers-grid en móvil (<340px) — about Jovenmisión
// v39: pestaña Jovenmisión en Nosotros (galería de diapositivas + contenido desde estatutos/PDF)
// v38: share en formato historia 1080x1920 (auto-fit) + dominio lumenve.vercel.app + fix responsive glosario
// v37: compartir como imagen (js/share.js) en todas las vistas
// v36: securitymaxxing — sanitización XSS, CORS restringido y guards por rol
// v35: push v3 — recordatorios a inscritos, evangelio 07:00 y devocional 20:00
// v34: celeste de la app alineado al azul del nuevo logo (#245888)
// v33: nuevo logo de la app (logo.png reemplaza a icons antiguos)
// v31: footer global en todas las vistas del SPA (index.html + styles)
// v30: fix censo de gestión + 5 módulos nuevos de Formación (bumpeo de caché para forzar actualización en clientes)
// v29: vista Evangelio del día — network-first sobre /api/evangelio (offline usa última copia)
// v28: Fase B offline — store.js (caché IndexedDB + outbox) precacheador
// v27: unificación de vistas estilo v-header + utilidades dark-safe + rosario avemarías numeradas
// v26: banner instalación PWA (dark mode + botones por plataforma) + rediseño vistas Nosotros y Blog
// v25: bitácora de exportaciones (migración 11)
// v50: fix v-hide !important (pestañas del devocional, cumpleaños de inicio, botones de recorte) + 10 oraciones y 1 novena
// v53: iconos de app a sangre completa (sin marco), favicon y badge de notificaciones
// v54: rutas limpias SPA, carga diferida de datasets y correcciones de auditoría
// v67: header de marca minimalista, main-nav de escritorio y hoja de Comunidad
// v68: safe areas (isla dinámica/notch) y tinte de barra de estado en el header
// v69: respiro final contenido/footer y layout compacto
// v70: gestión carga y lista artículos pendientes; aviso in-app de blog solo para admins
// v71: tarjetas de pasos/pilares responsive en móvil (texto sin cortes)
// v72: Evangelio del día con Breviarium (lecturas completas + aclamación)
// v73: Evangelio con selector de celebraciones concurrentes (calendario vs. festividad)
// v74: Evangelio con selector de fecha (consultar lecturas de cualquier día)
// v75: centrado del selector de fecha en iOS (ancho completo + stretch en móvil)
// v76: selector de fecha con appearance:none en móvil (Safari iOS lo ensanchaba)
// v77: sin landing (la app abre en el inicio devocional); comunidad tras login
// v87: aviso destacado de Aguinaldos en Inicio + ventana de novedades al actualizar (en sintonía con LumenUI.APP_VERSION)
// v88: moldes nuevos de imágenes compartibles por apartado (medallón, arco, pesebre, velo papel, sangre oscura) + retratos de santos/autores
// v91: solemnidades/fiestas del Día con protagonismo (Inicio, Devocional, calendario, imagen compartida) + imágenes en assets/fiestas/
// v90: retratos corregidos de santos y autores (también en v90)
// v92: Santo del Día en imagen compartida — texto continuo justificado junto al arco, nombre adaptativo y siempre una sola página
// v93: se revierte el justificado estirado de v92; biografía natural y continua junto al arco, tal como el boceto v5 (sin balanceo de líneas)
// v94: fix imagen Santo del Día — .sc-body display:block en tema santo (el flex estrechaba el texto junto al float en Safari/iOS y nunca se abría a todo ancho)
// v95: Aguinaldos — cuenta regresiva hasta el 15 de diciembre y habilitación 15–24 (sin «Comenzar la Novena» antes); lecturas y meditación del Evangelio en una sola imagen por lectura (singlePage + _applyFit)
// v96: Novena de Aguinaldos — meditaciones por día (reconciliación, comprensión, respeto, sinceridad, diálogo, sencillez, generosidad, fe y esperanza, amor) + Gozos en versión corta
// v97: Gozos de la Novena de Aguinaldos con el coro completo («Dulce Jesús mío…») antes de cada estrofa, en párrafos corridos
const CACHE = "lumen-cache-v97";

// Endpoint de eco: la API confirma el recibo (diagnóstico de entrega).
const PUSH_ENDPOINT = "https://lumenve.vercel.app/api/send-push";

const SHELL = [
  "/",
  "/index.html",
  "/manifest.json",
  "/css/styles.css",
  "/js/supabase.js",
  "/js/icons.js",
  "/js/ui.js",
  "/js/auth.js",
  "/js/store.js",
  "/js/data.js",
  "/js/audio.js",
  "/js/ics.js",
  "/js/search.js",
  "/js/offline.js",
  "/js/push.js",
  "/js/app.js",
  "/js/links_data.js",
  "/js/views/inicio.js",
  "/js/views/nosotros.js",
  "/js/views/actividades.js",
  "/js/views/calendario.js",
  "/js/views/detalle.js",
  "/js/views/devocional.js",
  "/js/views/evangelio.js",
  "/js/views/recursos.js",
  "/js/views/perfil.js",
  "/js/views/notificaciones.js",
  "/js/views/intenciones.js",
  "/js/views/encuestas.js",
  "/js/views/blog.js",
  "/js/views/formacion.js",
  "/js/share.js",
  "/js/views/oraciones.js",
  "/js/views/rosario.js",
  "/js/views/novenas.js",
  "/js/views/examen.js",
  "/js/views/favoritos.js",
  "/js/views/gestion.js",
  "/js/views/contacto.js",
  "/js/views/planes.js",
  "/js/views/offline.js",
  "/assets/icons/logo-192.png",
  "/assets/icons/logo-512.png",
  "/assets/icons/logo-maskable.png",
  "/assets/icons/apple-touch-icon-180.png",
  "/assets/icons/favicon-32.png",
  "/assets/icons/favicon-48.png",
  "/assets/icons/favicon-192.png",
  "/assets/icons/notification-badge.png",
  "/assets/pesebre-aguinaldo.png",
  "/assets/biblia-alimento.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all(
      SHELL.map((p) =>
        fetch(p)
          .then((res) => (res && res.ok ? caches.open(CACHE).then((c) => c.put(p, res)) : null))
          .catch(() => null)
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // Conserva las descargas explícitas del usuario entre versiones del SW.
      .then((keys) => (keys || []).some((k) => k !== CACHE && k !== "lumen-downloads-v1")
        ? Promise.all(keys.filter((k) => k !== CACHE && k !== "lumen-downloads-v1").map((k) => caches.delete(k)))
        : Promise.resolve())
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(self.location.origin)) return;

  // Navegaciones: stale-while-revalidate. Se sirve el shell de cach� al
  // instante y se refresca la copia en segundo plano (el HTML nuevo entra
  // en la pr�xima visita). Sin cach� -> red directa.
  // Las p�ginas est�ticas standalone (legal/*.html) NO usan el shell:
  // se dejan pasar sin interceptar para que el navegador las cargue de red.
  if (req.mode === "navigate") {
    const path = new URL(req.url).pathname;
    // Shell SPA: la portada, las rutas limpias de la app y sus subrutas.
    // Las páginas estáticas standalone (legal/*.html) y los rewrites legales
    // se dejan pasar sin interceptar para no servirles el shell por error.
    const first = path.split("/")[1];
    const spaRoutes = new Set([
      "inicio", "nosotros", "actividades", "calendario", "detalle",
      "recursos", "formacion", "oraciones", "rosario", "novenas", "examen",
      "favoritos", "notificaciones", "intenciones", "encuestas", "perfil",
      "gestion", "contacto", "blog", "devocional", "evangelio",
      "planes", "offline"
    ]);
    const esShell = path === "/" || path === "/index.html" || spaRoutes.has(first);
    if (!esShell) return;
    event.respondWith(
      caches.match("/").then((cached) => {
        const net = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE).then((c) => c.put("/", clone));
            }
            return res;
          })
          .catch(() => null);
        return cached || net;
      })
    );
    return;
  }

  // Evangelio del día (/api/evangelio): network-first. En línea se devuelve
  // siempre la versión fresca (y se guarda en caché); sin conexión se sirve la
  // última copia cacheada. Va ANTES del branch genérico de assets/datos.
  const url = new URL(req.url);
  if (url.pathname === "/api/evangelio") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(req, clone));
            return res;
          }
          if (res && res.status >= 500) {
            return caches.match(req).then((hit) => hit || res);
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Assets/datos: stale-while-revalidate con claves exactas por recurso
  // (sin ignoreSearch) para no devolver cach�frias que mienten.
  event.respondWith(
    caches.match(req).then((hit) => {
      const online = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => null);
      return hit || online;
    })
  );
});

function pingReceipt(pingId, ok) {
  if (!pingId) return Promise.resolve();
  try {
    return fetch(PUSH_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "sw-received",
        pingId: String(pingId),
        ok: !!ok,
        ua: (self.navigator && self.navigator.userAgent) || "sw"
      })
    }).catch(() => null);
  } catch (e) {
    return Promise.resolve();
  }
}

self.addEventListener("push", (event) => {
  let data = { title: "LUMEN", body: "", url: "/" };
  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") data = Object.assign({}, data, parsed);
    }
  } catch (e) {
    if (event.data) data.body = event.data.text();
  }
  const pingId = data.pingId || null;
  const notify = () =>
    self.registration
      .showNotification(data.title, {
        body: data.body,
        icon: "/assets/icons/logo-192.png",
        badge: "/assets/icons/notification-badge.png",
        data: { url: data.url },
        tag: data.tag || "lumen-notif",
        renotify: true
      })
      .catch(() =>
        // Algunos navegadores descartan la notificación completa si el ícono no carga.
        // Fallback sin assets: garantiza que SIEMPRE se muestre algo.
        self.registration.showNotification(data.title, {
          body: data.body,
          data: { url: data.url },
          tag: data.tag || "lumen-notif",
          renotify: true
        })
      );
  event.waitUntil(
    notify().then(
      () => pingReceipt(pingId, true),
      () => pingReceipt(pingId, false)
    )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});