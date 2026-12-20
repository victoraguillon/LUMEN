# Bocetos v2 · Imágenes compartibles de LUMEN

Segunda pasada de diseño tras el feedback de la v1. Carpeta de revisión
**previa a la implementación**: no forma parte de la app (fuera del precache
del Service Worker, sin referencias desde el código).

## Cómo revisar

- `index.html` — galería navegable de esta pasada.
- `png/` — 20 bocetos a tamaño final de salida (historia 1080×1920,
  post 1080×1350, cuadrado 1080×1080).
- `contactos/` — una hoja por variante para comparar rápido:
  `santo.png`, `formacion-f1.png`, `formacion-f2.png`,
  `alimento-a1.png`, `alimento-a2.png`.

Friendly Reminder A y Novena de Aguinaldos A quedaron **aprobadas y
bloqueadas** en la v1 (`../png/friendly-a-*.png`, `../png/aguinaldo-a-*.png`);
no se regeneraron.

## Decisiones finales (feedback del usuario)

- **Santo del Día:** A adaptativa **tal cual** (aprobada sin cambios).
- **Formación:** elegida **F1 · Velo papel** (descartada F2 degradado editorial).
- **Alimento de Hoy:** elegida **A2 · Sangre oscura** (descartada A1 panel papel).

## Decisiones aplicadas en esta pasada

### 1. Santo del Día · A adaptativa (aprobada)

La biografía manda y el arco se adapta. Caso de prueba: **San Patricio**
(17 de marzo), la biografía más larga del santoral (**1.052 caracteres**):

- **Historia y Post:** biografía completa en la página 1; el arco se reduce
  y va lateral junto al nombre y la fiesta.
- **Cuadrado:** página 1 (arco mini + inicio de la vida) y **página 2** con
  el resto, marcada «Continúa en la siguiente imagen →». Nada se recorta.
- San Patricio no tiene retrato bundlado: se muestra el **fallback diseñado**
  (arco con iniciales «SP»), que es el que usarán los santos sin imagen curada.

### 2. Formación · Sangre completa en dos vías — elegida F1 velo papel

Se bocetaron dos vías a sangre completa con el contenido compartible **más
largo** de la app: «Halloween: por qué no es una fiesta católica»
(Fe y Mundo Actual · Creer en el mundo de hoy, **2.197 caracteres**).
**Decisión final: F1 velo papel**; el molde de Formación usa F1 en página 1
y las continuaciones van en papel limpio:

- **F1 · Velo papel:** la imagen del módulo (`assets/feymundoactual.jpg`, la
  misma de su tarjeta) a sangre completa bajo un velo papel casi opaco; el
  texto va oscuro y legible, misma estructura actual.
- **F2 · Degradado editorial:** la imagen vive arriba y se funde en
  degradado hacia el azul del módulo; título y texto en blanco.
- En ambas, la página 1 lleva imagen y la **continuación va en papel limpio**
  (mock Historia p.2 incluido). El módulo va como kicker y la unidad como
  línea itálica bajo el título compartido.

### 3. Alimento de Hoy · Sangre completa en dos vías — elegida A2 sangre oscura (estructura intacta)

La Biblia ilustrada (`assets/biblia-alimento.svg`) a sangre completa con la
**estructura actual completa**: pasaje entero (Proverbios 3,5-6) y reflexión
real entera (**704 caracteres**), en los 3 formatos:

- **A1 · Panel papel sobre la Biblia:** panel papel semitransparente sobre
  la imagen con kicker, pasaje, cita y «Reflexión» dentro; la imagen
  enmarca y el contenido queda legible. *(Descartada.)*
- **A2 · Sangre oscura tipo portada (elegida):** velo oscuro degradado sobre
  la Biblia; pasaje en serif blanca y reflexión en la zona inferior oscura.
- En Cuadrado, la reflexión continúa en la **página 2** (mock incluido en
  ambas vías); en Historia y Post va completa en una sola imagen.

## Sistema común (se mantiene)

Cabecera `✝ LUMEN` + fecha en pastilla, kicker del apartado, pie con regla
degradada y `lumenve.vercel.app`. Lo que cambia por apartado es el molde.
Paleta y tipografías de la app (Cinzel/Crimson/Poppins en producción;
Georgia/Segoe en estos bocetos web).

## Notas para la implementación (cuando se diga «Implémentalo»)

1. `buildCard` en `js/share.js` pasa de una plantilla a **moldes por tema**
   (`medallion`, `arch` adaptativo, `veil-paper`, `veil-editorial`,
   `panel-paper`, `veil-dark`, `band`), conservando formatos, paginación
   automática y fuentes ya cargadas.
2. **Garantía de texto completo:** cada generador pasa su contenido entero y
   el sistema lo reparte en páginas (con chip «Continúa…») sin recortar
   nunca; el tamaño se autoescala por formato (`_applyFit`) como hoy.
   Formación con el molde **F1 velo papel** solo en página 1 (imagen del
   módulo bajo velo); continuaciones en papel limpio. Alimento con el molde
   **A2 sangre oscura**.
3. Retratos por persona: mapa curado autor/santo → imagen bundlada, con
   medallón/arco de **iniciales** como fallback diseñado (hay 365 santos y
   las frases solo traen autor).
4. Assets propios ya creados: `assets/pesebre-aguinaldo.svg` (Aguinaldos A,
   v1) y `assets/biblia-alimento.svg` (Alimento, esta v2). Formación reusa
   la imagen de cada módulo (`imgMap` en `js/views/formacion.js`).
5. Al implementar: bumpear `APP_VERSION`/`sw.js` en sintonía, entrada de
   novedades de cara al usuario, y verificar ejemplos reales en los
   3 formatos, móvil 320 px y offline antes de desplegar.
