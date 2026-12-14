#!/usr/bin/env node
/* scripts/instagram-publish.mjs — Publicación automática de LUMEN en Instagram.
 *
 * Uso:
 *   node scripts/instagram-publish.mjs --verify                 Fase 0: valida token/``IG_USER_ID``
 *   node scripts/instagram-publish.mjs --dry-run                Solo genera las imágenes del día (sin subir/publicar)
 *   node scripts/instagram-publish.mjs                          Publica las historias del día (santo + alimento [+ aguinaldo 15–24 dic])
 *   node scripts/instagram-publish.mjs --date=2026-12-25        Otro día (mediodía Caracas)
 *   node scripts/instagram-publish.mjs --type=aguinaldo         Un solo tipo: santo | alimento | aguinaldo | all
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
import { planForDate, storageRelPath, veParts } from "./instagram/content.mjs";
import { generateStories } from "./instagram/generate.mjs";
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
  const { ig, me } = await client.verify();
  log("✅ Token válido. Cuenta vinculada a la app:");
  log(JSON.stringify({ ig, me }, null, 2));
  if (ig.account_type && !/BUSINESS|CREATOR/i.test(String(ig.account_type))) {
    log(`⚠️  ATENCIÓN: account_type = ${ig.account_type}. La API de publicación exige cuenta Profesional (BUSINESS/CREATOR) vinculada a una Página de Facebook.`);
  }
  await summary(
    `## Instagram · verificación\n\n- Usuario: **@${ig.username || "?"}**\n- Tipo: \`${ig.account_type || "?"}\`\n- ID: \`${ig.id || client.userId}\`\n- Token: válido (sin caducar a la fecha de la comprobación)`
  );
  return ig;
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

    const ledger = await storage.readLedger();
    const pending = generated.filter((g) => {
      const rel = storageRelPath(parts, g.subtype, g.page - 1, g.totalPages);
      return !(ledger[rel] && ledger[rel].status === "published");
    });
    if (pending.length < generated.length) {
      log(`ℹ️  ${generated.length - pending.length} imagen(es) ya publicadas hoy según el ledger; se omiten (anti-duplicados).`);
    }
    if (!pending.length) {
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
