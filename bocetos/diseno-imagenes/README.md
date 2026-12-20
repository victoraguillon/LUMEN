# Bocetos de diseño · Imágenes compartibles de LUMEN

Carpeta de revisión **previa a la implementación**. No forma parte de la app
(no está en el precache del Service Worker y ningún código la referencia).

## Cómo revisar

- `index.html` — galería navegable: 2 variantes por apartado × 3 formatos.
  Abrir con cualquier navegador (también sirve un servidor local).
- `png/` — cada boceto renderizado a tamaño final de salida:
  `historia` 1080×1920 (9:16), `post` 1080×1350 (4:5), `cuadrado` 1080×1080 (1:1).
  Ejemplo de nombre: `aguinaldo-a-historia.png` = Aguinaldos, variante A, Historia.
- `contactos/` — una hoja por apartado (A arriba, B abajo) para comparar rápido.

Contenido de muestra real: frase de San Pío de Pietrelcina, San José del
santoral, Día 1 de Aguinaldos (Isaías 60,1), módulo Catecismo y el pasaje
«Confía en el Señor…» (Proverbios 3,5-6) del Alimento del Día.

## Sistema común (se mantiene)

Cabecera `✝ LUMEN` + fecha en pastilla, *kicker* del apartado, pie con regla
degradada y `lumenve.vercel.app`. Lo que cambia por apartado es el **molde**:
ubicación y forma de la imagen (medallón, arco, franja, columna, sangre
completa), fondos y jerarquía. Paleta y tipografías de la app
(Cinzel/Crimson/Poppins en producción; Georgia/Segoe en estos bocetos web).

## Variantes por apartado

### 1. Friendly Reminder — la frase con su autor
- **A · Medallón con retrato (recomendada).** Retrato circular con anillo
  dorado sobre fondo crema; la cita domina centrada y el autor cierra.
  Cercana y editorial; escala bien a los 3 formatos.
- **B · Retrato editorial superior.** El retrato ocupa la franja alta a todo
  ancho (`object-fit: cover`) y la cita va debajo. Más «revista», pero el
  recorte panorámico de un retrato vertical se ve forzado en Historia.

### 2. Santo del día (mismo molde para santos de Formación)
- **A · Arco del santo (recomendada).** Retrato en marco de arco con borde
  dorado — lenguaje de calendarios litúrgicos actuales —, nombre grande,
  biografía y fiesta al pie.
- **B · Héroe superior.** Imagen a todo ancho arriba; nombre y biografía
  debajo. Funciona, pero compite con Formación y pierde identidad propia.
- *Fallback:* el santoral tiene 365 entradas sin imagen; para quien no tenga
  retrato curado, el arco/medallón lleva las **iniciales** como motivo
  diseñado (no un hueco vacío).

### 3. Novena de Aguinaldos — estilo navideño con pesebre
- **A · Pesebre en franja (recomendada).** Ilustración del pesebre con marco
  dorado coronando la tarjeta; kicker «Novena de Aguinaldos · Día N de 9»,
  título del día, versículo y extracto de la meditación. Verde pino/rojo/dorado.
- **B · Amanecer (pesebre al pie).** El texto abre arriba y el pesebre cierra
  abajo como escena de madrugada (Misas de Aguinaldo). Poética, pero en
  Cuadrado la franja inferior queda muy recortada.

### 4. Formación — imagen propia de cada módulo
- **A · Imagen del módulo en franja (recomendada).** Reusa la imagen que ya
  luce la tarjeta del módulo (`assets/catecismo.jpg`, etc.); el módulo da el
  kicker y el contenido va en limpio debajo.
- **B · Columna lateral.** Imagen a un costado de alto completo; editorial y
  distinta, útil si se quiere variedad, pero roba ancho al texto.

### 5. Alimento del Día — Biblia estática
- **A · Biblia en franja + papel (recomendada).** La Biblia ilustrada encabeza;
  versículo en serif, cita y reflexión en limpio. Mismo orden de lectura actual.
- **B · Biblia a sangre completa.** Fondo completo con velo oscuro y versículo
  blanco encima (portada). Impactante, pero en Historia el encuadre deja mucho
  aire arriba y la reflexión necesitaría siempre segunda página.

## Assets creados para los bocetos (propuestos para producción)

La generación de imágenes con IA no tenía créditos en la cuenta, así que se
crearon ilustraciones **SVG propias y livianas** (mismo origen, funcionan
offline y no rompen la captura):

- `assets/pesebre-aguinaldo.svg` — pesebre con Sagrada Familia, estrella, cerros y pinos.
- `assets/biblia-alimento.svg` — Biblia abierta con luz cálida y rosario.

Retratos de personas: se reutilizan las imágenes ya bundladas en `assets/`
(San Pío, San José, San Charbel, Sagrado Corazón…) mediante un mapa
autor/santo → imagen, con medallón/arco de iniciales como fallback.

## Referencias de diseño aplicadas

- Gráficas de fiestas patronales de diócesis/parroquias: retrato en arco con
  filete dorado, nombre en serif grande, fecha en pastilla.
- Tarjetas editoriales de citas con retrato: medallón circular con anillo,
  comilla grande y cita centrada en serif itálica.
- Gráficas navideñas de novenas: pesebre ilustrado en franja superior con
  marco, paleta verde pino + rojo + dorado, tipografía elegante.
- Plantillas editoriales modernas: imagen en franja con bordes redondeados y
  sombra suave; columna lateral para lectura larga; portada a sangre completa
  con velo degradado para el versículo.

Todo filtrado por la identidad LUMEN (marca con cruz, pie con dominio y
paleta por apartado `sc-th-*` que ya usa la app).

## Notas para la implementación (cuando se apruebe)

1. `buildCard` en `js/share.js` pasa de una plantilla a **moldes por tema**
   (`medallion`, `arch`, `band`, `split`, `bleed`), conservando formatos,
   paginación automática y fuentes ya cargadas.
2. Cada generador pasa su imagen: retrato o iniciales (persona), pesebre
   (Aguinaldo), Biblia (Alimento) e imagen del módulo (Formación).
3. Los textos largos se resuelven con el escalado/paginación existente
   (`_applyFit`): los bocetos muestran el contenido de muestra completo en
   una página; en producción, una biografía o meditación extensa ocuparía
   páginas adicionales sin recortarse.
4. Evangelio y Blog quedan fuera de esta pasada salvo decisión contraria
   (el Blog ya usa imagen; el Evangelio comparte lecturas en formato sobrio).
