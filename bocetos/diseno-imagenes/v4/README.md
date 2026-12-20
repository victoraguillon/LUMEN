# Bocetos v4 — Santo del Día: ajustes pedidos (para aprobar)

Archivos en `png/`: `santo-v4-historia-corto.png`, `santo-v4-historia-largo.png`,
`santo-v4-post-mas-larga.png` y la lámina `contacto-v4.png`.
Son bocetos de diseño; el código aún no cambió.

## Ajustes aplicados sobre v3

1. **Historia — solo la primera frase junto al nombre:**
   Debajo del nombre va únicamente hasta el primer punto válido de la
   biografía (sus datos básicos: quién es, época y origen). El resto de la
   biografía va abajo, en la parte ancha, bajo el retrato.
   - Santa Lucía: «Virgen y mártir (f. c. 304), nacida en Siracusa, Sicilia,
     de familia noble.»
   - San Roberto Bellarmino: «Cardenal jesuita y Doctor de la Iglesia
     (1542-1621), nacido en Montepulciano, Toscana.»
   - La comparación salta abreviaturas (`f. c.`, `S.`): punto válido solo si
     la palabra anterior tiene más de 2 letras y sigue mayúscula.

2. **Historia — nombre adaptativo (se mantiene de v3):**
   El nombre ocupa la columna junto al retrato con tamaño según su largo
   (92px en nombres cortos, 46px en largos), sin invadir el retrato.

3. **Post — siempre en una sola página, probado con la biografía más larga:**
   La biografía más larga del santoral es la de **San Patricio (03-17,
   1052 caracteres)**. En el boceto cabe completa en una sola imagen:
   el texto empieza justo debajo del título (junto al retrato, sin espacio
   blanco) y continúa a todo ancho; el auto-ajuste de fuente baja de 30px
   a 28px solo si hace falta, **sin recortar contenido** y sin pisar el pie.
   - Siguen en largo: San Óscar Romero (1045) y San Juan Nepomuceno (1007),
     holgadamente por debajo del caso probado.

## Pendiente de tu aprobación

Si estos bocetos te gustan, dime «Procede» y lo implemento en el generador
real (`js/share.js` / `css/styles.css`) para historia, post y cuadrado del
Santo del Día (y por extensión de Solemnidad/Fiesta del Día), con bump de
versión y verificación en producción.
