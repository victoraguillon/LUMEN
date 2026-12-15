# Instagram de LUMEN — automatización (Fases 1, 2 y 3)

Publicación automática de **historias diarias**, **reels** y **carruseles** por la vía oficial:
Instagram Graph API de Meta, **sin contraseñas**. El token y el ID viven solo
como secretos de GitHub; nunca en el código, nunca por chat.

## Qué publica (todos los días, 06:00 América/Caracas = 10:00 UTC)

1. **Novena de Aguinaldos** — solo del 15 al 24 de diciembre (Día 1 el 15 y el 16,
   como en la app); imagen con pesebre generada por `LumenShare`.
2. **Alimento del Día** — tarjeta A2 (pasaje + reflexión completa).
3. **Santo del Día** — o **Solemnidad/Fiesta del Día** si el resolver manda otra
   celebración (mismo criterio que la app desde v91).

Las imágenes son las tarjetas reales de la app en formato historia
(1080×1920), generadas en un Chromium headless con `LumenShare._toCanvases`.

## Secretos necesarios (GitHub → Settings → Secrets and variables → Actions)

| Nombre canónico | Qué es |
|---|---|
| `IG_USER_ID` | ID numérico de la cuenta de Instagram de LUMEN (de la Página vinculada) |
| `INSTAGRAM_ACCESS_TOKEN` | Token de larga duración (~60 días), con `instagram_basic` + `instagram_content_publish` |

El workflow también acepta alias (`INSTAGRAM_USER_ID`, `IG_ACCESS_TOKEN`,
`META_ACCESS_TOKEN`, `LUMEN_IG_TOKEN`…) por si los creaste con otro nombre.

**No guardes** la contraseña de Instagram en ningún secreto: la API oficial no la necesita.

### Almacenamiento público de las imágenes

Meta descarga cada imagen desde una URL pública. Por defecto se usa la **rama
pública `ig-media` del propio repositorio** (sin secretos extra):

```
https://raw.githubusercontent.com/victoraguillon/LUMEN/ig-media/ig/AAAA/MM/DD/<tipo>.jpg
```

En la misma rama, `ig-log/AAAA-MM-DD.json` lleva el registro de lo publicado;
si un workflow se repite el mismo día, no duplica (anti-duplicados).

Opcional: si en Actions defines `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`
(y `SUPABASE_STORAGE_BUCKET`, defecto `ig-publish`), se sube ahí en su lugar.

## Primer arranque recomendado

1. **Actions → LUMEN Instagram Stories → Run workflow**
   con `dry_run = true` (defecto): solo genera. Revisa el *summary* del job y
   el artefacto `instagram-media` (las 3 imágenes del día).
2. Repite con `dry_run = false, preview = true`: sube las imágenes a la rama
   `ig-media` y crea el contenedor en Meta, **sin publicar** (comprueba que la
   API acepta las URLs y los permisos).
3. Repite con `dry_run = false, preview = false`: primera publicación real.
4. A partir de ahí, el cron diario publica solo a las 06:00 VE.

Verificación suelta en cualquier momento: **Actions → LUMEN Instagram Token
Check → Run workflow** (domingos 07:00 VE corre solo y avisa si el token muere).

## Renovación del token (~60 días)

El token de larga duración caduca. Cada ~45 días:
extiéndelo/regénéralo en el Explorador de la Graph API y actualiza el secreto
`INSTAGRAM_ACCESS_TOKEN` en GitHub. El workflow semanal fallará cuando ya no
sirva — esa es tu alarma. Guardarlo automáticamente desde Actions exigiría un
PAT adicional con permiso de secretos; no se hizo a propósito en esta fase.

## Uso local (desarrollador)

```bash
npm run ig:dry                     # genera hoy (Caracas) sin publicar
npm run ig:dry -- --date=2026-12-15
npm run ig:verify                  # valida IG_USER_ID/token del entorno o .env
npm run ig:publish                 # requiere secretos en el entorno/.env
```

Salida local: `dist/instagram/AAAA-MM-DD/` (imágenes + `manifest.json` +
`publish-results.json`). Nada de eso se commitea.

## Archivos

| Archivo | Rol |
|---|---|
| `scripts/instagram-publish.mjs` | CLI orquestrador (`--dry-run`, `--preview`, `--verify`, `--date`, `--type`) |
| `scripts/instagram/content.mjs` | Fecha Caracas, plan diario y rutas del ledger |
| `scripts/instagram/generate.mjs` | Generación headless con el generador real de la app |
| `scripts/instagram/storage.mjs` | Subida pública (rama `ig-media` o Supabase) + ledger |
| `scripts/instagram/meta.mjs` | Cliente Graph API (verificar, contenedor, historias, reels y carruseles) |
| `scripts/instagram/reels.mjs` | Guiones y ensamblado de reels (Formación/solemnidad/santo/domingo) |
| `scripts/instagram/video.mjs` | Voz es-VE (edge-tts), subtítulos ASS y render ffmpeg 1080×1920 |
| `scripts/instagram/carousel.mjs` | Contenido y láminas 1080×1350 de carruseles (app/tutorial/novedades) |
| `.github/workflows/instagram-carousels.yml` | Cron semanal de carruseles + disparo manual controlado |
| `.github/workflows/instagram-reels.yml` | Crons de reels + disparo manual controlado |
| `.github/workflows/instagram-daily.yml` | Cron diario + disparo manual controlado |
| `.github/workflows/instagram-token-refresh.yml` | Chequeo semanal del token |

## Fase 2 — Reels (implementada; publicación automática tras aprobación)

Formato fijo: vertical 1080×1920, tarjeta real de la app de fondo con zoom
suave, subtítulos quemados en banda inferior, voz neuronal en español
(`es-VE-PaolaNeural`, ritmo −8%; ajustable con `IG_TTS_VOICE` / `IG_TTS_RATE`)
y cierre de 3 s con logo de LUMEN + «Descarga gratis en lumenve.vercel.app».
Sin música comercial (la API oficial no incluye biblioteca de Instagram).

| Reel | Cuándo | Contenido |
|---|---|---|
| `reel-formacion` | 12:30 VE diario (no domingos) | Tema de Formación rotativo por día del año (módulos `tipo: curso`): ~140 palabras del tema + idea clave |
| `reel-evening` | 19:00 VE diario, solo si aplica | Solemnidad/Fiesta del Día si la hay; si no, santo de la lista de muy venerados; si no hay ninguno, no publica nada ese día |
| `reel-solemnidad` | Manual o vía `reel-evening` | Biografía de la celebración protagonista |
| `reel-santo` | Manual | Biografía del santo fijo del día |
| `reel-domingo` | 07:00 VE domingos | Evangelio proclamado + idea central de la Meditación (~350 palabras máx., ≈2,8 min); el texto completo queda en la app enlazada en la bio |

Lista inicial de santos muy venerados (`VENERADOS_MMDD` en
`scripts/instagram/content.mjs`): Divina Pastora (14 ene), San José (19 mar),
San Benito (11 jul), Virgen del Valle (8 sep), Coromoto (11 sep), San Francisco
de Asís (4 oct), Chiquinquirá (18 nov), Guadalupe (12 dic) y Santa Lucía
(13 dic). Las solemnidades mandan sobre esta lista. Edítala ahí.

El MP4 se sube a la misma rama pública `ig-media`
(`ig/AAAA/MM/DD/<subtipo>-reel.mp4`) y el ledger anti-duplicados es el mismo de
las historias. La publicación sigue el flujo oficial de Meta: crear contenedor
`REELS` con `video_url` pública, esperar `status_code = FINISHED` y publicar
con `media_publish`.

**Modo preview de la primera semana:** las corridas programadas no publican;
crean el contenedor y dejan el MP4 en el artefacto `instagram-reels` para
revisarlo. Al aprobar las muestras, define la variable de repositorio
`IG_REEL_SCHEDULE_PREVIEW = false` (Settings → Secrets and variables →
Actions → Variables) y las corridas programadas publicarán solas. El disparo
manual con `dry_run=false, preview=false` publica desde ya.

Local (requiere `ffmpeg` y `python -m pip install edge-tts`):

```bash
npm run ig:reel                      # Formación de hoy, dry-run
npm run ig:reel-domingo -- --date=2026-12-20
node scripts/instagram-publish.mjs --dry-run --type=reel-evening --date=2026-12-25
```

Salida: `dist/instagram/AAAA-MM-DD-<tipo>/` (MP4, guion `.txt`, subtítulos
`.ass`, voz `.mp3`, fondo en `fondos/` y `manifest.json`).

## Fase 3 — Carruseles (implementada; publicación automática tras aprobación)

Formato fijo: láminas 1080×1350 (4:5) con la identidad de LUMEN (azul
profundo + oro sobre papel), generadas en Chromium con los activos reales
de la app; portada, contenido con «Desliza →» y cierre con logo + botón
`lumenve.vercel.app`. Cada lámina lleva el dominio y su numeración.

| Tipo | Cuándo | Contenido |
|---|---|---|
| `carousel-auto` | Martes 19:00 VE (23:00 UTC) | Alterna por semana: funciones de la app ↔ tutorial rotativo |
| `carousel-app` | Manual o vía `carousel-auto` | Evangelio, Santo/Alimento, Rosario/Novenas, Formación/Oraciones |
| `carousel-tutorial` | Manual o vía `carousel-auto` | Tutorial rotativo: Evangelio, Rosario, sin conexión, Aguinaldos, Formación |
| `carousel-news` | **Solo disparo manual** con texto explícito | Novedades una por lámina; sin texto, el comando falla a propósito |

Las novedades **nunca** salen en la corrida programada ni en
`carousel-auto`: exigen el input `news_text` del disparo manual (o
`--news="..."` / `IG_NEWS_TEXT` en local), con tu autorización expresa.

Flujo oficial de Meta: un contenedor hijo por lámina
(`is_carousel_item=true`), espera de procesamiento, contenedor padre
`media_type=CAROUSEL` con los IDs de los hijos separados por comas, y
publicación con `media_publish`. Las JPG van a la rama pública `ig-media`
(`ig/AAAA/MM/DD/carousel-<tipo>-N.jpg`) y el padre se anota en el ledger
(`…-post.json`) como anti-duplicados.

**Modo preview inicial:** igual que los reels, la corrida programada crea
los contenedores **sin publicar** hasta definir la variable de repositorio
`IG_CAROUSEL_SCHEDULE_PREVIEW = false`. El disparo manual con
`dry_run=false, preview=false` publica desde ya.

Local:

```bash
npm run ig:carousel                                   # auto de hoy, dry-run
npm run ig:carousel-app                               # funciones, dry-run
node scripts/instagram-publish.mjs --dry-run --type=carousel-news --news="Texto de la novedad"
```

Salida: `dist/instagram/AAAA-MM-DD-<tipo>/` (láminas JPG, `manifest.json`,
`slides.json` y `publish-results.json` cuando hay secretos).
