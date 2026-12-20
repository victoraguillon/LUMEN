# Bocetos v5 — Santo del Día: texto continuo en todo el espacio (para aprobar)

Archivos en `png/`: `santo-v5-historia-corto.png`, `santo-v5-historia-largo.png`,
`santo-v5-post-mas-larga.png`, `santo-v5-post-corta.png` y la lámina
`contacto-v5.png`. Son bocetos de diseño; el código aún no cambió.
Esta versión **reemplaza la regla de la primera frase de v4**.

## Regla central (lo marcado en rojo)

El texto ocupa **todo el espacio en rojo, en forma continua**:

1. Empieza justo debajo del nombre/título.
2. Fluye junto al retrato en la columna estrecha, **línea tras línea, sin
   saltos ni huecos**.
3. Al pasar la base del retrato sigue **inmediatamente** a todo ancho abajo,
   sin bajar el párrafo ni dejar un blanco lateral.
4. **Sin espacios en blanco en ningún lado**, salvo en la parte de abajo
   cuando el texto ya terminó (biografías cortas).

## Aplicación por formato

- **Historia (720×1280):** nombre adaptativo por palabra junto al retrato
  (92px en nombres cortos, 46px en largos, reduciendo hasta que la palabra
  más larga cabe en la columna) y la biografía completa continua debajo.
  Probado con Santa Lucía (corto) y San Roberto Bellarmino (largo).
- **Post (1080×1080):** título adaptativo en una línea sin invadir el
  retrato compacto, texto continuo desde debajo del título y **siempre en
  una sola página**. Probado con:
  - San Patricio, la biografía más larga del santoral (1052 caracteres):
    cabe completa a 30px, terminando justo antes del pie.
  - Santa Lucía, biografía corta: el blanco queda solo abajo, porque el
    texto ya terminó.

## Garantías del auto-ajuste (al implementar)

- Se prueba el cuerpo de letra de mayor a menor (historia 26→19px,
  post 30→16px) y se elige el mayor que deja la biografía completa en una
  sola página, **sin recortar contenido**.
- Ninguna línea pisa el pie de la tarjeta; el fin del texto queda siempre
  por encima de la línea dorada del pie.
- En historia, si la biografía más larga obligara a bajar la fuente, el
  ajuste lo hace automáticamente en vez de desbordar o partir la imagen.

## Pendiente de tu aprobación

Si te gustan así, dime «Procede» y lo implemento en el generador real
(`js/share.js` / `css/styles.css`) para historia, post y cuadrado del
Santo del Día (y por extensión de Solemnidad/Fiesta del Día), con bump de
versión, pruebas con las biografías más largas y verificación en producción.
