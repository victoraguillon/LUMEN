// scripts/instagram/reels.mjs
// Contenido y guiones de los reels (Fase 2) + ensamblado del MP4.
// Tipos: reel-formacion (diario), reel-evening (solemnidad > santo muy
// venerado > nada), reel-solemnidad, reel-santo, reel-domingo (Evangelio).

import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { isSunday, VENERADOS_MMDD } from "./content.mjs";
import { generateStories, startServer } from "./generate.mjs";
import { buildAss, probeDurationSec, renderReel, resolveFfmpeg, synthesizeVoice } from "./video.mjs";

const wordsOf = (t) => String(t || "").split(/\s+/).filter(Boolean).length;

// Quita referencias entre paréntesis/resaltados para que la voz no lea símbolos.
export function cleanForSpeech(text) {
  return String(text || "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/[*_#`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function splitSentences(text) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (!flat) return [];
  const found = flat.match(/[^.!?…]+[.!?…]+["»)]?\s*|[^.!?…]+$/g) || [];
  return found.map((s) => s.trim()).filter(Boolean);
}

// Primeras oraciones hasta llenar (aprox.) maxWords, sin cortar a la mitad.
export function takeSentences(text, maxWords) {
  const out = [];
  let used = 0;
  for (const s of splitSentences(cleanForSpeech(text))) {
    const w = wordsOf(s);
    if (used && used + w > maxWords) break;
    out.push(s);
    used += w;
    if (used >= maxWords) break;
  }
  return out.join(" ");
}

// § Se ejecuta en la página de la app (globales reales, nunca window.*).
async function buildRawContent(payload) {
  const key = payload.key;
  const d = new Date(payload.noonUtcISO);
  const snippet = (t) => String(t || "").replace(/\s+/g, " ").trim().slice(0, 220);

  if (payload.kind === "formacion") {
    if (typeof LumenAssets !== "undefined") await LumenAssets.ensure("formacion");
    const data = typeof FORMACION_DATA !== "undefined" ? FORMACION_DATA : null;
    if (!data) throw new Error("FORMACION_DATA no cargó");
    const topics = [];
    (data.modules || [])
      .filter((m) => m.tipo === "curso")
      .forEach((mod) =>
        (mod.units || []).forEach((unit) =>
          (unit.subsections || []).forEach((sub) => {
            if (sub && sub.content && sub.title) {
              topics.push({ mod, unit, sub });
            }
          })
        )
      );
    if (!topics.length) throw new Error("Formación sin temas de curso utilizables");
    const pick = topics[payload.dayOfYear % topics.length];
    return {
      resolvedKind: "formacion",
      subtype: "formacion",
      title: pick.sub.title,
      kindLabel: "Formación · " + pick.mod.title,
      body: pick.sub.content,
      detail: (pick.sub.keyPoints || []).slice(0, 2).join(". "),
      moduleTitle: pick.mod.title,
      formacion: { moduleId: pick.mod.id, unitId: pick.unit.id, subId: pick.sub.id },
      snippet: snippet(pick.sub.content),
    };
  }

  if (payload.kind === "domingo") {
    // API real de la app sobre el servidor local (mismo handler que Vercel).
    const res = await fetch(location.origin + "/api/evangelio?date=" + payload.iso);
    if (!res.ok) throw new Error("La API /api/evangelio respondió " + res.status);
    const ev = await res.json();
    const readings = Array.isArray(ev.readings) ? ev.readings : [];
    const gospel = readings.find((r) => r.type === "evangelio") || readings[readings.length - 1] || {};
    return {
      resolvedKind: "domingo",
      subtype: "domingo",
      title: ev.title || "Evangelio del día",
      kindLabel: "Evangelio del día",
      detail: gospel.ref || "",
      body: gospel.text || "",
      reflection: ev.reflection || "",
      snippet: snippet(gospel.text),
    };
  }

  // santo | solemnidad | evening
  const res = typeof resolverCelebracionDia === "function" ? resolverCelebracionDia(d) : null;
  const principal = res && res.principal;
  const esCelebracion = principal && principal.clase && principal.clase !== "santo";
  if (payload.kind === "evening") {
    if (esCelebracion) {
      return {
        resolvedKind: "solemnidad",
        subtype: principal.clase,
        title: principal.titulo,
        kindLabel: principal.clase === "solemnidad" ? "Solemnidad del día" : "Fiesta del día",
        body: principal.bio,
        image: principal.imagen || "",
        snippet: snippet(principal.bio),
      };
    }
    if (payload.venerados.includes(key)) {
      const s = SANTORAL[key];
      return {
        resolvedKind: "santo",
        subtype: "santo",
        title: s.n,
        kindLabel: "Santo del día",
        body: s.b,
        image: "assets/santos/" + key + ".jpg",
        snippet: snippet(s.b),
      };
    }
    return { noop: true, reason: `Hoy (${key}) no hay solemnidad ni santo de la lista de muy venerados; sin reel de tarde.` };
  }
  if (payload.kind === "solemnidad") {
    if (!esCelebracion) {
      const s = typeof SANTORAL !== "undefined" ? SANTORAL[key] : null;
      throw new Error(`Hoy no hay solemnidad/fiesta protagonista; el santo fijo es ${s ? s.n : key}. Usa --type=reel-evening para resolver automáticamente.`);
    }
    return {
      resolvedKind: "solemnidad",
      subtype: principal.clase,
      title: principal.titulo,
      kindLabel: principal.clase === "solemnidad" ? "Solemnidad del día" : "Fiesta del día",
      body: principal.bio,
      image: principal.imagen || "",
      snippet: snippet(principal.bio),
    };
  }
  // reel-santo (forzado): biografía del santoral del día.
  const s = typeof SANTORAL !== "undefined" ? SANTORAL[key] : null;
  if (!s) throw new Error("No hay santo registrado para " + key);
  return {
    resolvedKind: "santo",
    subtype: "santo",
    title: s.n,
    kindLabel: "Santo del día",
    body: s.b,
    image: "assets/santos/" + key + ".jpg",
    snippet: snippet(s.b),
  };
}

const HASHTAGS = {
  formacion: "#LUMENVE #FormacionCatolica #FeCatolica #Catolicos",
  santo: "#LUMENVE #SantoDelDia #FeCatolica #Catolicos",
  solemnidad: "#LUMENVE #Solemnidad #FeCatolica #Catolicos",
  fiesta: "#LUMENVE #FiestaLiturgica #FeCatolica #Catolicos",
  domingo: "#LUMENVE #EvangelioDelDia #MisaDominical #PalabraDeDios #FeCatolica",
};

export function buildCaption(content) {
  const tags = HASHTAGS[content.subtype] || HASHTAGS[content.resolvedKind] || "#LUMENVE #FeCatolica";
  const head = content.detail && content.resolvedKind === "domingo"
    ? `${content.kindLabel} (${content.detail})`
    : `${content.kindLabel}: ${content.title}`;
  return [
    head,
    "",
    content.snippet || "",
    "",
    "Descarga LUMEN gratis para leerlo completo cada día: lumenve.vercel.app (enlace en la bio).",
    "",
    tags,
  ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n").trim();
}

function buildScript(content, parts, logger) {
  if (content.resolvedKind === "domingo") {
    const gospelWords = wordsOf(content.body);
    // ~125 palabras/min medidas: 350 ≈ 2,8 min (límite cómodo de reel corto).
    const budget = 350;
    const gospel = takeSentences(content.body, budget);
    const used = wordsOf(gospel);
    if (gospelWords > budget) logger(`⚠️  El Evangelio tiene ~${gospelWords} palabras; en el reel se proclama hasta ~${budget} (el resto, completo en la app).`);
    const remaining = Math.max(45, budget - used);
    const meditation = takeSentences(content.reflection, remaining);
    const intro = `Evangelio del día. ${content.detail ? cleanForSpeech(content.detail) + ". " : ""}`;
    return `${intro}${gospel}${meditation ? ` Meditación. ${meditation}` : ""}`.replace(/\s+/g, " ").trim();
  }
  if (content.resolvedKind === "formacion") {
    const body = takeSentences(content.body, 140);
    const kp = content.detail ? ` Recuerda: ${cleanForSpeech(content.detail)}.` : "";
    return `Formación LUMEN. ${content.title}. ${body}${kp}`.replace(/\s+/g, " ").trim();
  }
  const body = takeSentences(content.body, 170);
  const closing = content.resolvedKind === "solemnidad"
    ? " Pidamos su intercesión en este día especial."
    : " Que su ejemplo nos ayude a seguir a Cristo. Bendecido día para todos.";
  return `${content.kindLabel}. ${content.title}. ${body}${closing}`.replace(/\s+/g, " ").trim();
}

export async function fetchReelContent({ repoRoot, parts, kind, port, logger = console.log }) {
  if (kind === "formacion" && isSunday(parts)) {
    return { noop: true, reason: "Domingo: el reel de la mañana es el Evangelio; Formación se pausa hoy." };
  }
  if (kind === "domingo" && !isSunday(parts)) {
    throw new Error(`El reel del Evangelio es dominical; ${parts.iso} no es domingo. Elige otra fecha con --date=AAAA-MM-DD (domingo).`);
  }
  let server = null;
  let browser = null;
  try {
    const external = (process.env.LUMEN_BASE_URL || "").replace(/\/+$/, "");
    const base = external || (server = await startServer(repoRoot, port, logger)).base;
    browser = await chromium.launch({ args: ["--no-sandbox", "--disable-gpu"] });
    const context = await browser.newContext({
      timezoneId: "America/Caracas",
      locale: "es-VE",
      viewport: { width: 1280, height: 900 },
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    await page.goto(`${base}/inicio`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page
      .evaluate(async () => {
        if (typeof LumenAssets !== "undefined") {
          await LumenAssets.ensure("inicio");
          await LumenAssets.ensure("devocional");
          await LumenAssets.ensure("formacion");
        }
      })
      .catch(() => {});
    const raw = await page.evaluate(buildRawContent, {
      kind: kind === "reel-evening" ? "evening" : kind === "reel-solemnidad" ? "solemnidad"
        : kind === "reel-santo" ? "santo" : kind === "reel-formacion" ? "formacion" : "domingo",
      key: parts.key,
      iso: parts.iso,
      noonUtcISO: parts.noonUtcISO,
      dayOfYear: parts.dayOfYear,
      venerados: Object.keys(VENERADOS_MMDD),
    });
    if (raw.noop) return { noop: true, reason: raw.reason };
    const script = buildScript(raw, parts, logger);
    const content = {
      ...raw,
      script,
      sentences: splitSentences(script),
      wordCount: wordsOf(script),
      caption: buildCaption(raw),
    };
    content.backgroundItem =
      raw.resolvedKind === "formacion"
        ? { type: "formacion", formacion: raw.formacion }
        : raw.resolvedKind === "domingo"
          ? { type: "alimento" }
          : { type: "santo" };
    return content;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server && server.child) server.child.kill();
  }
}

export async function buildReel({ repoRoot, parts, kind, outDir, port, logger = console.log }) {
  const content = await fetchReelContent({ repoRoot, parts, kind, port, logger });
  if (content.noop) {
    logger(`ℹ️  Sin reel: ${content.reason}`);
    return { noop: true, reason: content.reason, content };
  }
  await mkdir(outDir, { recursive: true });
  const stem = `${parts.iso}-${content.subtype}-reel`;
  const scriptPath = path.join(outDir, `${stem}.txt`);
  const voicePath = path.join(outDir, `${stem}.mp3`);
  const assPath = path.join(outDir, `${stem}.ass`);
  const mp4Path = path.join(outDir, `${stem}.mp4`);
  await writeFile(scriptPath, content.script + "\n", "utf8");
  logger(`📝 Guion (${content.wordCount} palabras): ${content.kindLabel} — ${content.title}`);

  // Fondo: la tarjeta real de la app (primera página si pagina).
  const fondos = await generateStories({
    repoRoot,
    parts,
    items: [content.backgroundItem],
    outDir: path.join(outDir, "fondos"),
    port,
    logger,
  });
  if (!fondos.length) throw new Error("No se generó la imagen de fondo del reel");

  const ffmpeg = await resolveFfmpeg();
  await synthesizeVoice(content.script, voicePath, logger);
  const voiceSec = await probeDurationSec(ffmpeg, voicePath);
  logger(`⏱️  Voz: ${voiceSec.toFixed(1)}s (~${Math.round(content.wordCount / Math.max(1, voiceSec) * 60)} palabras/min)`);
  await writeFile(assPath, buildAss(content.sentences, voiceSec), "utf8");

  await renderReel({
    ffmpeg,
    backgroundImage: fondos[0].absPath,
    logoImage: path.join(repoRoot, "assets", "icons", "logo-512.png"),
    voiceMp3: voicePath,
    assPath,
    outMp4: mp4Path,
    voiceSec,
    logger,
  });
  const totalSec = await probeDurationSec(ffmpeg, mp4Path);
  const info = await stat(mp4Path);
  return {
    noop: false,
    content,
    file: { relName: `${stem}.mp4`, absPath: mp4Path, bytes: info.size },
    scriptPath,
    assPath,
    voicePath,
    voiceSec,
    totalSec,
    background: fondos[0],
  };
}
