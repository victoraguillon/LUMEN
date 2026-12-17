// scripts/instagram/video.mjs
// Motor de reels «historia» (Fase 2 rediseñada): voz masculina venezolana
// (edge-tts es-VE-SebastianNeural, tono documental), múltiples escenas a
// pantalla completa con zoom/paneo por beat, subtítulos karaoke ARRIBA con
// la palabra actual destacada, chips de datos (fechas/cifras) y outro fijo
// con logo + @lumenve_ + promoción de la app. Referencia: reels narrados
// de Un Cristiano Inquieto (ver EJEMPLOS/).

import { execFile } from "node:child_process";
import { access, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileP = promisify(execFile);
const OUTRO_SEC = 4;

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
  // Voz masculina venezolana, tono documental grave (como los reels de
  // referencia a los que LUMEN se adapta desde el rediseño «historia»).
  const voice = process.env.IG_TTS_VOICE || "es-VE-SebastianNeural";
  const rate = process.env.IG_TTS_RATE || "+0%";
  const pitch = process.env.IG_TTS_PITCH || "-2Hz";
  const scriptPath = `${outMp3}.script.txt`;
  await mkdir(path.dirname(outMp3), { recursive: true });
  await writeFile(scriptPath, text, "utf8");
  logger(`🔊 Voz ${voice} (ritmo ${rate}, pitch ${pitch}) → ${path.basename(outMp3)}`);
  let lastErr = null;
  for (const py of [process.env.PYTHON, "python", "python3"].filter(Boolean)) {
    try {
      await execFileP(py, ["-m", "edge_tts", "--file", scriptPath, "--voice", voice, "--rate", rate, "--pitch", pitch, "--write-media", outMp3], {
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

// Subtítulos estilo «historia» (referencia): arriba, frase a frase, con la
// palabra actual en blanco/negrita y el resto en gris (karaoke por palabra).
// La duración de cada frase/palabra se reparte en proporción a su longitud.
const ASS_GRAY = "{\\c&H00B8BDC4&}";
const ASS_WHITE_BOLD = "{\\c&H00FFFFFF&\\b1}";

function assEscapeWord(word) {
  return String(word || "").replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();
}

function chunkWords(sentence, maxWords = 6) {
  const words = String(sentence || "").split(/\s+/).filter(Boolean);
  const chunks = [];
  for (let i = 0; i < words.length; i += maxWords) chunks.push(words.slice(i, i + maxWords));
  return chunks.length ? chunks : [[]];
}

function wrapChunkLines(words) {
  const text = words.join(" ");
  if (words.length < 4 || text.length <= 26) return [words];
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half), words.slice(half)];
}

export function buildAss(sentences, totalSec) {
  const clean = sentences
    .map((s) => String(s || "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const weights = clean.map((s) => Math.max(8, s.length));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const events = [];
  let t = 0;
  clean.forEach((sentence, i) => {
    const dur = (weights[i] / totalW) * totalSec;
    const sentStart = t;
    const chunks = chunkWords(sentence.replace(/[{}]/g, ""));
    const sentChars = Math.max(1, sentence.length);
    let charsBefore = 0;
    chunks.forEach((chunk) => {
      const chunkText = chunk.join(" ");
      const chunkDur = Math.max(0.3, (dur * chunkText.length) / sentChars);
      const chunkStart = sentStart + (dur * charsBefore) / sentChars;
      const lines = wrapChunkLines(chunk);
      // Índices globales de palabra dentro del chunk, por línea.
      const lineStartIdx = [];
      let acc = 0;
      for (const line of lines) { lineStartIdx.push(acc); acc += line.length; }
      const totalChunkChars = Math.max(1, chunkText.length + chunk.length - 1);
      let chunkCharsBefore = 0;
      chunk.forEach((rawWord, wi) => {
        const word = assEscapeWord(rawWord);
        const wStart = chunkStart + (chunkDur * chunkCharsBefore) / totalChunkChars;
        const wEnd = Math.max(wStart + 0.22, chunkStart + (chunkDur * (chunkCharsBefore + rawWord.length)) / totalChunkChars);
        const renderedLines = lines.map((line, li) => {
          const base = lineStartIdx[li];
          return line
            .map((w, j) => {
              const gi = base + j;
              const ew = assEscapeWord(w);
              return gi === wi ? `${ASS_WHITE_BOLD}${ew}${ASS_GRAY}` : ew;
            })
            .join(" ");
        });
        events.push(
          `Dialogue: 0,${assTime(wStart)},${assTime(wEnd)},Default,,0,0,0,,${ASS_GRAY}${renderedLines.join("\\N")}`
        );
        chunkCharsBefore += rawWord.length + 1;
      });
      charsBefore += chunkText.length + 1;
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
    "Style: Default,Arial,48,&H00FFFFFF,&H00C4BDB8,&H9A000000,&HAA000000,0,0,0,0,100,100,0,0,1,3,1,0,8,40,40,250,1",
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

function zoomVariant(i, frames) {
  const F = Math.max(1, frames);
  const centerX = "iw/2-(iw/zoom/2)";
  switch (i % 4) {
    case 0: return { z: `1+0.16*on/${F}`, x: centerX, y: "ih/2-(ih/zoom/2)" };
    case 1: return { z: `1+0.16*on/${F}`, x: centerX, y: "(ih/zoom)*0.10" };
    case 2: return { z: `1+0.16*on/${F}`, x: centerX, y: "ih-(ih/zoom)" };
    default: return { z: `1.20-0.16*on/${F}`, x: centerX, y: "ih/2-(ih/zoom/2)" };
  }
}

export async function renderReel({ ffmpeg, backgroundImage, scenes, logoImage, voiceMp3, assPath, outMp4, voiceSec, logger = console.log }) {
  await mkdir(path.dirname(outMp4), { recursive: true });
  const font = await findFont();
  if (!font) logger("⚠️  Sin fuente para chips/outro (define IG_FONT_PATH); el cierre irá solo con logo/fondo");
  const mainSec = Math.max(5, voiceSec);
  const sceneList = (Array.isArray(scenes) && scenes.length ? scenes : [{ image: backgroundImage }])
    .filter((s) => s && s.image);
  if (!sceneList.length) throw new Error("renderReel: sin imágenes de escena");

  // Duraciones: se normalizan para que la suma sea exactamente la voz.
  const rawDurs = sceneList.map((s) => Math.max(0.8, Number(s.durationSec) || 1));
  const totalRaw = rawDurs.reduce((a, b) => a + b, 0) || 1;
  const durs = rawDurs.map((d) => (d / totalRaw) * mainSec);
  const starts = [];
  durs.reduce((acc, d, i) => { starts[i] = acc; return acc + d; }, 0);
  const chips = font
    ? sceneList
        .map((s, i) => ({ text: String(s.chip || "").trim(), start: starts[i], end: starts[i] + durs[i] }))
        .filter((c) => c.text)
    : [];

  const parts = [];
  sceneList.forEach((scene, i) => {
    const frames = Math.max(1, Math.round(durs[i] * 30));
    const zv = zoomVariant(i, frames);
    parts.push(
      `[${i}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,` +
        `eq=brightness=-0.04:saturation=1.03,` +
        `zoompan=z='${zv.z}':x='${zv.x}':y='${zv.y}':d=1:s=1080x1920:fps=30,` +
        `format=yuv420p,settb=AVTB[sc${i}]`
    );
  });
  const concatIn = sceneList.map((_, i) => `[sc${i}]`).join("");
  parts.push(`${concatIn}concat=n=${sceneList.length}:v=1:a=0[scenes]`);

  // Sombra superior escalonada para legibilidad de los subtítulos de arriba.
  const shade = [0.42, 0.32, 0.22, 0.12]
    .map((a, k) => `,drawbox=x=0:y=${k * 95}:w=iw:h=95:color=black@${a}:t=fill`)
    .join("");
  const chipDraw = chips
    .map(
      (c) =>
        `,drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext(c.text)}':fontsize=78:fontcolor=0xFFD97A:` +
        `box=1:boxcolor=black@0.62:boxborderw=20:x=(w-text_w)/2:y=1330:enable='between(t,${c.start.toFixed(2)},${c.end.toFixed(2)})'`
    )
    .join("");
  parts.push(
    `[scenes]${shade}${chipDraw},subtitles='${escFilterPath(path.basename(assPath))}',format=yuv420p,settb=AVTB[main]`
  );

  const n = sceneList.length;
  const draw = font
    ? `,drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext("LUMEN")}':fontsize=104:fontcolor=white:x=(w-text_w)/2:y=1040,` +
      `drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext("@lumenve_")}':fontsize=58:fontcolor=0xC9A84C:x=(w-text_w)/2:y=1185,` +
      `drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext("Seguir a LUMEN")}':fontsize=44:fontcolor=white:box=1:boxcolor=black@0.45:boxborderw=16:x=(w-text_w)/2:y=1310,` +
      `drawtext=fontfile='${escFilterPath(font)}':text='${escDrawtext("lumenve.vercel.app")}':fontsize=42:fontcolor=0xBFD7EA:x=(w-text_w)/2:y=1430`
    : "";
  parts.push(
    `color=c=0x0B2545:s=1080x1920:d=${OUTRO_SEC}:r=30[outrobg]`,
    `[${n}:v]scale=440:-1,format=rgba[logo]`,
    `[outrobg][logo]overlay=(W-w)/2:540${draw},format=yuv420p,settb=AVTB[outro]`,
    `[main][outro]concat=n=2:v=1:a=0[vout]`,
    `[${n + 1}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[voice]`,
    `anullsrc=channel_layout=stereo:sample_rate=44100,atrim=0:${OUTRO_SEC}[sil]`,
    `[voice][sil]concat=n=2:v=0:a=1[aout]`
  );

  const args = ["-y"];
  sceneList.forEach((scene, i) => {
    args.push("-loop", "1", "-framerate", "30", "-t", String(durs[i] + 0.1), "-i", scene.image);
  });
  args.push(
    "-loop", "1", "-framerate", "30", "-t", String(OUTRO_SEC), "-i", logoImage,
    "-i", voiceMp3,
    "-filter_complex", parts.join(";"),
    "-map", "[vout]", "-map", "[aout]",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-profile:v", "high", "-level", "4.2",
    "-c:a", "aac", "-b:a", "128k", "-ar", "44100",
    "-movflags", "+faststart", "-shortest",
    outMp4
  );
  logger(`🎬 Renderizando reel (${sceneList.length} escenas, ${mainSec.toFixed(1)}s + outro ${OUTRO_SEC}s)…`);
  await execFileP(ffmpeg, args, {
    cwd: path.dirname(assPath),
    timeout: 900000,
    maxBuffer: 20 * 1024 * 1024,
  });
  const info = await stat(outMp4).catch(() => null);
  if (!info || info.size < 100000) throw new Error(`El MP4 generado es inválido o muy pequeño (${outMp4})`);
  return outMp4;
}

export const REEL_OUTRO_SEC = OUTRO_SEC;
