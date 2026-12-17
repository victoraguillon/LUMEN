#!/usr/bin/env node
/* scripts/instagram-publish.mjs — Publicación automática de LUMEN en Instagram.
 *
 * Uso:
 *   node scripts/instagram-publish.mjs --verify                 Fase 0: valida token/``IG_USER_ID``
 *   node scripts/instagram-publish.mjs --dry-run                Solo genera las imágenes del día (sin subir/publicar)
 *   node scripts/instagram-publish.mjs                          Publica las historias del día (santo + alimento [+ aguinaldo 15–24 dic])
 *   node scripts/instagram-publish.mjs --date=2026-12-25        Otro día (mediodía Caracas)
 *   node scripts/instagram-publish.mjs --type=aguinaldo         Un solo tipo: santo | alimento | aguinaldo | all
 *   node scripts/instagram-publish.mjs --type=reel-formacion     Reel diario de Formación (~12:30 VE)
 *   node scripts/instagram-publish.mjs --type=reel-evening       Reel de tarde: solemnidad > santo muy venerado
 *   node scripts/instagram-publish.mjs --type=reel-solemnidad    Reel de la solemnidad/fiesta del día
 *   node scripts/instagram-publish.mjs --type=reel-santo         Reel biográfico del santo del día
 *   node scripts/instagram-publish.mjs --type=reel-domingo       Reel dominical del Evangelio (solo domingos)
 *   node scripts/instagram-publish.mjs --type=carousel-auto     Carrusel semanal (martes 19:00 VE): app ↔ tutorial
 *   node scripts/instagram-publish.mjs --type=carousel-app      Carrusel de funciones de la app
 *   node scripts/instagram-publish.mjs --type=carousel-tutorial Carrusel tutorial rotativo
 *   node scripts/instagram-publish.mjs --type=carousel-news --news="..."  Novedades (manual, con texto explícito)
 *   node scripts/instagram-publish.mjs --preview                Sube y crea el contenedor, pero NO publica
 *
 * Secretos (GitHub Actions → Settings → Secrets and variables → Actions).
 * Nunca la contraseña de Instagram; nunca el token por chat/código:
 *   IG_USER_ID                  ID numérico de la cuenta (obligatorio para publicar)
 *   INSTAGRAM_ACCESS_TOKEN      Token de larga duración ~60 días (obligatorio para publicar)
 *   SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY + SUPABASE_STORAGE_BUCKET (opcional;
 *                               si faltan se usa la rama pública `ig-media` del repo)
 *
 * Local sin secretos = dry-run de generación. En CI sin secretos = error visible.
 */

import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { carouselParentRelPath, carouselRelPath, planForDate, reelRelPath, storageRelPath, veParts } from "./instagram/content.mjs";
import { buildCarousel, CAROUSEL_KINDS } from "./instagram/carousel.mjs";
import { generateStories } from "./instagram/generate.mjs";
import { buildReel } from "./instagram/reels.mjs";
import { createStorage, resolveStorageMode } from "./instagram/storage.mjs";
import { credentialsFromEnv, InstagramMeta, MetaError } from "./instagram/meta.mjs";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = { flags: new Set(), kv: {} };
  for (const a of argv) {
    if (a.startsWith("--") && a.includes("=")) {
      const [k, v] = a.slice(2).split("=", 2);
      args.kv[k] = v;
    } else if (a.startsWith("--")) {
      args.flags.add(a.slice(2));
    }
  }
  return args;
}

const log = (...a) => console.log(...a);

async function summary(markdown) {
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      const { appendFile } = await import("node:fs/promises");
      await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown + "\n");
    } catch {}
  }
}

function metaClient() {
  const { userId, token } = credentialsFromEnv();
  return new InstagramMeta({ userId, token });
}

async function runVerify() {
  const client = metaClient();
  let verified;
  try {
    verified = await client.verify();
  } catch (err) {
    await summary(
      `## Instagram · verificación FALLÓ\n\n\`${String(err && err.message ? err.message : err).replace(/`/g, "'")}\`\n\nRevisa en la app de Meta «LUMEN»: permisos \`instagram_basic\` + \`instagram_content_publish\`, usuario con rol en la app y token de larga duración. Prueba el mismo token en el Graph API Explorer.`
    );
    throw err;
  }
  const { ig, me } = verified;
  log("✅ Token válido. Cuenta vinculada a la app:");
  log(JSON.stringify({ ig, me }, null, 2));
  if (ig.account_type && !/BUSINESS|CREATOR/i.test(String(ig.account_type))) {
    log(`⚠️  ATENCIÓN: account_type = ${ig.account_type}. La API de publicación exige cuenta Profesional (BUSINESS/CREATOR) vinculada a una Página de Facebook.`);
  }
  await summary(
    `## Instagram · verificación\n\n- Usuario: **@${ig.username || "?"}**\n- Tipo: \`${ig.account_type || "profesional (la API no lo expone en este flujo)"}\`\n- ID: \`${ig.id || client.userId}\`\n- Token: válido (sin caducar a la fecha de la comprobación)`
  );
  return ig;
}

const REEL_KINDS = ["reel-formacion", "reel-evening", "reel-solemnidad", "reel-santo", "reel-domingo"];

async function runReel({ args, parts, dryRun, preview, hasSecrets, isCI }) {
  const kind = args.kv.type;
  const outDir = path.resolve(REPO_ROOT, args.kv.out || path.join("dist", "instagram", `${parts.iso}-${kind}`));
  await mkdir(outDir, { recursive: true });
  const port = Number(args.kv.port || process.env.IG_LOCAL_PORT || 3217 + (process.pid % 40));
  log(`📅 Fecha objetivo (Caracas): ${parts.iso} — ${parts.dateLong}`);
  log(`🎬 Reel: ${kind}`);
  let built;
  try {
    built = await buildReel({ repoRoot: REPO_ROOT, parts, kind, outDir, port, logger: log });
  } catch (err) {
    await summary(`## Instagram · ERROR reel ${kind} ${parts.iso}\n\n\`${String(err && err.message ? err.message : err).replace(/`/g, "'")}\``);
    throw err;
  }

  if (built.noop) {
    await writeFile(path.join(outDir, "manifest.json"), JSON.stringify({ date: parts.iso, kind, noop: true, reason: built.reason }, null, 2));
    log(`ℹ️  Sin reel: ${built.reason}`);
    await summary(`## Instagram · reel omitido ${parts.iso}\n\n${built.reason}`);
    return;
  }

  const { content, file } = built;
  const manifest = {
    date: parts.iso,
    dateLong: parts.dateLong,
    kind,
    mode: dryRun ? "dry-run" : preview ? "preview" : hasSecrets ? "publish" : "dry-run (sin secretos)",
    resolvedKind: content.resolvedKind,
    subtype: content.subtype,
    title: content.title,
    kindLabel: content.kindLabel,
    detail: content.detail || "",
    wordCount: content.wordCount,
    voiceSec: built.voiceSec,
    totalSec: built.totalSec,
    background: built.background ? built.background.relName : null,
    file: file.relName,
    bytes: file.bytes,
    caption: content.caption,
    script: content.script,
  };
  await writeFile(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));

  if (dryRun || !hasSecrets) {
    log(`\n🧪 Dry-run: reel en ${outDir} (${file.relName}, ${(file.bytes / 1024).toFixed(0)} KB). No se subió ni publicó nada.`);
    await summary(
      `## Instagram · reel dry-run ${parts.iso}\n\n` +
        `- **${content.kindLabel}: ${content.title}**\n- Archivo: \`${file.relName}\` (${(file.bytes / 1024).toFixed(0)} KB, voz ${built.voiceSec.toFixed(1)}s, total ${built.totalSec ? built.totalSec.toFixed(1) : "?"}s)\n\n` +
        (preview && !hasSecrets ? "Preview solicitado pero sin secretos: quedó como dry-run local.\n" : "Sin secretos o con `--dry-run`: no se publicó nada.")
    );
    return;
  }

  const storageMode = resolveStorageMode(true);
  log(`🚀 Modo almacenamiento: ${storageMode}`);
  const storage = await createStorage({ repoRoot: REPO_ROOT, parts, mode: storageMode, logger: log });
  try {
    const client = metaClient();
    const verified = await client.verify();
    log(`✅ Cuenta verificada: @${verified.ig.username || "?"} (${verified.ig.account_type || "?"})`);
    const relPath = reelRelPath(parts, content.subtype);
    // Anti-duplicados solo en ejecuciones programáticas (CI/GitHub Actions).
    // Las manuales siempre publican.
    if (Boolean(process.env.GITHUB_ACTIONS || process.env.CI)) {
      const ledger = await storage.readLedger();
      if (ledger[relPath] && ledger[relPath].status === "published") {
        log("✅ Este reel ya está publicado hoy según el ledger; se omite (anti-duplicados).");
        await summary(`## Instagram · reel ${parts.iso}\n\nYa publicado hoy (ledger). Sin duplicados.`);
        return;
      }
    }
    const urls = await storage.upload([{ entry: { absPath: file.absPath }, relPath }]);
    const url = urls.get(relPath);
    if (!url) throw new Error(`El almacenamiento no devolvió URL pública para ${relPath}`);
    const res = await client.publishReel(url, { caption: content.caption, preview });
    const rec = {
      relPath,
      url,
      kind,
      type: content.resolvedKind,
      subtype: content.subtype,
      title: content.title,
      status: preview ? "preview" : "published",
      containerId: res.containerId,
      mediaId: res.mediaId,
      preview: res.preview,
    };
    await writeFile(path.join(outDir, "publish-results.json"), JSON.stringify({ date: parts.iso, results: [rec] }, null, 2));
    await storage.finalize([{ relPath, status: rec.status, containerId: rec.containerId, mediaId: rec.mediaId }]);
    await summary(
      `## Instagram · reel ${preview ? "preview" : "publicado"} ${parts.iso}\n\n` +
        `- ${preview ? "🧪" : "✅"} **${content.kindLabel}: ${content.title}** — ${url}${rec.mediaId ? `\n  media \`${rec.mediaId}\`` : `\n  contenedor \`${rec.containerId}\` (sin publicar)`}`
    );
    log(`\n🎉 Reel ${preview ? "en preview (sin publicar)" : "publicado"}: ${content.kindLabel} — ${content.title}`);
  } catch (err) {
    if (err instanceof MetaError) console.error(`❌ ${err.message}`);
    else console.error(`❌ Error: ${err && err.message ? err.message : err}`);
    await summary(`## Instagram · ERROR reel ${parts.iso}\n\n\`${String(err && err.message ? err.message : err).replace(/`/g, "'")}\``);
    throw err;
  } finally {
    await storage.cleanup().catch(() => {});
  }
}

async function runCarousel({ args, parts, dryRun, preview, hasSecrets }) {
  const kind = args.kv.type;
  const newsText = args.kv.news || args.kv["news-text"] || process.env.IG_NEWS_TEXT || "";
  const outDir = path.resolve(REPO_ROOT, args.kv.out || path.join("dist", "instagram", `${parts.iso}-${kind}`));
  await mkdir(outDir, { recursive: true });
  const port = Number(args.kv.port || process.env.IG_LOCAL_PORT || 3217 + (process.pid % 40));
  let built;
  try {
    built = await buildCarousel({ repoRoot: REPO_ROOT, parts, kind, newsText, outDir, port, logger: log });
  } catch (err) {
    await summary(`## Instagram · ERROR carrusel ${kind} ${parts.iso}\n\n\`${String(err && err.message ? err.message : err).replace(/`/g, "'")}\``);
    throw err;
  }
  const { content, files } = built;
  const manifest = {
    date: parts.iso,
    dateLong: parts.dateLong,
    kind,
    mode: dryRun ? "dry-run" : preview ? "preview" : hasSecrets ? "publish" : "dry-run (sin secretos)",
    resolvedKind: content.resolvedKind,
    subtype: content.subtype,
    title: content.title,
    kindLabel: content.kindLabel,
    tutorialId: content.tutorialId || null,
    slideCount: files.length,
    files: files.map(({ absPath, ...rest }) => rest),
    caption: content.caption,
  };
  await writeFile(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));

  if (dryRun || !hasSecrets) {
    log(`\n🧪 Dry-run: carrusel en ${outDir} (${files.length} láminas). No se subió ni publicó nada.`);
    await summary(
      `## Instagram · carrusel dry-run ${parts.iso}\n\n` +
        `- **${content.kindLabel}: ${content.title}** (${files.length} láminas 1080×1350)\n` +
        files.map((f) => `- \`${f.relName}\` (${(f.bytes / 1024).toFixed(0)} KB)`).join("\n") +
        (preview && !hasSecrets ? "\n\nPreview solicitado pero sin secretos: quedó como dry-run local." : "\n\nSin secretos o con `--dry-run`: no se publicó nada.")
    );
    return;
  }

  const storageMode = resolveStorageMode(true);
  log(`🚀 Modo almacenamiento: ${storageMode}`);
  const storage = await createStorage({ repoRoot: REPO_ROOT, parts, mode: storageMode, logger: log });
  try {
    const client = metaClient();
    const verified = await client.verify();
    log(`✅ Cuenta verificada: @${verified.ig.username || "?"} (${verified.ig.account_type || "?"})`);
    const parentRel = carouselParentRelPath(parts, content.subtype);
    // Anti-duplicados solo en ejecuciones programáticas (CI/GitHub Actions).
    // Las manuales siempre publican.
    if (Boolean(process.env.GITHUB_ACTIONS || process.env.CI)) {
      const ledger = await storage.readLedger();
      if (ledger[parentRel] && ledger[parentRel].status === "published") {
        log("✅ Este carrusel ya está publicado hoy según el ledger; se omite (anti-duplicados).");
        await summary(`## Instagram · carrusel ${parts.iso}\n\nYa publicado hoy (ledger). Sin duplicados.`);
        return;
      }
    }
    const uploadFiles = files.map((f, i) => ({
      entry: { absPath: f.absPath, type: "carousel", subtype: content.subtype, title: content.title },
      relPath: carouselRelPath(parts, content.subtype, i),
    }));
    const urls = await storage.upload(uploadFiles);
    const imageUrls = uploadFiles.map((f) => {
      const url = urls.get(f.relPath);
      if (!url) throw new Error(`El almacenamiento no devolvió URL pública para ${f.relPath}`);
      return url;
    });
    const res = await client.publishCarousel(imageUrls, { caption: content.caption, preview });
    const status = preview ? "preview" : "published";
    const results = {
      date: parts.iso,
      kind,
      resolvedKind: content.resolvedKind,
      subtype: content.subtype,
      title: content.title,
      status,
      containerId: res.containerId,
      mediaId: res.mediaId,
      childIds: res.childIds,
      caption: content.caption,
      images: uploadFiles.map((f, i) => ({ relPath: f.relPath, url: imageUrls[i], containerId: res.childIds[i] })),
    };
    await writeFile(path.join(outDir, "publish-results.json"), JSON.stringify(results, null, 2));
    await storage.finalize([
      ...uploadFiles.map((f, i) => ({ relPath: f.relPath, status, containerId: res.childIds[i], mediaId: null })),
      { relPath: parentRel, status, containerId: res.containerId, mediaId: res.mediaId },
    ]);
    await summary(
      `## Instagram · carrusel ${preview ? "preview" : "publicado"} ${parts.iso}\n\n` +
        `- ${preview ? "🧪" : "✅"} **${content.kindLabel}: ${content.title}** (${files.length} láminas)` +
        `${res.mediaId ? `\n  media \`${res.mediaId}\`` : `\n  contenedor \`${res.containerId}\` (sin publicar)`}\n` +
        imageUrls.map((u, i) => `  ${i + 1}. ${u}`).join("\n")
    );
    log(`\n🎉 Carrusel ${preview ? "en preview (sin publicar)" : "publicado"}: ${content.kindLabel} — ${content.title}`);
  } catch (err) {
    if (err instanceof MetaError) console.error(`❌ ${err.message}`);
    else console.error(`❌ Error: ${err && err.message ? err.message : err}`);
    await summary(`## Instagram · ERROR carrusel ${parts.iso}\n\n\`${String(err && err.message ? err.message : err).replace(/`/g, "'")}\``);
    throw err;
  } finally {
    await storage.cleanup().catch(() => {});
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const isCI = Boolean(process.env.GITHUB_ACTIONS || process.env.CI);
  const { userId, token } = credentialsFromEnv();
  const hasSecrets = Boolean(userId && token);

  if (args.flags.has("verify") || args.flags.has("refresh-token")) {
    if (!hasSecrets) {
      console.error("❌ Faltan IG_USER_ID / INSTAGRAM_ACCESS_TOKEN en el entorno (GitHub Secrets).");
      process.exitCode = 1;
      return;
    }
    await runVerify();
    if (args.flags.has("refresh-token")) {
      log("\nℹ️  El recambio del token de larga duración debe guardarse como secreto nuevo:");
      log("   genera uno nuevo en el Explorador de la Graph API (o extiéndelo) y actualiza INSTAGRAM_ACCESS_TOKEN en GitHub Secrets antes de que caduque (~60 días).");
    }
    return;
  }

  const preview = args.flags.has("preview") || process.env.IG_MODE === "preview";
  const dryRun = args.flags.has("dry-run");
  const wantPublish = args.flags.has("publish") || (!dryRun && !preview && hasSecrets) || preview;

  if (!dryRun && !preview && isCI && !hasSecrets) {
    console.error("❌ En CI faltan los secretos IG_USER_ID / INSTAGRAM_ACCESS_TOKEN. Revísa Settings → Secrets and variables → Actions.");
    await summary("## Instagram · ERROR\n\nFaltan los secretos `IG_USER_ID` / `INSTAGRAM_ACCESS_TOKEN`.");
    process.exitCode = 1;
    return;
  }

  const parts = veParts(args.kv.date || process.env.IG_DATE || undefined);
  if (REEL_KINDS.includes(args.kv.type)) {
    await runReel({ args, parts, dryRun, preview, hasSecrets, isCI });
    return;
  }
  if (CAROUSEL_KINDS.includes(args.kv.type)) {
    await runCarousel({ args, parts, dryRun, preview, hasSecrets });
    return;
  }
  const items = planForDate(parts, args.kv.type || "all");
  const outDir = path.resolve(REPO_ROOT, args.kv.out || path.join("dist", "instagram", parts.iso));
  await mkdir(outDir, { recursive: true });

  log(`📅 Fecha objetivo (Caracas): ${parts.iso} — ${parts.dateLong}`);
  log(`🧾 Plan: ${items.map((i) => i.type).join(" → ")}`);
  const port = Number(args.kv.port || process.env.IG_LOCAL_PORT || 3217 + (process.pid % 40));

  const generated = await generateStories({
    repoRoot: REPO_ROOT,
    parts,
    items,
    outDir,
    port,
    logger: log,
  });

  const manifest = {
    date: parts.iso,
    dateLong: parts.dateLong,
    mode: dryRun ? "dry-run" : preview ? "preview" : wantPublish && hasSecrets ? "publish" : "dry-run (sin secretos)",
    items: generated.map(({ absPath, ...rest }) => rest),
  };
  await writeFile(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));

  if (dryRun || !wantPublish || !hasSecrets) {
    log(`\n🧪 Dry-run: ${generated.length} imagen(es) en ${outDir} (manifest.json). No se subió ni publicó nada.`);
    await summary(
      `## Instagram · dry-run ${parts.iso}\n\n` +
        generated.map((g) => `- \`${g.fileName}\` ${g.width}×${g.height} (${(g.bytes / 1024).toFixed(0)} KB) — ${g.kindLabel}: ${g.title}`).join("\n") +
        `\n\nSin secretos o con \`--dry-run\`: no se publicó nada.`
    );
    return;
  }

  // Publicación real (preview = sube + crea contenedor, no publica).
  const storageMode = resolveStorageMode(true);
  log(`🚀 Modo almacenamiento: ${storageMode}`);
  const storage = await createStorage({ repoRoot: REPO_ROOT, parts, mode: storageMode, logger: log });
  const results = [];
  try {
    const client = metaClient();
    const verified = await client.verify();
    log(`✅ Cuenta verificada: @${verified.ig.username || "?"} (${verified.ig.account_type || "?"})`);

    // Anti-duplicados: solo aplicar en ejecuciones programáticas (CI/GitHub Actions).
    // Las ejecuciones manuales siempre generan y publican todas las historias.
    const isProgrammatic = Boolean(process.env.GITHUB_ACTIONS || process.env.CI);
    const ledger = await storage.readLedger();
    const pending = isProgrammatic
      ? generated.filter((g) => {
          const rel = storageRelPath(parts, g.subtype, g.page - 1, g.totalPages);
          return !(ledger[rel] && ledger[rel].status === "published");
        })
      : generated;
    if (isProgrammatic && pending.length < generated.length) {
      log(`ℹ️  ${generated.length - pending.length} imagen(es) ya publicadas hoy según el ledger; se omiten (anti-duplicados).`);
    }
    if (!pending.length && isProgrammatic) {
      log("✅ Nada pendiente: las historias de hoy ya están publicadas.");
      await summary(`## Instagram · ${parts.iso}\n\nYa publicado hoy (ledger). Sin duplicados.`);
      return;
    }

    const files = pending.map((entry) => ({
      entry,
      relPath: storageRelPath(parts, entry.subtype, entry.page - 1, entry.totalPages),
    }));
    const urls = await storage.upload(files);

    for (const f of files) {
      const url = urls.get(f.relPath);
      if (!url) throw new Error(`El almacenamiento no devolvió URL pública para ${f.relPath}`);
      const res = await client.publishStory(url, { preview });
      const rec = {
        relPath: f.relPath,
        url,
        type: f.entry.type,
        subtype: f.entry.subtype,
        title: f.entry.title,
        status: preview ? "preview" : "published",
        containerId: res.containerId,
        mediaId: res.mediaId,
        preview: res.preview,
      };
      results.push(rec);
      log(`${preview ? "🧪 Preview" : "✅ Publicado"}: ${f.entry.kindLabel} — ${f.entry.title}` +
        (res.mediaId ? ` (media ${res.mediaId})` : ` (contenedor ${res.containerId})`));
    }

    await writeFile(path.join(outDir, "publish-results.json"), JSON.stringify({ date: parts.iso, results }, null, 2));
    if (!preview) {
      await storage.finalize(results.map(({ relPath, status, containerId, mediaId }) => ({ relPath, status, containerId, mediaId })));
    } else {
      await storage.finalize(results.map(({ relPath, status, containerId }) => ({ relPath, status, containerId })));
    }

    await summary(
      `## Instagram · ${preview ? "preview" : "publicado"} ${parts.iso}\n\n` +
        results.map((r) => `- ${r.status === "published" ? "✅" : "🧪"} **${r.title}** — ${r.url}${r.mediaId ? `\n  media \`${r.mediaId}\`` : ""}`).join("\n")
    );
    log(`\n🎉 Listo: ${parts.iso} procesado (${preview ? "preview sin publicar" : `publicado en @${verified.ig.username || "la cuenta"}`}).`);
  } catch (err) {
    // Dejar constancia accionable y limpiar el worktree siempre.
    if (err instanceof MetaError) console.error(`❌ ${err.message}`);
    else console.error(`❌ Error: ${err && err.message ? err.message : err}`);
    await summary(`## Instagram · ERROR ${parts.iso}\n\n\`${String(err && err.message ? err.message : err).replace(/`/g, "'")}\``);
    throw err;
  } finally {
    await storage.cleanup().catch(() => {});
  }
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
