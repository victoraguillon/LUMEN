// scripts/instagram/content.mjs
// Fecha «hoy» en America/Caracas y plan diario de historias para Instagram.
// La fecha objetivo manda en todo el pipeline (generación, nombres, ledger),
// igual que en la app: el santoral y el alimento se resuelven para ese día.

export const VE_TZ = "America/Caracas";

const pad2 = (n) => String(n).padStart(2, "0");

export function veParts(overrideISO) {
  let year, month, day;
  if (overrideISO) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(overrideISO);
    if (!m) throw new Error(`Fecha inválida «${overrideISO}»; usa YYYY-MM-DD`);
    [, year, month, day] = m.map(Number);
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      throw new Error(`Fecha inválida «${overrideISO}»`);
    }
  } else {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: VE_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const get = (t) => Number(parts.find((p) => p.type === t).value);
    year = get("year");
    month = get("month");
    day = get("day");
  }
  const iso = `${year}-${pad2(month)}-${pad2(day)}`;
  // Mediodía de Caracas (16:00 UTC) de ese día: cualquier lectura con
  // hora local de Caracas cae en la misma fecha natural.
  const noonUtcISO = `${iso}T16:00:00Z`;
  const dateLong = new Intl.DateTimeFormat("es-VE", {
    timeZone: VE_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(noonUtcISO));
  const ref = new Date(noonUtcISO);
  return {
    iso,
    year,
    month,
    day,
    dayOfMonth: day,
    // 16:00Z = mediodía en Caracas: el día UTC coincide con el natural VE.
    weekday: ref.getUTCDay(), // 0 = domingo
    dayOfYear: Math.floor((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86400000),
    key: `${pad2(month)}-${pad2(day)}`,
    noonUtcISO,
    dateLong: dateLong.charAt(0).toUpperCase() + dateLong.slice(1),
  };
}

// Día de la Novena de Aguinaldos para una fecha de diciembre (null fuera de
// la temporada 15–24). El 15 comparte el Día 1 con el 16, igual que en la app.
export function aguinaldoDayFor(parts) {
  if (parts.month !== 12) return null;
  if (parts.day === 15) return 1;
  if (parts.day >= 16 && parts.day <= 24) return parts.day - 15;
  return null;
}

// Plan de historias del día, en orden de publicación:
//   1) Aguinaldos (solo 15–24 dic): la campaña manda en la mañana.
//   2) Alimento del Día.
//   3) Santo del Día — o Solemnidad/Fiesta del Día si el resolver v91 manda
//      otra celebración (el subtipo exacto lo confirma la generación).
// `forced` permite publicar un solo tipo (`--type=santo|alimento|aguinaldo`).
export function planForDate(parts, forced) {
  const aguinaldoDay = aguinaldoDayFor(parts);
  const all = [];
  if (aguinaldoDay) all.push({ type: "aguinaldo", aguinaldoDay });
  all.push({ type: "alimento" });
  all.push({ type: "santo" });

  if (!forced || forced === "all") return all;
  if (!["santo", "alimento", "aguinaldo"].includes(forced)) {
    throw new Error(`Tipo inválido «${forced}»; usa santo, alimento, aguinaldo o all`);
  }
  const only = all.filter((i) => i.type === forced);
  if (!only.length) {
    throw new Error(
      forced === "aguinaldo"
        ? `La Novena de Aguinaldos está habilitada del 15 al 24 de diciembre; ${parts.iso} está fuera de temporada`
        : `No hay historia de tipo «${forced}» para ${parts.iso}`
    );
  }
  return only;
}

// Ruta del archivo dentro del almacenamiento público (rama ig-media o bucket).
export function storageRelPath(parts, subtype, pageIdx, pageTotal) {
  const suffix = pageTotal > 1 ? `-pag${pageIdx + 1}de${pageTotal}` : "";
  return `ig/${parts.year}/${pad2(parts.month)}/${pad2(parts.day)}/${subtype}${suffix}.jpg`;
}

export function ledgerRelPath(parts) {
  return `ig-log/${parts.iso}.json`;
}

// Santos «muy venerados» con reel propio en la tarde (Fase 2). Las
// solemnidades tienen su propio reel y mandan sobre esta lista. Editar aquí.
export const VENERADOS_MMDD = {
  "01-14": "Divina Pastora",
  "03-19": "San José",
  "07-11": "San Benito",
  "09-08": "Virgen del Valle",
  "09-11": "Nuestra Señora de Coromoto",
  "10-04": "San Francisco de Asís",
  "11-18": "Virgen de Chiquinquirá",
  "12-12": "Nuestra Señora de Guadalupe",
  "12-13": "Santa Lucía",
};

export function isSunday(parts) {
  return parts.weekday === 0;
}

// Ruta del MP4 dentro del almacenamiento público (ledger comparte fecha).
export function reelRelPath(parts, subtype) {
  return `ig/${parts.year}/${pad2(parts.month)}/${pad2(parts.day)}/${subtype}-reel.mp4`;
}

// Rutas de las láminas JPG de un carrusel (Fase 3) y clave del post padre en
// el ledger (no es un archivo: solo marca que el carrusel ya se publicó).
export function carouselRelPath(parts, subtype, pageIdx) {
  return `ig/${parts.year}/${pad2(parts.month)}/${pad2(parts.day)}/${subtype}-${pageIdx + 1}.jpg`;
}

export function carouselParentRelPath(parts, subtype) {
  return `ig/${parts.year}/${pad2(parts.month)}/${pad2(parts.day)}/${subtype}-post.json`;
}
