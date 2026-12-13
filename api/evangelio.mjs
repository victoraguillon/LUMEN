// LUMEN · /api/evangelio — Lecturas del día (Breviarium, rito romano en español).
// Genera server-side (Node.js) las lecturas de la Misa del día litúrgico con
// la librería `breviarium`, que trae los textos en el paquete (100% offline,
// sin depender de feeds externos). Se conserva la misma ruta y la misma
// forma JSON ({ date, title, source, readings, reflection }) que consumía
// la vista, para compatibilidad total: el Service Worker sigue cacheando la
// respuesta (network-first) y sirve la última copia sin conexión.
import Breviarium, { loadBundledDataset } from "breviarium";
import { Romcal } from "romcal";
import { Spain_Es } from "@romcal/calendar.spain";
import {
  EXCEPCIONES,
  EXCEPCIONES_POR_FECHA,
  buildCelebrationPlan,
  buildPool,
  resolveRawReadings,
  rawToView,
  reflectionForCelebration,
  reflectionFromOfficiumOutput,
} from "./_lib/excepciones.mjs";
import { veTodayDate } from "./_lib/ve-time.mjs";

const SITE_URL = "https://lumenve.vercel.app";

// Tipo de Breviarium → forma canónica que espera la vista, en orden litúrgico:
// Primera lectura → Salmo → Segunda lectura → Aclamación → Evangelio.
const TYPE_MAP = {
  FIRSTLECTURE: { type: "lectura", label: "Primera lectura", order: 0 },
  PSALM: { type: "salmo", label: "Salmo", order: 1 },
  SECONDLECTURE: { type: "lectura", label: "Segunda lectura", order: 2 },
  ACCLAMATION: { type: "aleluya", label: "Aclamación", order: 3 },
  GOSPEL: { type: "gospel", label: "Evangelio", order: 4 },
};

function cleanRef(ref) {
  if (!ref) return "";
  return String(ref)
    .replace(/_/g, "") // marcadores de itálica propios de Breviarium
    .replace(/\s+/g, " ")
    .replace(/^Lectura Sálmica\s*/i, "") // prefijo espurio en algún salmo/cántico
    .trim();
}

// Convierte las «lecturas» crudas de Breviarium a la forma de la vista.
// Descarta entradas sin texto y duplicados por tipo base (p. ej. cuando el
// día trae la versión propia CELEBRATION_* además de la feria), prefiriendo
// la propia de la celebración. Devuelve el arreglo en orden litúrgico.
export function mapLecturas(lecturas) {
  const byBase = new Map();
  for (const r of lecturas || []) {
    const text = typeof r.texto === "string" ? r.texto.trim() : "";
    if (!text) continue;
    const raw = String(r.type || "").toUpperCase();
    const base = raw.replace(/^CELEBRATION_/, "");
    const propio = raw.startsWith("CELEBRATION_");
    const prev = byBase.get(base);
    if (prev) {
      if (propio && !prev._propio) {
        byBase.set(base, { ref: r.ref, texto: r.texto, base, _propio: true });
      }
      continue;
    }
    byBase.set(base, { ref: r.ref, texto: r.texto, base, _propio: propio });
  }

  const out = [...byBase.values()].map((r) => {
    const m = TYPE_MAP[r.base] || { type: "lectura", label: "Lectura", order: 5 };
    return { type: m.type, label: m.label, ref: cleanRef(r.ref), text: r.texto, _orden: m.order };
  });
  out.sort((a, b) => a._orden - b._orden);
  out.forEach((r) => delete r._orden);
  return out;
}

// Elige el conjunto de lecturas del ciclo litúrgico del día (A/B/C en
// domingos y solemnidades), con respaldo a ferias/días sin ciclo (ANY).
export function pickSet(sets, cycle) {
  if (!sets || !sets.length) return null;
  const wanted = cycle ? `YEAR_${cycle}` : null;
  return (
    (wanted && sets.find((s) => s.cycle === wanted)) ||
    sets.find((s) => s.cycle === "ANY") ||
    sets[0]
  );
}

function corsHeaders(req) {
  const origin = req.headers.origin;
  // Reflecta el origen de quien llama: el endpoint es GET público sin
  // credenciales, así nunca vuelve a romperse por host/puerto distinto
  // (p. ej. el dev server local o Live Server).
  return { "Access-Control-Allow-Origin": origin || SITE_URL, Vary: "Origin" };
}

function done(req, res, body, status = 200) {
  const h = corsHeaders(req);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", h["Access-Control-Allow-Origin"]);
  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=86400");
  res.end(JSON.stringify(body));
}

// --- Celebraciones concurrentes (selector calendario/festividad) -----------
// El pool de textos y el calendario romcal del año se construyen una sola
// vez por instancia (serverless reutiliza el módulo en caliente).
let poolPromise = null;
function getPool() {
  if (!poolPromise) poolPromise = loadBundledDataset().then(buildPool);
  return poolPromise;
}

const romcalCache = new Map();
function getRomcalCalendar(year) {
  if (!romcalCache.has(year)) {
    const p = new Romcal({ localizedCalendar: Spain_Es }).generateCalendar(year);
    p.catch(() => romcalCache.delete(year));
    romcalCache.set(year, p);
  }
  return romcalCache.get(year);
}

function commonsFor(id) {
  const defs = (Spain_Es.inputs && Spain_Es.inputs[id]) || [];
  const out = [];
  for (const d of defs) {
    if (Array.isArray(d.commonsDef)) out.push(...d.commonsDef);
    else if (d.commonsDef) out.push(d.commonsDef);
  }
  return out;
}

// Fecha a resolver: hoy, salvo ?date=YYYY-MM-DD explícito (la vista lo usa
// para consultar lecturas de otra fecha; rango amplio como cortafuegos).
function parseDateParam(req) {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(url.searchParams.get("date") || "");
    if (m) {
      const y = +m[1];
      if (y >= 2000 && y <= 2100) {
        const d = new Date(y, +m[2] - 1, +m[3]);
        if (!isNaN(d.getTime())) return d;
      }
    }
  } catch { /* sin fecha válida: hoy */ }
  // "Hoy" es el día de Caracas, no el del servidor: en Vercel (UTC) un
  // new Date() ya apunta a mañana desde las 20:00 VE.
  return veTodayDate();
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    const h = corsHeaders(req);
    res.setHeader("Access-Control-Allow-Origin", h["Access-Control-Allow-Origin"]);
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "GET") return done(req, res, { error: "Método no permitido" }, 405);

  try {
    const today = parseDateParam(req);
    const breviarium = new Breviarium(today);
    const [info, sets, officium] = await Promise.all([
      breviarium.getLiturgyInformation(today),
      breviarium.getLectures(today),
      // Comentario patrístico del Oficio de Lecturas (Meditación). Si falla,
      // degrada a reflexión vacía sin romper las lecturas.
      breviarium.getOfficium(today).catch(() => null),
    ]);
    const set = pickSet(sets, info && info.cycle);
    const readings = set ? mapLecturas(set.lecturas) : [];

    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const dateKey = `${yyyy}-${mm}-${dd}`;

    // Opciones elegibles del día (calendario común vs. festividad) y
    // conmemoraciones. Si algo falla aquí, se degrada al comportamiento
    // clásico de una sola celebración: nunca debe romper el endpoint.
    let options = null;
    let defaultOptionId = null;
    let commemoraciones = [];
    let romcalMainId = null;
    try {
      const pool = await getPool();
      const cal = await getRomcalCalendar(yyyy);
      let entries = ((cal && cal[dateKey]) || []).map((e) => ({
        id: e.id,
        titulo: e.name || e.id,
        precedencia: e.precedence,
      }));
      romcalMainId = entries.length ? entries[0].id : null;

      // Fiestas propias de fecha fija (Guadalupe, Coromoto…) no recogidas
      // así por el calendario de España: se elevan o reemplazan según la
      // tabla curada.
      const overlayId = EXCEPCIONES_POR_FECHA[`${mm}-${dd}`];
      if (overlayId) {
        const ov = EXCEPCIONES[overlayId];
        const ownIdx = entries.findIndex((e) => e.id === overlayId);
        const replIdx = ov.reemplazaId ? entries.findIndex((e) => e.id === ov.reemplazaId) : -1;
        if (replIdx >= 0) {
          entries.splice(replIdx, 1, {
            id: overlayId,
            titulo: ov.titulo,
            precedencia: entries[replIdx].precedencia,
            precedenciaElevada: ov.precedenciaElevada,
          });
        } else if (ownIdx >= 0) {
          entries[ownIdx] = { ...entries[ownIdx], precedenciaElevada: ov.precedenciaElevada };
        } else {
          entries.push({
            id: overlayId,
            titulo: ov.titulo,
            precedencia: ov.precedenciaElevada,
            precedenciaElevada: ov.precedenciaElevada,
          });
        }
      }

      if (entries.length) {
        const plan = buildCelebrationPlan(entries);
        const byId = new Map(entries.map((e) => [e.id, e]));
        options = [];
        for (const oid of plan.opciones) {
          const e = byId.get(oid);
          let lecturas;
          if (oid === romcalMainId && readings.length) {
            lecturas = readings; // principal de Breviarium (ciclo ya elegido)
          } else {
            const raw = resolveRawReadings(pool, oid, commonsFor(oid), info && info.cycle);
            lecturas = raw ? rawToView(raw) : [];
          }
          if (!lecturas || !lecturas.length) continue;
          // Meditación propia de esta celebración (también para festividades):
          // entrada del Oficio, celebración de referencia o Común de respaldo.
          const refl = reflectionForCelebration(pool, oid, commonsFor(oid));
          options.push({
            id: oid,
            titulo: (EXCEPCIONES[oid] && EXCEPCIONES[oid].titulo) || e.titulo,
            relacion: oid === romcalMainId && !EXCEPCIONES[oid] ? "calendario" : "festividad",
            precedencia: e.precedenciaElevada || e.precedencia || "",
            lecturas,
            ...(refl ? { reflection: refl } : {}),
          });
        }
        commemoraciones = plan.commemoraciones
          .map((cid) => {
            const e = byId.get(cid);
            return {
              id: cid,
              titulo: (EXCEPCIONES[cid] && EXCEPCIONES[cid].titulo) || (e && e.titulo) || cid,
              precedencia: (e && (e.precedenciaElevada || e.precedencia)) || "",
            };
          })
          .filter((c) => c.titulo);
        defaultOptionId = plan.defaultId;
        if (!options.some((o) => o.id === defaultOptionId)) {
          defaultOptionId = options.length ? options[0].id : null;
        }
        if (!options.length) options = null;
      }
    } catch (e) {
      console.error("[evangelio] opciones:", e && e.message);
      options = null;
      defaultOptionId = null;
      commemoraciones = [];
    }

    // Forma clásica: title/readings reflejan la opción preseleccionada.
    let finalTitle = (info && info.celebration) || "";
    let finalReadings = readings;
    // Meditación clásica (retrocompatible): la del Oficio del día; si la
    // opción preseleccionada trae la suya propia, esa manda.
    let reflection = reflectionFromOfficiumOutput(officium);
    if (options && options.length) {
      const def =
        options.find((o) => o.id === defaultOptionId) || options[0];
      finalReadings = def.lecturas;
      finalTitle =
        def.id === romcalMainId && readings.length ? finalTitle : def.titulo;
      if (!finalTitle) finalTitle = def.titulo;
      if (def.reflection && def.reflection.text) reflection = def.reflection;
    }

    if (!finalReadings || !finalReadings.length) {
      return done(req, res, { error: "No se pudieron obtener las lecturas de hoy" }, 502);
    }

    return done(req, res, {
      date: dateKey,
      title: finalTitle,
      source: "",
      readings: finalReadings,
      ...(options ? { options, defaultOptionId } : {}),
      commemoraciones,
      reflection: reflection
        ? { titulo: reflection.titulo || "", text: reflection.text, cite: reflection.cite || "" }
        : { text: "", cite: "" },
    });
  } catch (e) {
    console.error("[evangelio]", e);
    return done(req, res, { error: "No se pudo obtener el evangelio de hoy. Intenta más tarde." }, 502);
  }
}
