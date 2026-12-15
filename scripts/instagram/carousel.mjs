// scripts/instagram/carousel.mjs
// Contenido y láminas de los carruseles (Fase 3): posts 1080×1350 (4:5) con la
// identidad de LUMEN (azul profundo + oro sobre papel), generados en Chromium
// reutilizando el servidor local de la app. Tipos:
//   carousel-app      funciones de la app (presentación general)
//   carousel-tutorial tutoriales rotativos de uso (uno por semana)
//   carousel-news     novedades: SOLO con texto explícito y disparo manual
//   carousel-auto     semanal (martes): alterna app ↔ tutorial por semana

import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";
import { startServer } from "./generate.mjs";

export const CAROUSEL_KINDS = ["carousel-app", "carousel-tutorial", "carousel-news", "carousel-auto"];
export const SLIDE_W = 1080;
export const SLIDE_H = 1350;
export const SITE_URL = "lumenve.vercel.app";
const LOGO = "assets/icons/logo-512.png";

const esc = (t) =>
  String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------------------------------------------------------------------------
// Contenido (función pura: testeable sin navegador ni secretos)
// ---------------------------------------------------------------------------

const APP_SLIDES = [
  {
    layout: "content",
    kicker: "Evangelio del día",
    title: "La Palabra de cada mañana",
    image: "assets/biblia-alimento.png",
    body: [
      "Lecturas, Salmo y Evangelio del día, con la fecha de Caracas siempre al día.",
      "Meditación con la reflexión de los Padres para aplicar la Palabra.",
      "Comparte cada lectura en imagen, completa y lista para enviar.",
    ],
  },
  {
    layout: "content",
    kicker: "Santo del día y Alimento",
    title: "Un compañero y un alimento diario",
    image: "assets/santos.jpg",
    body: [
      "El Santo del Día con su retrato y su historia; en solemnidades, la celebración protagonista.",
      "El Alimento de Hoy: su pasaje y su reflexión completa, cada día.",
      "Imágenes propias para compartir por WhatsApp e Instagram.",
    ],
  },
  {
    layout: "content",
    kicker: "Rosario y Novenas",
    title: "Reza paso a paso",
    image: "assets/gozosos.jpg",
    body: [
      "Rosario convencional y eucarístico, y las coronillas de la Divina Misericordia, San Miguel, el Espíritu Santo y San José.",
      "Novenas para preparar las fiestas, incluida la de Aguinaldos del 15 al 24 de diciembre, día a día.",
    ],
  },
  {
    layout: "content",
    kicker: "Formación y Oraciones",
    title: "Crece en la fe, cada día",
    image: "assets/catecismo.jpg",
    body: [
      "Cursos paso a paso de catecismo, liturgia, moral, apologética y vida cristiana.",
      "Oraciones para cada momento, listas para rezar sin conexión.",
    ],
  },
];

export const TUTORIALS = [
  {
    id: "evangelio",
    topic: "Cómo leer el Evangelio del día",
    image: "assets/biblia-alimento.png",
    steps: [
      "Abre «Evangelio del día» en LUMEN: verás las lecturas de hoy (hora de Caracas).",
      "Elige otra fecha en el selector si quieres preparar la Misa del domingo o repasar un día pasado.",
      "Lee la Meditación del día para llevar la Palabra a tu semana.",
      "Con «Compartir», envía cada lectura o la meditación como imagen completa: ninguna se corta.",
    ],
  },
  {
    id: "rosario",
    topic: "Cómo rezar el Rosario en LUMEN",
    image: "assets/gozosos.jpg",
    steps: [
      "Entra en «Rosario» y elige el convencional o el eucarístico.",
      "Avanza misterio a misterio con las oraciones de cada cuenta, sin perderte.",
      "Para otros momentos, tienes las coronillas de la Divina Misericordia, San Miguel, el Espíritu Santo y San José.",
    ],
  },
  {
    id: "offline",
    topic: "Cómo rezar sin conexión",
    image: "assets/oracion.jpg",
    steps: [
      "Con conexión, abre la sección «Descargas» de LUMEN.",
      "Descarga el contenido que quieras rezar: Rosario, novenas, oraciones o formación.",
      "Sin señal ni datos, vuelve a abrirlo desde tu teléfono: LUMEN lo tiene guardado.",
      "El contenido devocional se abre sin cuenta, para que nada te detenga.",
    ],
  },
  {
    id: "aguinaldos",
    topic: "Cómo rezar la Novena de Aguinaldos",
    image: "assets/pesebre-aguinaldo.png",
    steps: [
      "Del 15 al 24 de diciembre vive las Misas de Aguinaldo junto a María y José, camino de Belén.",
      "Cada día sigue el orden: oración cotidiana, Virgen, San José, meditación, Gozos y Niño Jesús.",
      "Al terminar los Gozos, el día cuenta como rezado y se desbloquea el siguiente.",
      "Comparte la imagen del día con tu familia y programen juntos el rezo del amanecer.",
    ],
  },
  {
    id: "formacion",
    topic: "Cómo avanzar en Formación",
    image: "assets/introduccionalafe.jpg",
    steps: [
      "Abre «Formación» y elige un camino: catecismo, liturgia y sacramentos, moral, apologética o vida cristiana.",
      "Avanza tema a tema, a tu ritmo: cada unidad se lee completa, sin cortes.",
      "Guarda tus favoritos y compártelos como imagen con quien quiera aprender contigo.",
    ],
  },
];

// Resuelve el tipo pedido a su forma concreta. `auto` alterna por semana del
// año (martes alternos): semana par → app, semana impar → tutorial rotativo.
export function resolveCarouselKind(kind, parts) {
  if (!CAROUSEL_KINDS.includes(kind)) {
    throw new Error(`Tipo de carrusel inválido «${kind}»; usa ${CAROUSEL_KINDS.join(", ")}`);
  }
  const week = Math.floor((parts.dayOfYear - 1) / 7);
  if (kind === "carousel-auto") return week % 2 === 0 ? "carousel-app" : "carousel-tutorial";
  return kind;
}

function tutorialFor(parts) {
  const week = Math.floor((parts.dayOfYear - 1) / 7);
  return TUTORIALS[week % TUTORIALS.length];
}

// Parte el texto explícito de novedades en ítems (líneas, «|» o «;»).
export function parseNewsItems(text) {
  return String(text || "")
    .split(/\r?\n|\||;/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 5)
    .map((s) => (s.length > 220 ? s.slice(0, 217).trimEnd() + "…" : s));
}

export function buildCarouselContent(kind, parts, { newsText = "" } = {}) {
  const resolvedKind = resolveCarouselKind(kind, parts);
  const ctaSlide = {
    layout: "cta",
    kicker: "LUMEN",
    title: "Lleva tu fe contigo",
    body: [`Descarga gratis en ${SITE_URL}`, "Sin cuenta para rezar · También sin conexión"],
  };

  if (resolvedKind === "carousel-news") {
    const items = parseNewsItems(newsText);
    if (!items.length) {
      throw new Error(
        "El carrusel de novedades exige un texto explícito (disparo manual con autorización): " +
          "pásalo con --news=\"...\" o con la variable IG_NEWS_TEXT."
      );
    }
    const slides = [
      { layout: "cover", kicker: "Novedades de LUMEN", title: "Esto es lo nuevo", body: [] },
      ...items.map((text, i) => ({
        layout: "content",
        num: String(i + 1).padStart(2, "0"),
        kicker: `Novedad ${i + 1} de ${items.length}`,
        title: "Actualización",
        body: [text],
      })),
      ctaSlide,
    ];
    return {
      requestedKind: kind,
      resolvedKind,
      subtype: "carousel-news",
      title: "Novedades de LUMEN",
      kindLabel: "Novedades",
      slides,
      caption: buildCaption("Novedades de LUMEN", items),
    };
  }

  if (resolvedKind === "carousel-tutorial") {
    const tut = tutorialFor(parts);
    const slides = [
      { layout: "cover", kicker: "Tutorial LUMEN", title: tut.topic, body: ["Guárdalo y compártelo con quien lo necesite."] },
      {
        layout: "content",
        kicker: "Paso a paso",
        title: tut.topic,
        image: tut.image,
        body: tut.steps,
      },
      ctaSlide,
    ];
    return {
      requestedKind: kind,
      resolvedKind,
      subtype: "carousel-tutorial",
      title: tut.topic,
      kindLabel: "Tutorial LUMEN",
      tutorialId: tut.id,
      slides,
      caption: buildCaption(tut.topic, tut.steps.slice(0, 2)),
    };
  }

  // carousel-app
  const slides = [
    {
      layout: "cover",
      kicker: "Conoce LUMEN",
      title: "Tu app católica diaria",
      body: ["Evangelio, santos, rosario, novenas y formación: todo en un solo lugar."],
    },
    ...APP_SLIDES,
    ctaSlide,
  ];
  return {
    requestedKind: kind,
    resolvedKind,
    subtype: "carousel-app",
    title: "Conoce LUMEN",
    kindLabel: "Conoce LUMEN",
    slides,
    caption: buildCaption("Conoce LUMEN: tu app católica diaria", [
      "Evangelio del día con su meditación, el Santo y el Alimento de cada día.",
      "Rosario, novenas, oraciones y formación paso a paso, sin cuenta y sin conexión.",
    ]),
  };
}

export function buildCaption(title, lines = []) {
  const body = (Array.isArray(lines) ? lines : [lines]).filter(Boolean).slice(0, 3);
  return [
    title,
    "",
    ...body,
    "",
    `Descarga LUMEN gratis: ${SITE_URL} (enlace en la bio).`,
    "",
    "#LUMENVE #FeCatolica #Catolicos #EvangelioDelDia",
  ].join("\n").trim();
}

// ---------------------------------------------------------------------------
// Render: inyecta la lámina en la página de la app y la captura a 1080×1350
// ---------------------------------------------------------------------------

function slideHTML(slide, idx, total) {
  const bullets = (slide.body || [])
    .filter(Boolean)
    .map((b) => `<li>${esc(b)}</li>`)
    .join("");
  const dots = Array.from({ length: total }, (_, i) => `<span class="dot${i === idx ? " on" : ""}"></span>`).join("");
  const img = slide.image ? `<img class="ph" src="/${esc(slide.image)}" alt="">` : "";
  const foot = `<div class="foot"><span class="dom">${SITE_URL}</span><span class="dots">${dots}</span><span class="pg">${idx + 1}/${total}</span></div>`;
  const swipe = idx === total - 1 ? "" : `<div class="swipe">Desliza →</div>`;

  if (slide.layout === "cover") {
    return `<section class="slide cover">${img}<div class="cover-in">
      <img class="logo" src="/${LOGO}" alt="LUMEN">
      <div class="wordmark">LUMEN</div>
      <div class="kick gold">${esc(slide.kicker)}</div>
      <h1>${esc(slide.title)}</h1>
      ${bullets ? `<ul class="cover-list">${bullets}</ul>` : ""}
    </div>${swipe}${foot}</section>`;
  }
  if (slide.layout === "cta") {
    return `<section class="slide cta"><div class="cover-in">
      <img class="logo big" src="/${LOGO}" alt="LUMEN">
      <div class="kick gold">${esc(slide.kicker)}</div>
      <h1>${esc(slide.title)}</h1>
      <ul class="cta-list">${bullets}</ul>
      <div class="pill">${SITE_URL}</div>
    </div>${foot}</section>`;
  }
  const bignum = slide.num ? `<div class="bignum">${esc(slide.num)}</div>` : "";
  return `<section class="slide content${slide.num ? " news" : ""}">${bignum}
    <div class="topbar"><img class="logo sm" src="/${LOGO}" alt=""><span class="brand">LUMEN</span><span class="kick">${esc(slide.kicker)}</span></div>
    ${img}
    <h2>${esc(slide.title)}</h2>
    <ul class="list">${bullets}</ul>
    ${swipe}${foot}</section>`;
}

const SLIDE_CSS = `
  * { margin:0; padding:0; box-sizing:border-box; }
  html, body { background:#071A33; }
  body { font-family: Inter, 'Segoe UI', system-ui, sans-serif; }
  .slide { position:relative; width:${SLIDE_W}px; height:${SLIDE_H}px; overflow:hidden; display:flex; flex-direction:column; }
  .slide.cover, .slide.cta { background:linear-gradient(150deg,#0B2545 0%,#123A63 52%,#005F8A 100%); color:#F6F8FB; align-items:center; justify-content:center; text-align:center; }
  .slide.content { background:#F6F8FB; color:#0F172A; padding:64px 72px 120px; }
  .slide.content h2, .slide.content .list, .slide.content .ph { position:relative; z-index:1; }
  .bignum { position:absolute; right:36px; top:150px; z-index:0; font-family:Georgia,serif; font-weight:700; font-size:430px; line-height:1; color:rgba(201,168,76,.16); }
  .slide.content.news .list li { font-size:46px; line-height:1.6; }
  .cover .ph { position:absolute; inset:auto 0 0 0; width:100%; height:430px; object-fit:cover; opacity:.32; -webkit-mask-image:linear-gradient(to top,#000 55%,transparent); mask-image:linear-gradient(to top,#000 55%,transparent); }
  .cover-in { position:relative; z-index:2; display:flex; flex-direction:column; align-items:center; padding:0 90px 120px; }
  .logo { width:190px; height:190px; object-fit:contain; }
  .logo.big { width:270px; height:270px; }
  .logo.sm { width:56px; height:56px; }
  .wordmark { font-family:'Sora',Inter,sans-serif; font-weight:800; letter-spacing:.42em; font-size:34px; color:#C9A84C; margin:26px 0 44px; text-indent:.42em; }
  .kick { font-size:27px; font-weight:700; letter-spacing:.24em; text-transform:uppercase; }
  .kick.gold { color:#C9A84C; }
  .slide.cover h1, .slide.cta h1 { font-family:Georgia,'Times New Roman',serif; font-weight:600; font-size:86px; line-height:1.08; margin-top:30px; text-wrap:balance; }
  .cover-list, .cta-list { list-style:none; margin-top:44px; font-size:35px; line-height:1.5; color:#DCE8F4; max-width:820px; }
  .cover-list li, .cta-list li { margin-top:18px; }
  .cta-list li:last-child { font-size:29px; color:#8FBFE8; }
  .pill { margin-top:64px; background:#C9A84C; color:#071A33; font-weight:800; font-size:40px; padding:26px 58px; border-radius:999px; letter-spacing:.02em; }
  .topbar { display:flex; align-items:center; gap:18px; padding-bottom:28px; border-bottom:3px solid rgba(201,168,76,.45); }
  .topbar .brand { font-family:'Sora',Inter,sans-serif; font-weight:800; letter-spacing:.34em; font-size:26px; color:#0B2545; }
  .topbar .kick { margin-left:auto; color:#8A6118; font-size:23px; text-align:right; }
  .slide.content .ph { width:100%; height:340px; object-fit:cover; border-radius:28px; margin-top:40px; }
  .slide.content h2 { font-family:Georgia,'Times New Roman',serif; font-weight:600; font-size:62px; line-height:1.12; color:#0B2545; margin-top:44px; text-wrap:balance; }
  .list { list-style:none; margin-top:36px; }
  .list li { position:relative; font-size:34px; line-height:1.52; color:#34465C; padding-left:44px; margin-top:26px; }
  .list li::before { content:""; position:absolute; left:2px; top:20px; width:15px; height:15px; background:#C9A84C; transform:rotate(45deg); }
  .swipe { position:absolute; right:72px; bottom:118px; z-index:3; font-size:27px; font-weight:800; letter-spacing:.14em; text-transform:uppercase; color:#8A6118; }
  .cover .swipe, .cta .swipe { color:#C9A84C; }
  .foot { position:absolute; left:72px; right:72px; bottom:44px; z-index:3; display:flex; align-items:center; justify-content:space-between; border-top:2px solid rgba(201,168,76,.4); padding-top:24px; }
  .foot .dom { font-weight:800; font-size:25px; letter-spacing:.06em; color:#0B2545; }
  .cover .dom, .cta .dom { color:#F6F8FB; }
  .dots { display:flex; gap:10px; }
  .dot { width:12px; height:12px; border-radius:50%; background:rgba(93,110,130,.45); }
  .dot.on { background:#C9A84C; width:34px; border-radius:999px; }
  .foot .pg { font-size:25px; font-weight:700; color:#5D6E82; }
  .cover .pg, .cta .pg { color:#8FBFE8; }
`;

async function fileExists(p) {
  try { return (await stat(p)).size > 0; } catch { return false; }
}

// Genera los JPG de las láminas en outDir y devuelve [{absPath, relName, slide}].
export async function renderCarouselSlides({ repoRoot, content, outDir, parts, port, logger = console.log }) {
  await mkdir(outDir, { recursive: true });
  // Las imágenes propias deben existir: nunca publicar una lámina vacía.
  for (const s of content.slides) {
    if (s.image && !(await fileExists(path.join(repoRoot, ...s.image.split("/"))))) {
      throw new Error(`Imagen propia no encontrada para el carrusel: ${s.image}`);
    }
  }
  let server = null;
  let browser = null;
  try {
    const external = (process.env.LUMEN_BASE_URL || "").replace(/\/+$/, "");
    const base = external || (server = await startServer(repoRoot, port, logger)).base;
    browser = await chromium.launch({ args: ["--no-sandbox", "--disable-gpu"] });
    const context = await browser.newContext({
      timezoneId: "America/Caracas",
      locale: "es-VE",
      viewport: { width: SLIDE_W, height: SLIDE_H },
      serviceWorkers: "block",
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.on("pageerror", () => {});
    await page.goto(`${base}/inicio`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(600);

    const files = [];
    for (let i = 0; i < content.slides.length; i++) {
      const html = slideHTML(content.slides[i], i, content.slides.length);
      await page.evaluate(
        ({ html, css }) => {
          document.head.querySelectorAll("style[data-ig-slide]").forEach((n) => n.remove());
          const st = document.createElement("style");
          st.setAttribute("data-ig-slide", "");
          st.textContent = css;
          document.head.appendChild(st);
          document.body.innerHTML = html;
          document.body.style.margin = "0";
        },
        { html, css: SLIDE_CSS }
      );
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(350);
      const relName = `${parts.iso}-${content.subtype}-${i + 1}.jpg`;
      const absPath = path.join(outDir, relName);
      await page.locator(".slide").screenshot({ path: absPath, type: "jpeg", quality: 90 });
      const info = await stat(absPath);
      if (!info.size) throw new Error(`Lámina vacía generada: ${relName}`);
      files.push({ absPath, relName, bytes: info.size, width: SLIDE_W, height: SLIDE_H, page: i + 1 });
      logger(`✓ ${relName} (${SLIDE_W}×${SLIDE_H}, ${(info.size / 1024).toFixed(0)} KB) — lámina ${i + 1}/${content.slides.length}`);
    }
    return files;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server && server.child) server.child.kill();
  }
}

export async function buildCarousel({ repoRoot, parts, kind, newsText = "", outDir, port, logger = console.log }) {
  const content = buildCarouselContent(kind, parts, { newsText });
  logger(`📅 Fecha objetivo (Caracas): ${parts.iso} — ${parts.dateLong}`);
  logger(`🎠 Carrusel: ${content.requestedKind} → ${content.resolvedKind} — ${content.title} (${content.slides.length} láminas)`);
  const files = await renderCarouselSlides({ repoRoot, content, outDir, parts, port, logger });
  await writeFile(
    path.join(outDir, "slides.json"),
    JSON.stringify({ date: parts.iso, kind: content.requestedKind, resolvedKind: content.resolvedKind, subtype: content.subtype, title: content.title, caption: content.caption, slides: content.slides }, null, 2),
    "utf8"
  );
  return { content, files };
}
