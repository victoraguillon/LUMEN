// scripts/instagram/reels.mjs
// Contenido y guiones de los reels (Fase 2) + ensamblado del MP4.
// Tipos: reel-formacion (diario), reel-evening (solemnidad > santo muy
// venerado > nada), reel-solemnidad, reel-santo, reel-domingo (Evangelio).

import { existsSync } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { isSunday, VENERADOS_MMDD } from "./content.mjs";
import { startServer } from "./generate.mjs";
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

const CTA_HISTORIA = "Sigue a LUMEN para más historias así.";
const CTA_COMPARTIR = "Envíaselo a alguien que no conozca su historia.";

// Elige la oración de arranque (hook) entre las primeras: la que suena más
// sorprendente (año, cifra, hecho fundacional/milagroso), como en los reels
// de referencia. Devuelve el índice dentro de `sentences`.
export function pickHookIndex(sentences) {
  let best = 0;
  let bestScore = -1;
  (sentences || []).slice(0, 5).forEach((s, i) => {
    let score = 0;
    if (/\b(1\d{3}|20\d{2})\b/.test(s)) score += 4;
    if (/\bsiglos?\b/i.test(s)) score += 2;
    if (/\d+\s*(años|días|veces)\b/i.test(s)) score += 2;
    if (/fundó|fundad|mártir|milagro|apareció|encontró|consagró|rechazó|entregó|proclam|canoniz|descubri|convirtió/i.test(s)) score += 3;
    const w = wordsOf(s);
    if (w >= 8 && w <= 28) score += 1;
    if (i === 0) score += 0.5;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  return best;
}

function cleanSentences(text) {
  return splitSentences(cleanForSpeech(text));
}

export function buildScript(content, parts, logger) {
  if (content.resolvedKind === "domingo") {
    const gospelWords = wordsOf(content.body);
    // ~125 palabras/min medidas: ~350 ≈ 2,8 min (límite cómodo de reel corto).
    const budget = 340;
    const gospel = takeSentences(content.body, budget);
    const used = wordsOf(gospel);
    if (gospelWords > budget) logger(`⚠️  El Evangelio tiene ~${gospelWords} palabras; en el reel se proclama hasta ~${budget} (el resto, completo en la app).`);
    const remaining = Math.max(40, budget - used);
    const meditation = takeSentences(content.reflection, remaining);
    const intro = `Evangelio del día. ${content.detail ? cleanForSpeech(content.detail) + ". " : ""}`;
    return `${intro}${gospel}${meditation ? ` Meditación. ${meditation}` : ""} ${CTA_HISTORIA}`.replace(/\s+/g, " ").trim();
  }
  if (content.resolvedKind === "formacion") {
    // Formato «historia»: la primera oración del tema hace de hook, siguen
    // los beats centrales y un punto clave; cierre con CTA de la cuenta.
    const sents = cleanSentences(content.body);
    if (!sents.length) return `Formación LUMEN. ${content.title}. ${CTA_HISTORIA}`;
    const hook = sents[0];
    const beats = [hook];
    let used = wordsOf(hook);
    for (const s of sents.slice(1)) {
      if (used >= 118) break;
      beats.push(s);
      used += wordsOf(s);
    }
    const kpFirst = splitSentences(cleanForSpeech(content.detail || ""))[0] || "";
    if (kpFirst && used < 140 && !beats.join(" ").toLowerCase().includes(kpFirst.toLowerCase().slice(0, 30))) {
      beats.push(kpFirst);
    }
    return `${beats.join(" ")} En LUMEN seguimos formándonos en la fe cada día. ${CTA_HISTORIA}`.replace(/\s+/g, " ").trim();
  }
  // Santo / solemnidad: hook con el dato más sorprendente, luego el nombre y
  // la biografía en orden, cierre con intercesión + compartir + seguir.
  const sents = cleanSentences(content.body);
  const closing = content.resolvedKind === "solemnidad"
    ? `Pidamos su intercesión en este día especial. ${CTA_COMPARTIR} ${CTA_HISTORIA}`
    : `Que su ejemplo nos ayude a seguir a Cristo. ${CTA_COMPARTIR} ${CTA_HISTORIA}`;
  if (!sents.length) return `${content.title}. ${closing}`;
  const hookIdx = pickHookIndex(sents);
  const hook = sents[hookIdx];
  const rest = [];
  let used = wordsOf(hook) + wordsOf(content.title);
  sents.forEach((s, i) => {
    if (i === hookIdx) return;
    if (used >= 135) return;
    rest.push(s);
    used += wordsOf(s);
  });
  const nombre = hookIdx > 0 ? `Es ${content.title}. ` : "";
  return `${hook} ${nombre}${rest.join(" ")} ${closing}`.replace(/\s+/g, " ").trim();
}

// Chip de dato para una escena: año o cifra destacada en su texto.
export function extractChip(text) {
  const s = String(text || "");
  const year = s.match(/\b(1\d{3}|20\d{2})(\s*a\.?\s?C\.?)?\b/);
  if (year) return year[0].replace(/\s+/g, " ").trim();
  const num = s.match(/\b\d+\s*(años|días|siglos|veces)\b/i);
  if (num) return num[0];
  return "";
}

function formationCover(text) {
  const t = String(text || "").toLowerCase();
  if (/moral/.test(t)) return "assets/moralcristiana.jpg";
  if (/sacrament|liturg/.test(t)) return "assets/liturgiaysacramentos.jpg";
  if (/maría|virgen|mariano/.test(t)) return "assets/lavirgenmaria.jpg";
  if (/apolog/.test(t)) return "assets/apologetica.jpg";
  if (/espíritu santo/.test(t)) return "assets/espiritusanto.jpg";
  if (/mundo actual/.test(t)) return "assets/feymundoactual.jpg";
  if (/vocaci/.test(t)) return "assets/vocacionyproposito.jpg";
  if (/glosario/.test(t)) return "assets/glosario.jpg";
  if (/oraci/.test(t)) return "assets/oracion.jpg";
  if (/devoci/.test(t)) return "assets/devocion.jpg";
  if (/catecismo/.test(t)) return "assets/catecismo.jpg";
  if (/introduc|fundamentos|primeros pasos/.test(t)) return "assets/introduccionalafe.jpg";
  if (/misi/.test(t)) return "assets/jovenmision_cover.png";
  return "assets/catecismo.jpg";
}

// Plan de escenas «historia»: una imagen por beat (oración o grupo de
// oraciones), alternando la imagen principal con apoyos temáticos.
export function buildScenes({ content, repoRoot }) {
  const sentences = (content.sentences || []).filter(Boolean);
  if (!sentences.length) return [];
  const MAX_SCENES = 10;
  const groups = [];
  if (sentences.length <= MAX_SCENES) {
    sentences.forEach((s) => groups.push([s]));
  } else {
    const per = Math.ceil(sentences.length / MAX_SCENES);
    for (let i = 0; i < sentences.length; i += per) groups.push(sentences.slice(i, i + per));
  }
  const exists = (rel) => rel && existsSync(path.join(repoRoot, rel));
  const globalFallback = ["assets/biblia-alimento.png", "assets/oracion.jpg", "assets/catecismo.jpg", "assets/santos.jpg"]
    .find(exists) || "assets/catecismo.jpg";
  const mainRel = content.resolvedKind === "formacion"
    ? formationCover(`${content.moduleTitle || ""} ${content.title || ""}`)
    : (content.image || "");
  const genericPool = content.resolvedKind === "santo" || content.resolvedKind === "solemnidad"
    ? (/maría|virgen/i.test(content.title || "")
      ? ["assets/lavirgenmaria.jpg", "assets/oracionesmariana.jpg", "assets/santos.jpg"]
      : ["assets/oracion.jpg", "assets/santos.jpg", "assets/espiritusanto.jpg"])
    : ["assets/biblia-alimento.png", "assets/oracion.jpg", "assets/catecismo.jpg"];
  return groups.map((group, i) => {
    const text = group.join(" ");
    let rel = "";
    if (content.resolvedKind === "domingo") {
      rel = ["assets/biblia-alimento.png", "assets/oracion.jpg", "assets/espiritusanto.jpg", "assets/santos.jpg"][i % 4];
    } else if (i % 3 === 2) {
      rel = genericPool[Math.floor(i / 3) % genericPool.length];
    } else {
      rel = mainRel;
    }
    if (!exists(rel)) rel = genericPool.find(exists) || globalFallback;
    return {
      image: path.join(repoRoot, rel),
      rel,
      text,
      chip: extractChip(text),
      weight: Math.max(1, wordsOf(text)),
    };
  });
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
