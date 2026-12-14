// scripts/instagram/storage.mjs
// Publica las imágenes generadas en una URL pública que Meta pueda descargar
// (la API no acepta archivos locales). Dos modos:
//   · github (defecto en Actions): rama pública `ig-media` del propio repo.
//     La imagen queda en https://raw.githubusercontent.com/<owner>/<repo>/ig-media/ig/AAAA/MM/DD/…
//     y un ledger ig-log/AAAA-MM-DD.json registra qué se publicó (anti-duplicados).
//   · supabase: bucket público vía REST con service_role (solo si se definen
//     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y SUPABASE_STORAGE_BUCKET).
//   · none: dry-run local, no sube nada.

import { execFile } from "node:child_process";
import { copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { ledgerRelPath } from "./content.mjs";

const execFileP = promisify(execFile);

function git(cwd, args) {
  return execFileP("git", args, { cwd, maxBuffer: 10 * 1024 * 1024 }).then((r) => String(r.stdout || "").trim());
}

const encPath = (p) => p.split("/").map(encodeURIComponent).join("/");

export function resolveStorageMode(uploadRequested) {
  const forced = process.env.IG_MEDIA_MODE;
  if (forced) {
    if (!["github", "supabase", "none"].includes(forced)) {
      throw new Error(`IG_MEDIA_MODE inválido «${forced}»; usa github, supabase o none`);
    }
    return forced;
  }
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return "supabase";
  return uploadRequested ? "github" : "none";
}

class NoneStorage {
  mode = "none";
  async readLedger() { return {}; }
  async upload(files) { return new Map(files.map((f) => [f.relPath, null])); }
  async finalize() {}
  async cleanup() {}
}

class SupabaseStorage {
  mode = "supabase";
  constructor(parts, logger) {
    this.parts = parts;
    this.logger = logger;
    this.base = process.env.SUPABASE_URL.replace(/\/+$/, "");
    this.key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET || "ig-publish";
  }
  objectUrl(relPath, isPublic) {
    return `${this.base}/storage/v1/object/${isPublic ? "public/" : ""}${this.bucket}/${encPath(relPath)}`;
  }
  async put(relPath, body, contentType) {
    const res = await fetch(this.objectUrl(relPath, false), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${this.key}`,
        apikey: this.key,
        "Content-Type": contentType,
        "x-upsert": "true",
      },
      body,
    });
    if (!res.ok) throw new Error(`Supabase Storage PUT ${relPath} → HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  async readLedger() {
    try {
      const res = await fetch(this.objectUrl(ledgerRelPath(this.parts), true));
      if (!res.ok) return {};
      return (await res.json()) || {};
    } catch {
      return {};
    }
  }
  async upload(files) {
    const urls = new Map();
    for (const f of files) {
      const body = await readFile(f.entry.absPath);
      await this.put(f.relPath, body, "image/jpeg");
      const url = this.objectUrl(f.relPath, true);
      urls.set(f.relPath, url);
      this.logger(`↑ Supabase: ${url}`);
    }
    return urls;
  }
  async finalize(updates) {
    const merged = (await this.readLedger()) || {};
    const entries = { ...(merged.entries || {}) };
    for (const u of updates) entries[u.relPath] = { ...entries[u.relPath], ...u, updatedAt: new Date().toISOString() };
    await this.put(
      ledgerRelPath(this.parts),
      Buffer.from(JSON.stringify({ date: this.parts.iso, entries }, null, 2)),
      "application/json"
    );
  }
  async cleanup() {}
}

class GithubStorage {
  mode = "github";
  constructor(repoRoot, parts, logger) {
    this.repoRoot = repoRoot;
    this.parts = parts;
    this.logger = logger;
    this.branch = process.env.IG_MEDIA_BRANCH || "ig-media";
    this.remote = process.env.IG_MEDIA_GIT_REMOTE || "origin";
    this.worktree = path.join(repoRoot, ".ig-media-work");
    this.tmpBranch = null;
    this.ledger = null;
  }

  async rawBase() {
    if (process.env.IG_MEDIA_RAW_BASE) return process.env.IG_MEDIA_RAW_BASE.replace(/\/+$/, "");
    if (process.env.GITHUB_REPOSITORY) {
      return `https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}`;
    }
    if (this.remote !== "origin") {
      throw new Error("Modo github con remoto no «origin»: define IG_MEDIA_RAW_BASE para construir las URLs");
    }
    const url = await git(this.repoRoot, ["remote", "get-url", this.remote]);
    const m = /github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url.trim());
    if (!m) throw new Error(`No pude deducir owner/repo de «${url}»; define IG_MEDIA_RAW_BASE`);
    return `https://raw.githubusercontent.com/${m[1]}/${m[2]}`;
  }

  async init() {
    this.base = await this.rawBase();
    await git(this.repoRoot, ["worktree", "remove", "--force", this.worktree]).catch(() => {});
    await rm(this.worktree, { recursive: true, force: true });
    let branchExists = true;
    try {
      await git(this.repoRoot, ["fetch", "--no-tags", this.remote, this.branch]);
    } catch {
      branchExists = false;
    }
    if (branchExists) {
      await git(this.repoRoot, ["worktree", "add", "--detach", this.worktree, "FETCH_HEAD"]);
    } else {
      this.tmpBranch = `ig-media-tmp-${process.pid}`;
      await git(this.repoRoot, ["worktree", "add", "--orphan", "-b", this.tmpBranch, this.worktree]);
    }
    await git(this.worktree, ["config", "user.name", "LUMEN Instagram Bot"]);
    await git(this.worktree, ["config", "user.email", "bot@lumenve.vercel.app"]);
    this.ledger = await this.readLedgerFile();
    this.logger(`Rama pública ${this.branch}: ${branchExists ? "existente" : "nueva"} (${this.base}/${this.branch})`);
  }

  async readLedgerFile() {
    try {
      const raw = await readFile(path.join(this.worktree, ledgerRelPath(this.parts)), "utf8");
      return JSON.parse(raw);
    } catch {
      return { date: this.parts.iso, entries: {} };
    }
  }

  async readLedger() {
    if (!this.ledger) await this.init();
    return this.ledger.entries || {};
  }

  async commitPush(message) {
    await git(this.worktree, ["add", "--", "ig", "ig-log"]).catch(() => {});
    const status = await git(this.worktree, ["status", "--porcelain", "--", "ig", "ig-log"]);
    if (!status) return false;
    await git(this.worktree, ["commit", "-m", message]);
    await git(this.worktree, ["push", this.remote, `HEAD:${this.branch}`]);
    return true;
  }

  async writeLedger() {
    const dest = path.join(this.worktree, ...ledgerRelPath(this.parts).split("/"));
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, JSON.stringify(this.ledger, null, 2));
  }

  async upload(files) {
    if (!this.ledger) await this.init();
    const urls = new Map();
    for (const f of files) {
      const dest = path.join(this.worktree, ...f.relPath.split("/"));
      await mkdir(path.dirname(dest), { recursive: true });
      await copyFile(f.entry.absPath, dest);
      const info = await stat(dest);
      if (!info.size) throw new Error(`Archivo vacío tras copiar: ${f.relPath}`);
      this.ledger.entries = this.ledger.entries || {};
      this.ledger.entries[f.relPath] = {
        ...this.ledger.entries[f.relPath],
        type: f.entry.type,
        subtype: f.entry.subtype,
        title: f.entry.title,
        status: "uploaded",
        updatedAt: new Date().toISOString(),
      };
      const url = `${this.base}/${this.branch}/${encPath(f.relPath)}`;
      urls.set(f.relPath, url);
      this.logger(`↑ ${this.branch}: ${url}`);
    }
    await this.writeLedger();
    await this.commitPush(`instagram: imágenes ${this.parts.iso} (sin publicar aún)`);
    return urls;
  }

  async finalize(updates) {
    if (!this.ledger) await this.init();
    if (!updates.length) return;
    this.ledger.entries = this.ledger.entries || {};
    for (const u of updates) {
      this.ledger.entries[u.relPath] = {
        ...this.ledger.entries[u.relPath],
        ...u,
        updatedAt: new Date().toISOString(),
      };
    }
    await this.writeLedger();
    await this.commitPush(`instagram: publicado ${this.parts.iso}`);
  }

  async cleanup() {
    await git(this.repoRoot, ["worktree", "remove", "--force", this.worktree]).catch(() => {});
    await rm(this.worktree, { recursive: true, force: true });
    await git(this.repoRoot, ["worktree", "prune"]).catch(() => {});
    if (this.tmpBranch) {
      await git(this.repoRoot, ["branch", "-D", this.tmpBranch]).catch(() => {});
      this.tmpBranch = null;
    }
  }
}

export async function createStorage({ repoRoot, parts, mode, logger = console.log }) {
  const resolved = mode === "auto" ? resolveStorageMode(true) : mode || resolveStorageMode(false);
  if (resolved === "none") return new NoneStorage();
  if (resolved === "supabase") {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Modo supabase sin SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY en secretos");
    }
    return new SupabaseStorage(parts, logger);
  }
  const storage = new GithubStorage(repoRoot, parts, logger);
  await storage.init();
  return storage;
}
