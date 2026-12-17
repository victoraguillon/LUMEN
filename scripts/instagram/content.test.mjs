import assert from "node:assert/strict";
import test from "node:test";
import {
  aguinaldoDayFor,
  isSunday,
  planForDate,
  reelRelPath,
  storageRelPath,
  veParts,
  VENERADOS_MMDD,
} from "./content.mjs";

test("veParts con override respeta la fecha natural y el mediodía Caracas", () => {
  const p = veParts("2026-12-25");
  assert.equal(p.iso, "2026-12-25");
  assert.equal(p.key, "12-25");
  assert.equal(p.noonUtcISO, "2026-12-25T16:00:00Z");
  assert.match(p.dateLong, /25 de diciembre de 2026/);
});

test("veParts sin override usa America/Caracas", () => {
  const p = veParts();
  assert.match(p.iso, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(p.key, `${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`);
});

test("aguinaldoDayFor mapea 15→1, 16→2 … 23→9 y 24→null fuera de temporada", () => {
  assert.equal(aguinaldoDayFor(veParts("2026-12-14")), null);
  assert.equal(aguinaldoDayFor(veParts("2026-12-15")), 1);
  assert.equal(aguinaldoDayFor(veParts("2026-12-16")), 2);
  assert.equal(aguinaldoDayFor(veParts("2026-12-17")), 3);
  assert.equal(aguinaldoDayFor(veParts("2026-12-23")), 9);
  assert.equal(aguinaldoDayFor(veParts("2026-12-24")), null);
  assert.equal(aguinaldoDayFor(veParts("2026-12-25")), null);
  assert.equal(aguinaldoDayFor(veParts("2026-06-16")), null);
});

test("plan: día normal = alimento → santo; en Aguinaldos manda la novena primero", () => {
  assert.deepEqual(
    planForDate(veParts("2026-06-16")).map((i) => i.type),
    ["alimento", "santo"]
  );
  const dic = planForDate(veParts("2026-12-20"));
  assert.deepEqual(dic.map((i) => i.type), ["aguinaldo", "alimento", "santo"]);
  assert.equal(dic[0].aguinaldoDay, 6);
});

test("plan forzado por tipo y error fuera de temporada", () => {
  assert.deepEqual(planForDate(veParts("2026-12-20"), "aguinaldo"), [
    { type: "aguinaldo", aguinaldoDay: 6 },
  ]);
  assert.throws(() => planForDate(veParts("2026-06-16"), "aguinaldo"), /15 al 24 de diciembre/);
  assert.throws(() => planForDate(veParts("2026-06-16"), "otro"), /Tipo inválido/);
});

test("weekday/dayOfYear y domingo en hora de Caracas", () => {
  assert.equal(veParts("2026-12-20").weekday, 0); // domingo
  assert.equal(isSunday(veParts("2026-12-20")), true);
  assert.equal(veParts("2026-12-21").weekday, 1);
  assert.equal(veParts("2026-12-25").dayOfYear, 359);
  assert.equal(veParts("2024-12-31").dayOfYear, 366); // bisiesto
});

test("venerados y ruta de reel", () => {
  assert.equal(VENERADOS_MMDD["09-11"], "Nuestra Señora de Coromoto");
  assert.equal(reelRelPath(veParts("2026-09-11"), "santo"), "ig/2026/09/11/santo-reel.mp4");
});

test("storageRelPath por subtipo y página", () => {
  const p = veParts("2026-12-25");
  assert.equal(storageRelPath(p, "solemnidad", 0, 1), "ig/2026/12/25/solemnidad.jpg");
  assert.equal(storageRelPath(p, "alimento", 1, 2), "ig/2026/12/25/alimento-pag2de2.jpg");
});
