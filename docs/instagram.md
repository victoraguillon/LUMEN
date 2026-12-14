# Instagram de LUMEN — automatización (Fase 1)

Publicación automática de **historias diarias** por la vía oficial:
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
| `scripts/instagram/meta.mjs` | Cliente Graph API (verificar, contenedor, publicar; listo para reels) |
| `.github/workflows/instagram-daily.yml` | Cron diario + disparo manual controlado |
| `.github/workflows/instagram-token-refresh.yml` | Chequeo semanal del token |

## Fases siguientes (aún no implementadas)

- **Fase 2 — Reels:** motor de video (voz en español + ffmpeg: tarjeta de fondo,
  subtítulos, zoom suave) y cierre fijo con logo + promoción de la app.
  Contenido: Formación diaria, santo muy venerado en su fiesta, Evangelio del
  domingo, reel formativo de solemnidades. Antes de automatizar: muestras
  aprobadas por el dueño y una semana en modo preview.
- **Fase 3 — Carruseles de la app:** tutoriales de uso/descarga; las novedades
  solo con autorización expresa (disparo manual).

Requiere además definir: piscina curada de guiones de Formación, lista de
«santos muy venerados», voz elegida tras escuchar una muestra, y el formato
exacto del Evangelio dominical (el pasaje completo + la meditación no caben en
un reel de ≤3 min: se proclama el Evangelio y se resume la meditación,
remitiendo a la app).
