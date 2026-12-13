import { test } from "node:test";
import assert from "node:assert/strict";
import { loadBundledDataset } from "breviarium";
import {
  precNum,
  cleanRef,
  buildCelebrationPlan,
  buildPool,
  heuristicCategory,
  resolveRawReadings,
  cleanPatristicText,
  reflectionFromOfficiumOutput,
  reflectionForCelebration,
} from "./excepciones.mjs";

test("precNum extrae el rango de la precedencia", () => {
  assert.equal(precNum("WEEKDAY_13"), 13);
  assert.equal(precNum("OPTIONAL_MEMORIAL_12"), 12);
  assert.equal(precNum("GENERAL_MEMORIAL_10"), 10);
  assert.equal(precNum("PRIVILEGED_WEEKDAY_9"), 9);
  assert.equal(precNum("PROPER_FEAST__PRINCIPAL_PATRON_OF_A_REGION_8C"), 8);
  assert.equal(precNum("PROPER_SOLEMNITY__PRINCIPAL_PATRON_4A"), 4);
  assert.equal(precNum(""), 99);
  assert.equal(precNum(null), 99);
});

test("cleanRef limpia marcadores de Breviarium", () => {
  assert.equal(cleanRef("Lectura Sálmica  Lc 1, 46-55"), "Lc 1, 46-55");
  assert.equal(cleanRef("  Za 2, _14-17_ "), "Za 2, 14-17");
  assert.equal(cleanRef(null), "");
});

test("plan: memoria opcional frente a feria — ambas elegibles, manda la feria", () => {
  const plan = buildCelebrationPlan([
    { id: "advent_2_wednesday", titulo: "Miércoles", precedencia: "WEEKDAY_13" },
    { id: "juan_diego_cuauhtlatoatzin", titulo: "Juan Diego", precedencia: "OPTIONAL_MEMORIAL_12" },
  ]);
  assert.deepEqual(plan.opciones, ["advent_2_wednesday", "juan_diego_cuauhtlatoatzin"]);
  assert.equal(plan.defaultId, "advent_2_wednesday");
  assert.deepEqual(plan.commemoraciones, []);
});

test("plan: Guadalupe elevada (8C) frente a feria de Adviento — preseleccionada", () => {
  const plan = buildCelebrationPlan([
    { id: "advent_2_saturday", titulo: "Sábado", precedencia: "WEEKDAY_13" },
    { id: "our_lady_of_guadalupe", titulo: "Guadalupe", precedencia: "OPTIONAL_MEMORIAL_12", precedenciaElevada: "PROPER_FEAST_8C" },
  ]);
  assert.deepEqual(plan.opciones, ["advent_2_saturday", "our_lady_of_guadalupe"]);
  assert.equal(plan.defaultId, "our_lady_of_guadalupe");
  assert.deepEqual(plan.commemoraciones, []);
});

test("plan: Guadalupe en domingo privilegiado — solo conmemoración", () => {
  const plan = buildCelebrationPlan([
    { id: "advent_3_sunday", titulo: "Domingo", precedencia: "PRIVILEGED_SUNDAY_2" },
    { id: "our_lady_of_guadalupe", titulo: "Guadalupe", precedencia: "OPTIONAL_MEMORIAL_12", precedenciaElevada: "PROPER_FEAST_8C" },
  ]);
  assert.deepEqual(plan.opciones, ["advent_3_sunday"]);
  assert.equal(plan.defaultId, "advent_3_sunday");
  assert.deepEqual(plan.commemoraciones, ["our_lady_of_guadalupe"]);
});

test("plan: memoria opcional en feria privilegiada — solo conmemoración", () => {
  const plan = buildCelebrationPlan([
    { id: "lent_weekday", titulo: "Feria de Cuaresma", precedencia: "PRIVILEGED_WEEKDAY_9" },
    { id: "some_saint", titulo: "Santo", precedencia: "OPTIONAL_MEMORIAL_12" },
  ]);
  assert.deepEqual(plan.opciones, ["lent_weekday"]);
  assert.deepEqual(plan.commemoraciones, ["some_saint"]);
});

test("plan: dos memorias obligadas el mismo día — ambas elegibles", () => {
  const plan = buildCelebrationPlan([
    { id: "immaculate_heart_of_mary", titulo: "Corazón", precedencia: "GENERAL_MEMORIAL_10" },
    { id: "boniface_of_mainz_bishop", titulo: "Bonifacio", precedencia: "GENERAL_MEMORIAL_10" },
  ]);
  assert.deepEqual(plan.opciones, ["immaculate_heart_of_mary", "boniface_of_mainz_bishop"]);
  assert.equal(plan.defaultId, "immaculate_heart_of_mary");
});

test("plan: día simple — una sola opción", () => {
  const plan = buildCelebrationPlan([
    { id: "advent_3_sunday", titulo: "Domingo", precedencia: "PRIVILEGED_SUNDAY_2" },
  ]);
  assert.deepEqual(plan.opciones, ["advent_3_sunday"]);
  assert.equal(plan.defaultId, "advent_3_sunday");
  assert.deepEqual(plan.commemoraciones, []);
});

test("categoría heurística para commonsDef vacío", () => {
  assert.equal(heuristicCategory("sebastian_of_milan_martyr"), "Martyrs");
  assert.equal(heuristicCategory("eulalia_of_merida_virgin"), "Virgins");
  assert.equal(heuristicCategory("ildephonsus_of_toledo_bishop"), "Bishops");
});

test("resolución de lecturas reales desde el pool de Breviarium", async () => {
  const pool = buildPool(await loadBundledDataset());
  const kinds = (raw) => (raw || []).map((r) => r.kind).sort().join(",");

  const guadalupe = resolveRawReadings(pool, "our_lady_of_guadalupe", []);
  assert.ok(guadalupe && guadalupe.length >= 3, "Guadalupe debe tener lecturas");
  assert.equal(kinds(guadalupe), "FIRSTLECTURE,GOSPEL,PSALM");
  assert.ok(guadalupe.find((r) => r.kind === "GOSPEL").ref.includes("Lc 1, 39-45"));
  assert.ok(guadalupe.find((r) => r.kind === "FIRSTLECTURE").ref.includes("Za 2"));

  const juanDiego = resolveRawReadings(pool, "juan_diego_cuauhtlatoatzin", ["Saints"]);
  assert.ok(juanDiego && juanDiego.some((r) => r.kind === "GOSPEL"), "Juan Diego debe tener evangelio");

  const coromoto = resolveRawReadings(pool, "our_lady_of_coromoto", []);
  assert.ok(coromoto && coromoto.some((r) => r.kind === "GOSPEL"), "Coromoto debe tener evangelio");

  const laSalle = resolveRawReadings(pool, "john_baptist_de_la_salle_priest", ["Pastors", "Educators"]);
  assert.ok(laSalle && laSalle.length >= 3, "De la Salle (sin lecturas en dataset) debe resolverse");

  const polycarp = resolveRawReadings(pool, "polycarp_of_smyrna_bishop", ["Martyrs", "Bishops"]);
  assert.ok(polycarp && polycarp.length >= 3, "Policarpo debe resolverse");

  // Memoria opcional sin juego propio en el dataset: respaldo del Común.
  const sebastian = resolveRawReadings(pool, "sebastian_of_milan_martyr", ["Martyrs"]);
  assert.ok(sebastian && sebastian.some((r) => r.kind === "GOSPEL"), "Común de mártires debe resolver");

  // Celebración con juego propio en el dataset: manda el suyo, no el Común.
  const boniface = resolveRawReadings(pool, "boniface_of_mainz_bishop", []);
  assert.ok(boniface && boniface.find((r) => r.kind === "GOSPEL").ref.includes("Jn 10"));
});

test("cleanPatristicText quita etiquetas y marcadores $…$ de Breviarium", () => {
  assert.equal(
    cleanPatristicText("<i>Escucha</i> mis $palabras$  hoy."),
    "Escucha mis palabras hoy."
  );
  assert.equal(cleanPatristicText(""), "");
  assert.equal(cleanPatristicText(null), "");
});

test("reflectionFromOfficiumOutput elige _a y respalda con _p/_i", () => {
  const off = {
    lectura_patristica_titulo_a: "Título A",
    lectura_patristica_cita_a: "Autor $Obra $",
    lectura_patristica_texto_a: "Texto <i>A</i>.",
    lectura_patristica_titulo_p: "Título P",
    lectura_patristica_cita_p: "Autor P",
    lectura_patristica_texto_p: "Texto P.",
    lectura_patristica_texto_i: "Texto I.",
  };
  const r = reflectionFromOfficiumOutput(off);
  assert.equal(r.titulo, "Título A");
  assert.equal(r.cite, "Autor Obra");
  assert.equal(r.text, "Texto A.");

  const sinA = { ...off, lectura_patristica_texto_a: "  " };
  assert.equal(reflectionFromOfficiumOutput(sinA).titulo, "Título P");

  assert.equal(reflectionFromOfficiumOutput(null), null);
  assert.equal(reflectionFromOfficiumOutput({}), null);
});

test("reflexión patrística real: día, festividad propia y Guadalupe", async () => {
  const pool = buildPool(await loadBundledDataset());

  // Día con Oficio propio (Adviento): la variante principal _a.
  const adv = reflectionForCelebration(pool, "advent_4_sunday", []);
  assert.ok(adv && adv.text.length > 500);
  assert.match(adv.cite, /Ambrosio/);
  assert.doesNotMatch(adv.text, /[$<]/);
  assert.doesNotMatch(adv.cite, /\$/);

  // Festividad sin entrada propia en el Oficio: celebración de referencia.
  const gua = reflectionForCelebration(pool, "our_lady_of_guadalupe", []);
  assert.ok(gua && gua.text.length > 500);
  assert.match(gua.cite, /León Magno/);

  const cor = reflectionForCelebration(pool, "our_lady_of_coromoto", []);
  assert.ok(cor && cor.text.length > 500);

  // Memoria sin entrada propia: respaldo por su Común.
  const ang = reflectionForCelebration(pool, "angela_merici_virgin", ["Virgins"]);
  assert.ok(ang && ang.text.length > 500);
});
