import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCarouselContent,
  parseNewsItems,
  resolveCarouselKind,
  TUTORIALS,
} from "./carousel.mjs";
import { carouselParentRelPath, carouselRelPath, veParts } from "./content.mjs";
import { InstagramMeta } from "./meta.mjs";

test("carousel-auto alterna por semana: par → app, impar → tutorial", () => {
  // 2026-12-15 (martes): dayOfYear 349 → semana 49 (impar) → tutorial.
  assert.equal(resolveCarouselKind("carousel-auto", veParts("2026-12-15")), "carousel-tutorial");
  // 2026-12-22: dayOfYear 356 → semana 50 (par) → app.
  assert.equal(resolveCarouselKind("carousel-auto", veParts("2026-12-22")), "carousel-app");
  assert.equal(resolveCarouselKind("carousel-app", veParts("2026-12-15")), "carousel-app");
  assert.throws(() => resolveCarouselKind("otro", veParts("2026-12-15")), /inválido/);
});

test("carousel-app: portada + 4 funciones + cierre, con imágenes y CTA", () => {
  const c = buildCarouselContent("carousel-app", veParts("2026-12-15"));
  assert.equal(c.subtype, "carousel-app");
  assert.equal(c.slides.length, 6);
  assert.equal(c.slides[0].layout, "cover");
  assert.equal(c.slides.at(-1).layout, "cta");
  assert.ok(c.slides.slice(1, -1).every((s) => s.layout === "content" && s.body.length >= 2));
  assert.match(c.caption, /lumenve\.vercel\.app/);
  assert.match(c.caption, /#LUMENVE/);
});

test("carousel-tutorial rota por semana y trae pasos", () => {
  const a = buildCarouselContent("carousel-tutorial", veParts("2026-12-15"));
  const b = buildCarouselContent("carousel-tutorial", veParts("2026-09-08"));
  assert.equal(a.subtype, "carousel-tutorial");
  assert.ok(TUTORIALS.some((t) => t.id === a.tutorialId));
  assert.notEqual(a.tutorialId, b.tutorialId);
  assert.equal(a.slides.length, 3);
  assert.ok(a.slides[1].body.length >= 3);
  assert.ok(a.slides[1].image);
});

test("carousel-news exige texto explícito y lo convierte en láminas", () => {
  const p = veParts("2026-12-15");
  assert.throws(() => buildCarouselContent("carousel-news", p), /texto explícito/);
  assert.throws(() => buildCarouselContent("carousel-news", p, { newsText: "   " }), /texto explícito/);
  const c = buildCarouselContent("carousel-news", p, {
    newsText: "Nueva meditación de Aguinaldo\nRosario mejorado | Descargas sin conexión",
  });
  assert.equal(c.subtype, "carousel-news");
  assert.equal(c.slides.length, 5); // portada + 3 novedades + cierre
  assert.match(c.caption, /lumenve\.vercel\.app/);
});

test("parseNewsItems separa por línea, | y ; y recorta a 5", () => {
  assert.deepEqual(parseNewsItems("a\nb|c;d"), ["a", "b", "c", "d"]);
  assert.equal(parseNewsItems("1|2|3|4|5|6|7").length, 5);
  assert.equal(parseNewsItems("").length, 0);
});

test("publishCarousel (fetch simulado): hijos → padre CAROUSEL → publicar", async () => {
  const calls = [];
  let seq = 0;
  const fakeFetch = async (url, init) => {
    const u = new URL(String(url));
    const method = init?.method || "GET";
    calls.push({ path: u.pathname, method, params: Object.fromEntries(u.searchParams) });
    const json = (obj) => ({ ok: true, status: 200, text: async () => JSON.stringify(obj) });
    if (u.pathname.endsWith("/media_publish")) return json({ id: "media-1" });
    if (method === "GET") return json({ id: "x", status_code: "FINISHED" });
    seq += 1;
    return json({ id: `c${seq}` });
  };
  const meta = new InstagramMeta({ userId: "123", token: "tok", fetchImpl: fakeFetch });
  const res = await meta.publishCarousel(["https://x/1.jpg", "https://x/2.jpg"], { caption: "Hola" });
  assert.equal(res.mediaId, "media-1");
  assert.deepEqual(res.childIds, ["c1", "c2"]);
  assert.equal(res.containerId, "c3");
  const parent = calls.find((c) => c.params.media_type === "CAROUSEL");
  assert.equal(parent.params.children, "c1,c2");
  assert.equal(parent.params.caption, "Hola");
  const kids = calls.filter((c) => c.params.is_carousel_item === "true");
  assert.equal(kids.length, 2);
  await assert.rejects(() => meta.publishCarousel(["solo-una.jpg"]), /entre 2 y 20/);
});

test("verify (fetch simulado): no pide account_type (error #100 en Facebook Login)", async () => {
  const calls = [];
  const fakeFetch = async (url) => {
    const u = new URL(String(url));
    calls.push({ path: u.pathname, params: Object.fromEntries(u.searchParams) });
    const json = (obj) => ({ ok: true, status: 200, text: async () => JSON.stringify(obj) });
    if (u.pathname.endsWith("/me")) return json({ id: "fb-1", name: "LUMEN" });
    return json({ id: "123", username: "lumenve_", name: "LUMEN", media_count: 42 });
  };
  const meta = new InstagramMeta({ userId: "123", token: "tok", fetchImpl: fakeFetch });
  const { ig, me } = await meta.verify();
  assert.equal(ig.username, "lumenve_");
  assert.equal(me.name, "LUMEN");
  const igCall = calls.find((c) => c.path.endsWith("/123"));
  assert.ok(igCall, "debe consultar el nodo de la cuenta de Instagram");
  assert.doesNotMatch(igCall.params.fields, /account_type/);
  assert.match(igCall.params.fields, /username/);
});

test("rutas de carrusel en ig-media y clave del padre", () => {
  const p = veParts("2026-12-15");
  assert.equal(carouselRelPath(p, "carousel-app", 0), "ig/2026/12/15/carousel-app-1.jpg");
  assert.equal(carouselRelPath(p, "carousel-tutorial", 2), "ig/2026/12/15/carousel-tutorial-3.jpg");
  assert.equal(carouselParentRelPath(p, "carousel-app"), "ig/2026/12/15/carousel-app-post.json");
});
