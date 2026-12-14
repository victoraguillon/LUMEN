// scripts/instagram/generate.mjs
// Genera las imágenes de historia (1080×1920) del día con el generador real
// de la app: levanta el servidor estático local, abre la app en Chromium
// (zona America/Caracas) y usa LumenShare._toCanvases con las mismas opts
// que construyen santoDia() / alimentoDia() / aguinaldoDia() en js/share.js.
// El resultado se reduce a 1080×1920 JPEG (calidad 0.9): nítido para leer en
// el teléfono y muy por debajo del límite de 8 MB por imagen de la API.

import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ping(url, timeoutMs = 2500) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function startServer(repoRoot, port, logger) {
  const base = `http://127.0.0.1:${port}`;
  if (await ping(`${base}/`)) {
    logger(`Servidor local ya responde en ${base}; se reutiliza`);
    return { base, child: null };
  }
  const child = spawn(process.execPath, ["scripts/static.mjs", String(port)], {
    cwd: repoRoot,
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stderr.on("data", () => {});
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`El servidor local terminó con código ${child.exitCode}`);
    if (await ping(`${base}/`, 1500)) return { base, child };
    await sleep(400);
  }
  child.kill();
  throw new Error(`El servidor local no respondió en ${base}`);
}

// Se ejecuta DENTRO de la página de la app. Debe ser autónoma: solo usa los
// globales de la app (LumenShare, SANTORAL, DEVOCIONAL_DATA, NOVENAS_DATA,
// resolverCelebracionDia). Espeja las opts de js/share.js a propósito para
// poder generar cualquier fecha (no solo «hoy» del navegador).
export async function buildAndRender(payload) {
  const LS = typeof LumenShare !== "undefined" ? LumenShare : window.LumenShare;
  LS.setFormat("historia");
  try { localStorage.setItem("lumen_share_fmt", "historia"); } catch (e) {}
  const d = new Date(payload.noonUtcISO);
  const dateLong = payload.dateLong;
  let opts = null;
  let meta = null;

  const snippet = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 220);

  if (payload.kind === "santo") {
    const res = typeof resolverCelebracionDia === "function" ? resolverCelebracionDia(d) : null;
    if (res && res.principal && res.principal.clase && res.principal.clase !== "santo") {
      const p = res.principal;
      const esSol = p.clase === "solemnidad";
      const kindLabel = esSol ? "Solemnidad del día" : "Fiesta del día";
      meta = {
        subtype: p.clase,
        title: p.titulo,
        kindLabel,
        image: p.imagen || "",
        snippet: snippet(p.bio),
      };
      opts = {
        kind: kindLabel,
        theme: "santo",
        portrait: p.imagen,
        title: p.titulo,
        paragraphs: LS._paras(p.bio),
        date: dateLong,
        shareTitle: kindLabel + " (LUMEN)",
      };
    } else {
      const s = typeof SANTORAL !== "undefined" ? SANTORAL[payload.key] : null;
      if (!s) throw new Error("No hay santo registrado para " + payload.key);
      meta = {
        subtype: "santo",
        title: s.n,
        kindLabel: "Santo del día",
        image: "assets/santos/" + payload.key + ".jpg",
        snippet: snippet(s.b),
      };
      opts = {
        kind: "Santo del día",
        theme: "santo",
        portrait: meta.image,
        title: s.n,
        paragraphs: LS._paras(s.b),
        date: dateLong,
        shareTitle: "Santo del día (LUMEN)",
      };
    }
  } else if (payload.kind === "alimento") {
    const list = (typeof DEVOCIONAL_DATA !== "undefined" && DEVOCIONAL_DATA.pasajes_dia)
      ? DEVOCIONAL_DATA.pasajes_dia
      : [];
    if (!list.length) throw new Error("No hay pasajes del Alimento del Día (DEVOCIONAL_DATA.pasajes_dia vacío)");
    const p = list[(payload.dayOfMonth - 1) % list.length];
    meta = {
      subtype: "alimento",
      title: "Alimento de Hoy",
      kindLabel: "Alimento de Hoy",
      image: "assets/biblia-alimento.png",
      snippet: snippet(p.reflection),
      detail: p.cite || "",
    };
    opts = {
      kind: "Alimento de Hoy",
      theme: "devocional",
      banner: "assets/biblia-alimento.png",
      quote: p.text,
      cite: p.cite,
      subhead: "Reflexión",
      paragraphs: [p.reflection],
      date: dateLong,
      shareTitle: "Alimento de Hoy (LUMEN)",
    };
  } else if (payload.kind === "formacion") {
    // Fondo de reel de Formación: misma tarjeta que formacionSection (Fase 2).
    if (typeof LumenAssets !== "undefined") await LumenAssets.ensure("formacion");
    const f = payload.formacion || {};
    const data = typeof FORMACION_DATA !== "undefined" ? FORMACION_DATA : null;
    const mod = data && (data.modules || []).find((m) => m.id === f.moduleId);
    if (!mod) throw new Error("Módulo de Formación no encontrado: " + f.moduleId);
    let item = null;
    (mod.units || []).forEach((u) => {
      (u.subsections || u.topics || []).forEach((s) => {
        if (s.id === f.subId) item = s;
      });
    });
    if (!item) throw new Error("Subsección de Formación no encontrada: " + f.subId);
    const unit = (mod.units || []).find((u) =>
      (u.subsections || u.topics || []).some((s) => s.id === f.subId)
    );
    meta = {
      subtype: "formacion",
      title: item.title,
      kindLabel: mod.title + (unit ? " · " + unit.title : ""),
      image: LS._formImg(mod.id),
      snippet: snippet(item.content),
    };
    opts = {
      kind: meta.kindLabel,
      theme: "formacion",
      image: meta.image,
      title: item.title,
      paragraphs: LS._paras(item.content),
      date: dateLong,
      shareTitle: item.title + " (LUMEN)",
    };
  } else if (payload.kind === "aguinaldo") {
    const nov = (typeof NOVENAS_DATA !== "undefined" ? NOVENAS_DATA : []).find((n) => n.id === "novena-aguinaldos");
    if (!nov) throw new Error("No se encontró la Novena de Aguinaldos en NOVENAS_DATA");
    const dia = nov.days.find((x) => x.day === payload.aguinaldoDay) || nov.days[payload.aguinaldoDay - 1];
    if (!dia) throw new Error("No se encontró el día " + payload.aguinaldoDay + " de la novena");
    const paras = LS._paras(dia.meditation || "");
    let base = paras.find((x) => x.indexOf("«") !== 0) || paras[0] || "";
    let extract = String(base || "");
    if (extract.length > 340) {
      const slice = extract.slice(0, 340);
      const sentenceEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
      if (sentenceEnd > 120) extract = slice.slice(0, sentenceEnd + 1).trim();
      else extract = slice.trim().replace(/[,;:]+$/, "") + "…";
    }
    const verse = dia.verse || {};
    meta = {
      subtype: "aguinaldo",
      title: dia.title,
      kindLabel: "Novena de Aguinaldos · Día " + dia.day + " de " + nov.days.length,
      image: "assets/pesebre-aguinaldo.png",
      snippet: snippet(extract),
      detail: verse.cite || "",
    };
    opts = {
      kind: meta.kindLabel,
      theme: "aguinaldo",
      banner: "assets/pesebre-aguinaldo.png",
      title: dia.title,
      quote: verse.text || "",
      cite: verse.cite || "",
      subhead: "Meditación del día",
      paragraphs: extract ? [extract] : [],
      footnote: "Misas de Aguinaldo",
      date: dia.dateLabel ? dia.dateLabel + " de " + payload.year : dateLong,
      shareTitle: "Novena de Aguinaldos · Día " + dia.day + ": " + dia.title + " (LUMEN)",
    };
  }
  if (!opts || !meta) throw new Error("Tipo de imagen no soportado: " + payload.kind);

  // Verificación de la imagen propia (retrato/banner): nunca publicar vacío.
  meta.imageOk = true;
  if (meta.image) {
    try {
      const head = await fetch(meta.image, { method: "HEAD" });
      meta.imageOk = head.ok;
    } catch (e) {
      meta.imageOk = false;
    }
  }

  const canvases = await LS._toCanvases(opts);
  const pages = [];
  for (const src of canvases) {
    const out = document.createElement("canvas");
    out.width = 1080;
    out.height = 1920;
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.drawImage(src, 0, 0, 1080, 1920);
    const blob = await new Promise((resolve) => out.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) throw new Error("html2canvas no devolvió imagen utilizable");
    const b64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(new Error("No se pudo leer la imagen generada"));
      reader.readAsDataURL(blob);
    });
    pages.push({ b64, width: out.width, height: out.height });
  }
  return { meta, pages };
}

export async function generateStories({ repoRoot, parts, items, outDir, port, logger = console.log }) {
  await mkdir(outDir, { recursive: true });
  const externalBase = (process.env.LUMEN_BASE_URL || "").replace(/\/+$/, "");
  let server = null;
  let browser = null;
  const results = [];
  try {
    const base = externalBase || (server = await startServer(repoRoot, port, logger)).base;
    logger(`Generando historias de ${parts.iso} (base: ${base})`);
    browser = await chromium.launch({ args: ["--no-sandbox", "--disable-gpu"] });
    const context = await browser.newContext({
      timezoneId: "America/Caracas",
      locale: "es-VE",
      viewport: { width: 1280, height: 900 },
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    page.on("pageerror", () => {});
    await page.goto(`${base}/inicio`, { waitUntil: "domcontentloaded", timeout: 45000 });
    // Los datasets grandes se cargan por vista (LumenAssets): forzar los tres.
    await page
      .evaluate(async () => {
        if (typeof LumenAssets !== "undefined") {
          await LumenAssets.ensure("inicio");
          await LumenAssets.ensure("devocional");
          await LumenAssets.ensure("novenas");
          await LumenAssets.ensure("formacion");
        }
      })
      .catch(() => {});
    await page.waitForFunction(
      () =>
        typeof LumenShare !== "undefined" &&
        typeof SANTORAL !== "undefined" &&
        typeof DEVOCIONAL_DATA !== "undefined" &&
        typeof NOVENAS_DATA !== "undefined" &&
        typeof resolverCelebracionDia === "function",
      null,
      { timeout: 30000 }
    );

    for (const item of items) {
      const payload = {
        kind: item.type,
        key: parts.key,
        dayOfMonth: parts.dayOfMonth,
        noonUtcISO: parts.noonUtcISO,
        dateLong: parts.dateLong,
        year: parts.year,
        aguinaldoDay: item.aguinaldoDay || null,
        formacion: item.formacion || null,
      };
      const { meta, pages } = await page.evaluate(buildAndRender, payload);
      if (!pages.length) throw new Error(`Sin páginas generadas para ${item.type} (${cardsTitle(meta)})`);
      if (meta.image && !meta.imageOk) {
        logger(`⚠️  OJO: imagen propia no encontrada (${meta.image}) para ${cardsTitle(meta)}; se generó sin ella`);
      }
      for (let i = 0; i < pages.length; i++) {
        const suffix = pages.length > 1 ? `-pag${i + 1}de${pages.length}` : "";
        const fileName = `${parts.iso}-${meta.subtype}${suffix}.jpg`;
        const absPath = path.join(outDir, fileName);
        const buf = Buffer.from(pages[i].b64, "base64");
        await writeFile(absPath, buf);
        const entry = {
          type: item.type,
          subtype: meta.subtype,
          title: meta.title || "",
          kindLabel: meta.kindLabel || "",
          detail: meta.detail || "",
          snippet: meta.snippet || "",
          image: meta.image || "",
          imageOk: meta.imageOk !== false,
          page: i + 1,
          totalPages: pages.length,
          width: pages[i].width,
          height: pages[i].height,
          bytes: buf.length,
          fileName,
          absPath,
        };
        results.push(entry);
        logger(`✓ ${fileName} (${entry.width}×${entry.height}, ${(buf.length / 1024).toFixed(0)} KB) — ${entry.kindLabel}: ${entry.title}`);
      }
    }
    return results;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server && server.child) server.child.kill();
  }
}

function cardsTitle(meta) {
  return (meta && (meta.title || meta.subtype)) || "?";
}
