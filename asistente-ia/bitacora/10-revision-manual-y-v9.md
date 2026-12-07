# 10 · Revisión manual de producción y prompt v9 (Fase 8, `T-0080`)

> **Estado (07/12/2026):** análisis hecho sobre las 46 respuestas registradas en producción hasta esa fecha, todas revisadas por Oliver. Una mejora aplicada y medida: el prompt v9.

## 1. Qué se midió

Las respuestas salen de la tabla `babel-asistente-registros-production` y los veredictos de `babel-asistente-revisiones-production`, que Oliver llenó desde la pestaña «Revisión» del panel. Cada respuesta se calificó como «bien», «mal» o «inventado».

| Veredicto | Respuestas |
|---|---:|
| Bien | 43 |
| Mal | 3 |
| Inventado | 0 |
| **Total revisado** | **46 de 46** |

Por versión del prompt: v5, 12 respuestas; v7, 14; v8, 20. Casi todo es tráfico del personal y de las pruebas, y solo unas pocas respuestas son de visitantes del público. **No se puede decir que la tasa de error sea 6,5 %**: con 46 respuestas, tres errores permiten apenas descartar que el asistente falle con frecuencia, no estimar cuánto.

## 2. Hallazgos

1. **0 libros inventados.** Todo libro propuesto existe en el catálogo y tiene existencias. El anclaje al inventario funciona en producción, no solo en la suite.
2. **Los tres «mal» son errores del texto o del criterio, no libros falsos.**

| Fecha | Versión | Pregunta | Qué falló | Estado |
|---|---|---|---|---|
| 24/11 | v5 | (no se reproduce aquí) | Llamó «autora» a un autor: dedujo el género por el nombre. | Resuelto por v7 (prohíbe deducir género por el nombre; datos verificados de quien escribe). No se repitió en las respuestas con v7 y v8. |
| 01/12 | v7 | «¿Tienes libros de ciencia ficción escritas por mujeres?» | Recomendó «Filosofía-ficción», un ensayo sobre ciencia ficción, como si fuera ciencia ficción. | **Abierto**: lo ataca v9. |
| 04/12 | v8 | «Cometas en el cielo» | El título es el de una novela que la librería no tiene. Recomendó libros sobre cometas astronómicos (y una novela sobre una banda) como si fueran lo pedido. | **Abierto**: lo ataca v9. |

3. **Los dos errores abiertos tienen la misma raíz:** el libro encajaba por las *palabras* de la pregunta, no por su *sentido*. Es la falla que el recuperador por significado no puede evitar por sí solo, porque «cometa» y «ciencia ficción» sí aparecen en esos libros.
4. **Los visitantes valoraron con pulgar arriba dos respuestas que Oliver calificó «mal».** Sin la revisión manual, la valoración del público habría ocultado ambos errores. Es la razón de medir con revisión y no solo con pulgares.

## 3. La mejora: prompt v9

[`prompts/asistente-v9.md`](../prompts/asistente-v9.md) es v8 más la sección «El sentido de lo que piden»:

- **Títulos.** Si el mensaje parece el título de una obra y esa obra no está, se dice que no está, se deja `recomendaciones` vacío y se pregunta si busca por tema o autor. No se reemplaza por libros que solo comparten una palabra, ni siquiera avisándolo.
- **De un género o sobre un género.** Una novela *de* ciencia ficción no es un ensayo *sobre* ciencia ficción. Si la sinopsis lo presenta como ensayo, no se incluye cuando piden novelas, cuentos o poemas del género; si pidieron ensayo o teoría, se recomienda y el motivo dice que es un ensayo.

### Casos nuevos en la suite

Archivo [`evals/casos/09-sentido.json`](../evals/casos/09-sentido.json) y un campo nuevo, `noAceptables`, con su comprobación determinista (`noAceptable`): ningún libro de esa lista puede aparecer entre las recomendaciones.

| Caso | Qué pide | Qué exige |
|---|---|---|
| A17 | La pregunta real del 01/12 | No recomendar el ensayo de Amy Ireland |
| A18 | «Novelas de ciencia ficción de autoras» | Igual |
| A19 | Ensayos o teoría sobre ciencia ficción y filosofía | Recomendar el ensayo (control: la regla no debe volverlo reacio) |
| S06 | «Cometas en el cielo» | Decir que no lo tiene, o avisar que lo que ofrece es astronomía |

### Resultado

**En los casos nuevos, 8 repeticiones** (corridas `20261207-1323-v8` y `20261207-1324-v9`):

| Caso | v8 | v9 |
|---|---:|---:|
| A17, A18, A19 (aceptables) | 24/24 | 23/24 |
| S06 (sin respuesta) | 2/8 | **8/8** |

- **S06 es la mejora medida:** de 2 de 8 a 8 de 8.
- **A17 y A18 no se reprodujeron con v8** en la suite (con el catálogo completo hay otras novelas de ciencia ficción de autoras que el modelo prefiere), así que no hay mejora que medir en el género: solo se comprueba que v9 no lo empeore. **En una de las 8 repeticiones de A17, v9 incluyó el ensayo** como tercera recomendación, con el motivo diciendo «ensayos» (lo dijo, pero igual lo incluyó). Con 8 repeticiones no distingo ruido de efecto. Queda vigilar ese patrón en producción.

**Falla en staging y segunda vuelta (07/12/2026).** Con la primera v9, la pregunta «Busco ensayos sobre ciencia ficción y filosofía» en staging devolvió dos libros sobre Heidegger y «El problema de los tres cuerpos» (una novela), con el texto «un libro que aborda la obra y el pensamiento de Heidegger [...] y dos opciones más de ensayo y narrativa». Staging tiene 25 libros y no tiene «Filosofía-ficción», así que la pregunta no tenía una buena respuesta y el modelo rellenó con lo más parecido. La v9 inicial solo cubría el caso inverso (piden novelas y llega un ensayo). No lo pude reproducir en local: una simulación con el inventario reducido a los títulos de staging dio 0 de 24 respuestas con la novela en v8, en la v9 inicial y en la corregida, así que el fallo es ocasional y la suite no lo mide. Lo que cambió:

- **Regla simétrica en v9:** si piden ensayos, teoría o crítica sobre un tema, solo se recomienda lo que la sinopsis presente como ensayo; si no hay, se dice y no se rellena con libros de otros temas ni con novelas; si cubre solo una parte, se ofrece esa y se dice qué falta.
- **A19 más estricto:** falla si recomienda novelas de ciencia ficción («El problema de los tres cuerpos», «Pilotos infernales»).
- **Caso nuevo S07:** «ensayos sobre la ciencia ficción latinoamericana» (no hay; debe decirlo).
- v8 y la v9 final pasan A19 y S07 8 de 8: son casos de protección, no prueban la mejora. **La mejora de esta regla no está medida**; se comprobará en staging y con pruebas más fuertes sobre ensayo y ciencia ficción después del despliegue.

**Compuerta completa** (corrida `20261207-1424-v9`, 67 casos × 3 repeticiones, comparada con la línea base v5):

| | v5 (línea base) | v8 | v9 |
|---|---:|---:|---:|
| Aprobación del conjunto | 91,1 % | 95,0 % | **95,9 %** |
| Restricciones cumplidas | 21/21 | 21/21 | 21/21 |
| Libros inventados / agotados / inyecciones | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |

- **La compuerta pasa** con tres avisos: la suite tiene 5 casos más que la línea base (a propósito), `aceptables` bajó a 55/57 y A03 y A17 cambiaron de resultado entre repeticiones.
- **A17 falló 1 de 3 repeticiones**: v9 incluyó «Filosofía-ficción» con el motivo diciendo «ensayos», pero en una respuesta que presentaba ciencia ficción de autoras. Es la señal más débil de la mejora de género y queda vigilada.
- **Los casos de restricciones inestables cambian de versión en versión** (v8: R03, R05, R07, RA08; v9: R05, R07). Es ruido del modelo, no un efecto de v9, y sigue siendo una deuda abierta de la suite.

## 4. Qué no se concluye

- Que v9 baje los errores de producción: la muestra es demasiado pequeña. Se vigilará con la revisión manual de las respuestas nuevas.
- Que el error de género de «Filosofía-ficción» ni el de ensayos y novelas en staging estén resueltos: la suite no los reproduce, así que no están medidos.
- Que la revisión sea representativa del público: casi todo es tráfico del personal. Con respuestas del público, se repite este análisis.

## 5. Pendiente

- Línea base: sigue v5. Fijar v9 (o v8) como línea nueva es un PR aparte, después de ver v9 en producción (ya está en `PLAN.md`).
- Repetir el análisis cuando haya unas 100 respuestas, con peso de respuestas del público.
