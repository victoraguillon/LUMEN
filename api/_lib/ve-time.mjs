// LUMEN · Hora/fecha en Venezuela (America/Caracas), independiente del TZ
// del servidor. En Vercel el servidor corre en UTC: desde las 20:00 VE el
// UTC ya cambió de día, y un `new Date()` ingenuo devuelve "mañana".
// El día litúrgico/evangelio de LUMEN es el de Caracas, no el del servidor.

export const VE_TZ = "America/Caracas";

export function veNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: VE_TZ,
      hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
    })
      .formatToParts(now)
      .filter((p) => p.type !== "literal")
      .map((p) => [p.type, p.value])
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

// Clave de fecha de hoy en Caracas: "AAAA-MM-DD".
export function veTodayKey(now = new Date()) {
  return veNow(now).date;
}

// Fecha de hoy en Caracas como Date a mediodía (hora del proceso): al
// mediodía, los getters locales (getFullYear/getMonth/getDate) dan el
// día de Caracas sin importar el TZ del servidor. La usan las APIs que
// resuelven "hoy" por defecto (p. ej. /api/evangelio sin ?date=).
export function veTodayDate(now = new Date()) {
  const [y, m, d] = veTodayKey(now).split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
