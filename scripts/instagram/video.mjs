// scripts/instagram/video.mjs
// Motor de reels (Fase 2): voz en español (edge-tts, voces neuronales es-VE),
// subtítulos quemados (ASS) y render ffmpeg vertical 1080×1920 con zoom suave
// sobre la tarjeta de fondo y outro fijo con logo + promoción de la app.

import { execFile } from "node:child_process";
import { access, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);
const OUTRO_SEC = 3;

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function runnable(cmd) {
  try {
    await execFileP(cmd, ["-version"], { timeout: 15000 });
    return true;
  } catch {
    return false;
  }
}

let ffmpegCache = null;
export async function resolveFfmpeg() {
  if (ffmpegCache) return ffmpegCache;
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  candidates.push("ffmpeg");
  // imageio-ffmpeg (pip): binario completo (libx264/libass) en local.
  for (const py of ["python", "python3"]) {
    try {
      const { stdout } = await execFileP(py, ["-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"], { timeout: 20000 });
      const p = stdout.trim();
      if (p) candidates.push(p);
    } catch {}
  }
  candidates.push("ffmpeg");
  // Playwright (último recurso; puede no traer x264/subtítulos).
  const homes = [process.env.LOCALAPPDATA, path.join(os.homedir(), ".cache/ms-playwright")].filter(Boolean);
  for (const home of homes) {
    const base = home.includes("ms-playwright") ? home : path.join(home, "ms-playwright");
    try {
      for (const d of await readdir(base)) {
        if (!d.startsWith("ffmpeg-")) continue;
        for (const f of await readdir(path.join(base, d))) {
          if (/^ffmpeg(-win64)?(\.exe)?$/.test(f)) candidates.push(path.join(base, d, f));
        }
      }
    } catch {}
  }
  for (const c of candidates) {
    if ((c === "ffmpeg" || (await exists(c))) && (await runnable(c))) {
      ffmpegCache = c;
      return c;
    }
  }
  throw new Error(
    "No se encontró un ffmpeg utilizable. Instala ffmpeg en el PATH o con `python -m pip install imageio-ffmpeg`, o define FFMPEG_PATH."
  );
}

export async function synthesizeVoice(text, outMp3, logger = console.log) {
  const voice = process.env.IG_TTS_VOICE || "es-VE-PaolaNeural";
  const rate = process.env.IG_TTS_RATE || "-8%";
  const scriptPath = `${outMp3}.script.txt`;
  await mkdir(path.dirname(outMp3), { recursive: true });
  await writeFile(scriptPath, text, "utf8");
  logger(`🔊 Voz ${voice} (ritmo ${rate}) → ${path.basename(outMp3)}`);
  let lastErr = null;
  for (const py of [process.env.PYTHON, "python", "python3"].filter(Boolean)) {
    try {
      await execFileP(py, ["-m", "edge_tts", "--file", scriptPath, "--voice", voice, "--rate", rate, "--write-media", outMp3], {
        timeout: 300000,
        maxBuffer: 10 * 1024 * 1024,
      });
      const info = await stat(outMp3).catch(() => null);
      if (info && info.size > 0) return outMp3;
      lastErr = new Error("edge-tts no generó el MP3");
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    `Falló la síntesis de voz (edge-tts). Instálala con \`python -m pip install edge-tts\`. Detalle: ${(lastErr && lastErr.message || "").slice(0, 300)}`
  );
}

export async function probeDurationSec(ffmpeg, file) {
  try {
    await execFileP(ffmpeg, ["-hide_banner", "-i", file], { timeout: 30000 });
    return null;
  } catch (err) {
    const text = `${err.stderr || ""} ${err.stdout || ""}`;
    const m = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(text);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    throw new Error(`No pude leer la duración de ${file}: ${text.slice(0, 200)}`);
  }
}

function assTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec - Math.floor(sec)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function chunkText(text, maxChars = 64) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const chunks = [];
  let cur = "";
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (cand.length > maxChars && cur) {
      chunks.push(cur);
      cur = w;
    } else {
      cur = cand;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

// Subtítulos: reparte la duración entre frases en proporción a su longitud.
export function buildAss(sentences, totalSec) {
  const clean = sentences.map((s) => String(s || "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const weights = clean.map((s) => Math.max(8, s.length));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const events = [];
  let t = 0;
  clean.forEach((sentence, i) => {
    const dur = (weights[i] / totalW) * totalSec;
    const chunks = chunkText(sentence.replace(/[{}]/g, ""));
    chunks.forEach((chunk, j) => {
      const start = t + (dur * j) / Math.max(1, chunks.length);
      const end = t + (dur * (j + 1)) / Math.max(1, chunks.length);
      events.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Default,,0,0,0,,${chunk}`);
    });
    t += dur;
  });
  return [
    "[Script Info]",
    "Title: LUMEN reel",
    "ScriptType: v4.00+",
    "PlayResX: 1080",
    "PlayResY: 1920",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Default,Arial,54,&H00FFFFFF,&H000000FF,&H9A000000,&HAA000000,-1,0,0,0,100,100,0,0,3,2,0,2,64,64,250,1",
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...events,
    "",
  ].join("\n");
}

async function findFont() {
  const candidates = [
    process.env.IG_FONT_PATH,
    "C:\\Windows\\Fonts\\arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
  ].filter(Boolean);
  for (const c of candidates) {
    if (await exists(c)) return c;
  }
  return null;
}

const escFilterPath = (p) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
const escDrawtext = (s) => String(s).replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'").replace(/%/g, "\\%");

export async function renderReel({ ffmpeg, backgroundImage, logoImage, voiceMp3, assPath, outMp4, voiceSec, logger = console.log }) {
  await mkdir(path.dirname(outMp4), { recursive: true });
  const font = await findFont();
  if (!font) logger("⚠️  Sin fuente para el outro (define IG_FONT_PATH); el cierre irá solo con logo/fondo");
  const mainSec = Math.max(5, voiceSec);
  const draw = font
    ? `,drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext("LUMEN")}':fontsize=96:fontcolor=white:x=(w-text_w)/2:y=1020,` +
      `drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext("Evangelio, santos y formación católica")}':fontsize=42:fontcolor=0xE8DCC0:x=(w-text_w)/2:y=1160,` +
      `drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext("Descarga gratis en lumenve.vercel.app")}':fontsize=46:fontcolor=white:x=(w-text_w)/2:y=1245`
    : "";
  // Entradas: 0 = fondo (loop), 1 = logo (loop), 2 = voz.
  const filter = [
    `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,` +
      `eq=brightness=-0.06:saturation=0.95,` +
      `zoompan=z='min(1+on*0.0006,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30,` +
      `drawbox=x=0:y=1490:w=iw:h=430:color=black@0.48:t=fill,` +
      `subtitles='${escFilterPath(path.basename(assPath))}',format=yuv420p,settb=AVTB[main]`,
    `color=c=0x1B0F16:s=1080x1920:d=${OUTRO_SEC}:r=30[outrobg]`,
    `[1:v]scale=430:-1,format=rgba[logo]`,
    `[outrobg][logo]overlay=(W-w)/2:520${draw},format=yuv420p,settb=AVTB[outro]`,
    `[main][outro]concat=n=2:v=1:a=0[vout]`,
    `[2:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[voice]`,
    `anullsrc=channel_layout=stereo:sample_rate=44100,atrim=0:${OUTRO_SEC}[sil]`,
    `[voice][sil]concat=n=2:v=0:a=1[aout]`,
  ].join(";");

  const args = [
    "-y",
    "-loop", "1", "-framerate", "30", "-t", String(mainSec + 0.5), "-i", backgroundImage,
    "-loop", "1", "-framerate", "30", "-t", String(OUTRO_SEC), "-i", logoImage,
    "-i", voiceMp3,
    "-filter_complex", filter,
    "-map", "[vout]", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-profile:v", "high", "-level", "4.2",
    "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
    "-movflags", "+faststart", "-shortest",
    outMp4,
  ];
  logger(`🎬 Renderizando reel (${mainSec.toFixed(1)}s + outro ${OUTRO_SEC}s)…`);
  await execFileP(ffmpeg, args, {
    cwd: path.dirname(assPath),
    timeout: 600000,
    maxBuffer: 20 * 1024 * 1024,
  });
  const info = await stat(outMp4).catch(() => null);
  if (!info || info.size < 100000) throw new Error(`El MP4 generado es inválido o muy pequeño (${outMp4})`);
  return outMp4;
}

export const REEL_OUTRO_SEC = OUTRO_SEC;
