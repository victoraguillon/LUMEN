// LUMEN · Excepciones y celebraciones concurrentes para /api/evangelio.
//
// Breviarium resuelve UN solo día principal (calendario fijo de España) y
// descarta las celebraciones concurrentes legítimas (memorias opcionales
// frente a la feria, segundas memorias obligadas) y las fiestas propias de
// otros calendarios (Américas/Venezuela). Este módulo aporta:
//   1. Una tabla curada de celebraciones propias cuyo texto no viene en el
//      dataset de Breviarium (Guadalupe, Coromoto, Juan Diego, Loreto y las
//      tres memorias obligadas sin lecturas en el dataset), resueltas contra
//      el pool de textos del propio Breviarium (misma traducción).
//   2. Un respaldo por "Común" para las memorias opcionales sin lecturas
//      propias en el dataset: se usan las lecturas del Común de su categoría
//      (Mártires, Obispos, Pastores…), como permite el Misal para memorias.
//      Si el dataset trae lecturas propias del santo, esas mandan siempre.
//   3. El plan de opciones de un día: qué celebraciones se ofrecen como
//      lecturas elegibles (selector) y cuáles quedan solo como
//      conmemoración, según la precedencia litúrgica (menor número = manda).
//
// La detección de celebraciones concurrentes la hace romcal (capa que ya
// usa Breviarium) en el handler; aquí solo se resuelven textos y opciones.

const KIND_MAP = {
  FIRSTLECTURE: { type: "lectura", label: "Primera lectura", order: 0 },
  PSALM: { type: "salmo", label: "Salmo", order: 1 },
  SECONDLECTURE: { type: "lectura", label: "Segunda lectura", order: 2 },
  ACCLAMATION: { type: "aleluya", label: "Aclamación", order: 3 },
  GOSPEL: { type: "gospel", label: "Evangelio", order: 4 },
};

export function cleanRef(ref) {
  if (!ref) return "";
  return String(ref)
    .replace(/_/g, "")
    .replace(/\s+/g, " ")
    .replace(/^Lectura Sálmica\s*/i, "")
    .trim();
}

// Recorta la referencia corta ("Lc 1, 39-45") desde el valor del pool,
// que trae el texto completo con el inciso entre guiones bajos.
function shortRef(refVal) {
  if (!refVal) return "";
  const head = String(refVal).split(":")[0];
  return cleanRef(head);
}

function normRefKey(refVal) {
  return shortRef(refVal).toLowerCase().replace(/\s+/g, " ");
}

// ---------------------------------------------------------------------------
// Pool de textos del dataset de Breviarium
// ---------------------------------------------------------------------------
export function buildPool(dataset) {
  const refMap = new Map((dataset.commons.lecturas_referencia || []).map((r) => [r.id, r.val]));
  const txtMap = new Map((dataset.commons.lecturas_texto || []).map((r) => [r.id, r.val]));
  // Tablas del Oficio de Lecturas (comentario patrístico): título/cita/texto.
  const oficioTitMap = new Map((dataset.commons.oficio_titulos || []).map((r) => [r.id, r.val]));
  const oficioCitMap = new Map((dataset.commons.oficio_citas || []).map((r) => [r.id, r.val]));
  const oficioTxtMap = new Map((dataset.commons.oficio_textos || []).map((r) => [r.id, r.val]));
  const oficioById = new Map();
  for (const e of dataset.schedules.officium || []) {
    if (e && e.id && !oficioById.has(e.id)) oficioById.set(e.id, e);
  }
  const scheduleById = new Map();
  const byRef = new Map(); // normRef -> Map(textoId -> {count, text, ref})

  for (const e of dataset.schedules.lectures || []) {
    if (!scheduleById.has(e.id)) scheduleById.set(e.id, []);
    scheduleById.get(e.id).push(e);
    for (const l of e.lecturas || []) {
      if (!l || l.ref == null || l.ref < 0 || l.texto == null || l.texto < 0) continue;
      const text = txtMap.get(l.texto);
      if (!text || !text.trim()) continue;
      const key = normRefKey(refMap.get(l.ref));
      if (!key) continue;
      if (!byRef.has(key)) byRef.set(key, new Map());
      const m = byRef.get(key);
      const prev = m.get(l.texto);
      if (prev) prev.count++;
      else m.set(l.texto, { count: 1, text, ref: shortRef(refMap.get(l.ref)) });
    }
  }
  return { refMap, txtMap, scheduleById, byRef, oficioTitMap, oficioCitMap, oficioTxtMap, oficioById };
}

// Busca un pasaje por su referencia ("Lc 1, 39-45") en todo el pool.
// Si hay variantes de texto, elige la más usada (empate: la más larga).
export function findByRef(pool, refText) {
  const key = normRefKey(refText);
  const m = pool.byRef.get(key);
  if (!m || !m.size) return null;
  let best = null;
  for (const cand of m.values()) {
    if (!best || cand.count > best.count ||
        (cand.count === best.count && cand.text.length > best.text.length)) {
      best = cand;
    }
  }
  return best ? { ref: best.ref, text: best.text } : null;
}

// Lecturas crudas ({kind, ref, text}) de una celebración del dataset.
// Acepta entradas MEMORY (tipos CELEBRATION_*) y ANY (tipos planos).
export function datasetRawReadings(pool, id, cycle) {
  const entries = pool.scheduleById.get(id);
  if (!entries || !entries.length) return null;
  const wanted = cycle ? `YEAR_${cycle}` : null;
  const entry =
    (wanted && entries.find((e) => e.cycle === wanted)) ||
    entries.find((e) => e.cycle === "ANY") ||
    entries.find((e) => e.cycle === "MEMORY") ||
    entries[0];
  return rawFromEntry(pool, entry);
}

function rawFromEntry(pool, entry) {
  if (!entry) return null;
  const out = [];
  const seen = new Set();
  for (const l of entry.lecturas || []) {
    const rawType = String(l.type || "").toUpperCase().replace(/^CELEBRATION_/, "");
    if (!KIND_MAP[rawType]) continue; // ignora COMMENT, ALTERNATIVE_*, SHORT_GOSPEL…
    if (seen.has(rawType) || l.ref == null || l.ref < 0 || l.texto == null || l.texto < 0) continue;
    const text = pool.txtMap.get(l.texto);
    if (!text || !text.trim()) continue;
    seen.add(rawType);
    out.push({ kind: rawType, ref: shortRef(pool.refMap.get(l.ref)), text });
  }
  return out.length ? out : null;
}

// Pasa las lecturas crudas a la forma que espera la vista.
export function rawToView(rawList) {
  const byKind = new Map();
  for (const r of rawList || []) {
    if (!r || !KIND_MAP[r.kind] || !r.text || !String(r.text).trim()) continue;
    if (!byKind.has(r.kind)) byKind.set(r.kind, r);
  }
  return [...byKind.values()]
    .map((r) => {
      const m = KIND_MAP[r.kind];
      return { type: m.type, label: m.label, ref: cleanRef(r.ref), text: r.text, _o: m.order };
    })
    .sort((a, b) => a._o - b._o)
    .map(({ _o, ...r }) => r);
}

// ---------------------------------------------------------------------------
// Tabla curada de excepciones (celebraciones sin lecturas en Breviarium)
// ---------------------------------------------------------------------------
// precedenciaElevada: rango en el calendario propio (Américas/Venezuela)
// cuando supera al del Romano General/España. `desdeCelebracion` reutiliza
// las lecturas de otra celebración del dataset; `sustituciones` cambia
// alguna lectura por referencia; `lecturasRefs` da el conjunto completo.
export const EXCEPCIONES = {
  // Patrona de las Américas: fiesta propia (8c) en el calendario de las
  // Américas, del que hereda Venezuela. Formulario propio del Misal:
  // Za 2,14-17 / Lc 1,46-55 / Lc 1,39-45 (las dos primeras llegan vía
  // Nuestra Señora del Carmen, que usa el mismo formulario mariano).
  our_lady_of_guadalupe: {
    titulo: "Nuestra Señora de Guadalupe",
    mesDia: "12-12",
    precedenciaElevada: "PROPER_FEAST_8C",
    desdeCelebracion: "our_lady_of_mount_carmel",
    sustituciones: { GOSPEL: "Lc 1, 39-45" },
  },
  // Patrona de Venezuela (08-09). En el calendario de España ese día es la
  // Natividad de la Virgen María; aquí se celebra con su formulario propio
  // (mismo juego de lecturas de la Natividad: Mi 5,1-4 / Sal 12,6 / Mt 1).
  our_lady_of_coromoto: {
    titulo: "Nuestra Señora de Coromoto",
    mesDia: "09-08",
    precedenciaElevada: "PROPER_SOLEMNITY_4A",
    reemplazaId: "nativity_of_the_blessed_virgin_mary",
    desdeCelebracion: "nativity_of_the_blessed_virgin_mary",
  },
  // Memoria opcional (12-12 enclave 09-12): Sabiduría / Sal 95 / Visita.
  juan_diego_cuauhtlatoatzin: {
    titulo: "San Juan Diego Cuauhtlatoatzin",
    lecturasRefs: [
      { kind: "FIRSTLECTURE", ref: "Eclo 24, 1-2.8-12" },
      { kind: "PSALM", ref: "Sal 95, 1-2a.2b-3.7-8a.10" },
      { kind: "GOSPEL", ref: "Lc 1, 39-45" },
    ],
  },
  // Casa de Nazaret: formulario de la Anunciación (Lc 1,26-38 como evangelio).
  our_lady_of_loreto: {
    titulo: "Nuestra Señora de Loreto",
    desdeCelebracion: "presentation_of_the_blessed_virgin_mary",
    sustituciones: { GOSPEL: "Lc 1, 26-38" },
  },
  // Las tres memorias obligadas del Romano General sin lecturas en el
  // dataset. Se celebran con las lecturas de su Común, como hace el Misal
  // en el Propio de los Santos para estas memorias.
  polycarp_of_smyrna_bishop: {
    titulo: "San Policarpo, obispo y mártir",
    desdeCelebracion: "cornelius_i_pope_and_cyprian_of_carthage_bishop_martyrs",
  },
  perpetua_of_carthage_and_felicity_of_carthage_martyrs: {
    titulo: "Santas Perpetua y Felicidad, mártires",
    desdeCelebracion: "vincent_of_saragossa_deacon",
  },
  john_baptist_de_la_salle_priest: {
    titulo: "San Juan Bautista de la Salle, presbítero",
    desdeCelebracion: "john_bosco_priest",
  },
  most_holy_name_of_jesus: {
    titulo: "Santísimo Nombre de Jesús",
    lecturasRefs: [
      { kind: "FIRSTLECTURE", ref: "Ef 1, 3-6.11-12" },
      { kind: "PSALM", ref: "Sal 97, 1-2.3cd-9" },
      { kind: "GOSPEL", ref: "Mt 1, 18-25" },
    ],
  },
};

export const EXCEPCIONES_POR_FECHA = Object.fromEntries(
  Object.entries(EXCEPCIONES)
    .filter(([, v]) => v.mesDia)
    .map(([id, v]) => [v.mesDia, id]),
);

function overlayRawReadings(pool, entry) {
  let raw = null;
  if (entry.desdeCelebracion) {
    raw = datasetRawReadings(pool, entry.desdeCelebracion) || [];
    const byKind = new Map(raw.map((r) => [r.kind, r]));
    for (const [kind, ref] of Object.entries(entry.sustituciones || {})) {
      const found = findByRef(pool, ref);
      if (found) byKind.set(kind, { kind, ref: found.ref, text: found.text });
    }
    raw = [...byKind.values()];
  } else if (entry.lecturasRefs) {
    raw = [];
    for (const item of entry.lecturasRefs) {
      const found = findByRef(pool, item.ref);
      if (found) raw.push({ kind: item.kind, ref: found.ref, text: found.text });
    }
  }
  return raw && raw.length ? raw : null;
}

// ---------------------------------------------------------------------------
// Respaldo por Común para memorias sin lecturas propias en el dataset
// ---------------------------------------------------------------------------
// Representante del dataset cuyas lecturas (del Común de su categoría) se
// usan cuando una memoria obligada/opcional no trae juego propio. Las
// lecturas propias del dataset, si existen, siempre tienen prioridad.
export const COMMON_REPRESENTATIVES = {
  Martyrs: "vincent_of_saragossa_deacon",
  Bishops: "francis_de_sales_bishop",
  Pastors: "anthony_of_padua_priest",
  Educators: "john_bosco_priest",
  Virgins: "agnes_of_rome_virgin",
  HolyWomen: "monica_of_hippo",
  Religious: "clare_of_assisi_virgin",
  DoctorsOfTheChurch: "thomas_aquinas_priest",
  BlessedVirginMary: "our_lady_of_mount_carmel",
  Saints: "john_of_avila_priest",
};

// Categorías para las celebraciones cuyo commonsDef viene vacío en romcal
// (principalmente memorias propias de España agregadas sin Común asignado).
const CATEGORY_BY_ID = {
  most_holy_name_of_jesus: "Saints",
  joseph_the_worker: "Saints",
  most_holy_name_of_mary: "BlessedVirginMary",
  paul_of_the_cross_priest: "Pastors",
  dedication_of_the_basilicas_of_saints_peter_and_paul_apostles: "Saints",
  eulogius_of_cordoba_bishop: "Bishops",
  fructuosus_of_tarragona_bishop_and_augurius_of_tarragona_and_eulogius_of_tarragona_deacons_martyrs: "Bishops",
  ildephonsus_of_toledo_bishop: "Bishops",
  hermenegild_the_visigoths_martyr: "Martyrs",
  paschal_baylon_religious: "Pastors",
  joaquina_of_saint_francis_of_assisi_de_vedruna_religious: "HolyWomen",
  ferdinand_iii_of_castile: "Saints",
  maria_micaela_of_the_blessed_sacrament_desmaisieres_virgin: "HolyWomen",
  pelagius_of_cordoba_martyr: "Martyrs",
  ezequiel_moreno_bishop: "Bishops",
  francis_borgia_priest: "Pastors",
  thomas_of_villanova_bishop: "Bishops",
  mary_soledad_torres_acosta_virgin: "HolyWomen",
  peter_of_alcantara_priest: "Pastors",
  leander_of_seville_bishop: "Bishops",
  eulalia_of_merida_virgin: "Virgins",
  perpetua_of_carthage_and_felicity_of_carthage_martyrs: "Martyrs",
};

export function heuristicCategory(id) {
  if (CATEGORY_BY_ID[id]) return CATEGORY_BY_ID[id];
  if (/_bishop($|_)/.test(id) || id.includes("_bishops_")) return "Bishops";
  if (/martyr/.test(id)) return "Martyrs";
  if (/virgin($|_)/.test(id)) return "Virgins";
  if (/(_priest|_deacon|_religious($|_))/.test(id)) return "Pastors";
  return "Saints";
}

export function commonCategoryFor(id, commonsDefs) {
  for (const c of commonsDefs || []) {
    if (c && COMMON_REPRESENTATIVES[c]) return c;
  }
  return heuristicCategory(id);
}

// Lecturas crudas para una celebración: overlay curado > dataset > Común.
export function resolveRawReadings(pool, id, commonsDefs, cycle) {
  const overlay = EXCEPCIONES[id];
  if (overlay) {
    const raw = overlayRawReadings(pool, overlay);
    if (raw) return raw;
  }
  const own = datasetRawReadings(pool, id, cycle);
  if (own && own.some((r) => r.kind === "GOSPEL")) return own;
  const category = commonCategoryFor(id, commonsDefs);
  const repId = COMMON_REPRESENTATIVES[category];
  if (repId && repId !== id) {
    const rep = datasetRawReadings(pool, repId);
    if (rep && rep.some((r) => r.kind === "GOSPEL")) return rep;
  }
  return own;
}

// ---------------------------------------------------------------------------
// Comentario patrístico (segunda lectura del Oficio de Lecturas) — Meditación
// ---------------------------------------------------------------------------
// Breviarium expone el comentario en tres variantes por día (_a/_i/_p) y no
// elige: su README documenta y muestra la principal (_a). Se toma _a como
// variante principal y _p/_i solo como respaldo si _a viniera vacía (en las
// memorias/fiestas propias las tres suelen coincidir).
export function cleanPatristicText(s) {
  if (!s) return "";
  return String(s)
    .replace(/<[^>]*>/g, "") // etiquetas <i>…</i> propias del dataset
    .replace(/\$/g, "") // marcadores de itálica $…$ en título/cita/texto
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function cleanPatristicLine(s) {
  return cleanPatristicText(s).replace(/\s+/g, " ").trim();
}

// Reflexión desde una entrada cruda del Oficio (ids numéricos del dataset).
export function reflectionFromOfficiumEntry(pool, entry) {
  if (!pool || !entry) return null;
  for (const suf of ["a", "p", "i"]) {
    const text = cleanPatristicText(pool.oficioTxtMap && pool.oficioTxtMap.get(entry["lp_texto_" + suf]));
    if (!text) continue;
    return {
      titulo: cleanPatristicLine(pool.oficioTitMap && pool.oficioTitMap.get(entry["lp_tit_" + suf])),
      text,
      cite: cleanPatristicLine(pool.oficioCitMap && pool.oficioCitMap.get(entry["lp_cita_" + suf])),
    };
  }
  return null;
}

// Reflexión desde la salida ya resuelta de getOfficium() (strings).
export function reflectionFromOfficiumOutput(off) {
  if (!off) return null;
  for (const suf of ["a", "p", "i"]) {
    const text = cleanPatristicText(off["lectura_patristica_texto_" + suf]);
    if (!text) continue;
    return {
      titulo: cleanPatristicLine(off["lectura_patristica_titulo_" + suf]),
      text,
      cite: cleanPatristicLine(off["lectura_patristica_cita_" + suf]),
    };
  }
  return null;
}

// Reflexión propia de una celebración: entrada del Oficio > celebración de
// referencia del overlay (p. ej. Guadalupe → Monte Carmelo) > Común de su
// categoría, en la misma lógica con la que se resuelven las lecturas.
export function reflectionForCelebration(pool, id, commonsDefs) {
  if (!pool || !pool.oficioById || !id) return null;
  const direct = reflectionFromOfficiumEntry(pool, pool.oficioById.get(id));
  if (direct) return direct;
  const ov = EXCEPCIONES[id];
  if (ov && ov.desdeCelebracion) {
    const ref = reflectionFromOfficiumEntry(pool, pool.oficioById.get(ov.desdeCelebracion));
    if (ref) return ref;
  }
  const repId = COMMON_REPRESENTATIVES[commonCategoryFor(id, commonsDefs)];
  if (repId && repId !== id) {
    const rep = reflectionFromOfficiumEntry(pool, pool.oficioById.get(repId));
    if (rep) return rep;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Plan de opciones del día según precedencias
// ---------------------------------------------------------------------------
export function precNum(precedence) {
  const m = String(precedence || "").match(/_(\d+)[A-Z]*$/);
  return m ? parseInt(m[1], 10) : 99;
}

// entries: [{id, titulo, precedencia, precedenciaElevada?}] en el orden de
// romcal (principal primero). Devuelve {opciones:[ids], commemoraciones,
// defaultId}. Reglas:
//  - Entradas de igual precedencia efectiva que la mayor: todas elegibles.
//  - Memoria opcional (12) frente a feria (13): ambas elegibles.
//  - Fiesta propia elevada (p. ej. Guadalupe 8c) frente a feria (13):
//    ambas elegibles, preseleccionada la festividad.
//  - El resto (precedencia menor que la del día): solo conmemoración.
export function buildCelebrationPlan(entries) {
  const list = (entries || []).filter((e) => e && e.id);
  if (!list.length) return { opciones: [], commemoraciones: [], defaultId: null };
  const eff = (e) => precNum(e.precedenciaElevada || e.precedencia);
  const main = list[0];
  const top = Math.min(...list.map(eff));

  const opciones = [];
  const commemoraciones = [];
  for (const e of list) {
    const n = eff(e);
    const esPrincipalRomcal = e === main;
    const esElevada = !!e.precedenciaElevada && n < precNum(e.precedencia);
    let elegible = false;
    if (n === top) elegible = true;
    else if (e.precedenciaElevada && n === top) elegible = true;
    else if (n === 12 && precNum(main.precedencia) === 13 && !main.precedenciaElevada) elegible = true;
    else if (esPrincipalRomcal && precNum(e.precedencia) === 13 && top === 12 && !e.precedenciaElevada) elegible = true;
    else if (esPrincipalRomcal && top < 13 && list.some((x) => x.precedenciaElevada && eff(x) === top)) elegible = true;
    if (elegible) opciones.push(e.id);
    else commemoraciones.push(e.id);
  }

  let defaultId = opciones[0] || null;
  const elevatedWinner = list.find((e) => e.precedenciaElevada && eff(e) === top && opciones.includes(e.id));
  if (elevatedWinner) defaultId = elevatedWinner.id;
  else if (opciones.includes(main.id)) defaultId = main.id;

  return { opciones, commemoraciones, defaultId };
}
