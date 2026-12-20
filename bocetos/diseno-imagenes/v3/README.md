# Bocetos v3 — Santo del Día: aprovechar el espacio (para aprobar)

Archivos en `png/`: `santo-v3-historia-corto.png`, `santo-v3-historia-largo.png`,
`santo-v3-post-una-pagina.png`, `santo-v3-post-portada-con-texto.png` y la lámina
`contacto-v3.png`. Son bocetos de diseño; el código aún no cambió.

## Problema corregido
- **Historia:** quedaba un hueco blanco grande bajo el título, junto al retrato.
- **Post:** la portada salía sin texto (retrato + título solos) y la biografía
  completa iba en la segunda imagen.

## Reglas propuestas
1. **Nombre adaptativo:** el tamaño del nombre se ajusta según su largo para
   ocupar la columna junto al retrato (nombres cortos, grandes en varias
   líneas; nombres largos, más pequeños y en más líneas). Nunca debe invadir
   el retrato ni desbordar la columna.
2. **Texto fluindo junto al retrato (historia):** la biografía comienza en la
   columna libre bajo el nombre y continúa a todo ancho debajo del retrato,
   tipo revista. Se elimina el hueco blanco.
3. **Post en una sola imagen como prioridad:** héroe compacto (retrato más
   pequeño) y biografía completa en la misma imagen, ajustando el tamaño del
   texto solo si es necesario y sin recortar contenido.
4. **Portada nunca sin texto:** si una biografía no cabe en una sola imagen
   de post, la primera imagen incluye el retrato, el título **y el primer
   bloque de texto** llenando la página; la continuación va en la(s)
   siguiente(s) con el chip «Continúa en la siguiente imagen →».
5. **Sin desborde:** ninguna línea de texto puede pisar el pie de la tarjeta;
   si el contenido es muy largo en historia, se reduce levemente el cuerpo
   de letra antes que cortar texto.

## Pendiente de tu aprobación
Con tu visto bueno, implemento estas reglas en el generador de imágenes
(`js/share.js` / `css/styles.css`) para los formatos historia, post y
cuadrado del Santo del Día (y por extensión de Solemnidad/Fiesta del Día).
