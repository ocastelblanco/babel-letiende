# Validación del campo «Clasificación por edad»

**Estado:** en validación (decidido con Oliver el 01/12/2026; se retoma el 02/12/2026). Todavía no se decide si se alimenta, se transforma o se elimina.

## Por qué se valida

Oliver preguntó para qué sirve el campo «Clasificación por edad» del bloque plegable «Datos para el asistente de recomendación» (Catalogar y Editar). La respuesta honesta es que hoy sirve para muy poco, y conviene decidir si vale la pena mantenerlo antes de seguir construyendo encima.

## Qué hace hoy

- **Valores:** `NOT_MATURE` («Para todo público») o `MATURE` («Para adultos»); sin valor es «Sin clasificar». No hay rangos de edad.
- **Un único uso:** cuando la persona pide dejar fuera contenido adulto, el modelo llama a `buscar_libros` con `excluir_contenido_adulto: true` y el servidor descarta, **antes de comparar similitud**, los libros cuya entrada del índice tiene `clasificacionEdad === 'MATURE'` (`server/api/lib/asistente.ts`, `filtroDelIndice`). Cualquier otro valor, o ninguno, no excluye nada.
- **Lo que no hace:** no filtra por edades concretas («para mayores de 8»), no entra en el texto que se convierte en embedding, no se muestra al visitante y el modelo no la usa para escoger libros salvo cuando activa ese filtro.
- **De dónde sale el dato:** la sugerencia al catalogar viene del `maturityRating` de Google Books, a través de `api.letiende.co`; el personal la puede corregir a mano.

## Cifras medidas

- En la carga de sinopsis de producción del 19/11/2026, **0 de 2.519 libros con fila de conocimiento tienen valor** (la copia congelada lo confirma: los 2.519 están «sin dato»). Google Books no aportó ninguno.
- Ningún caso de la suite de evaluación (62 casos) ejercita el filtro de contenido adulto, y el prompt vigente (v7) solo lo menciona como uno de los motivos para llamar a la herramienta.
- Una prueba sobre una muestra de 30 fichas de Casa del Libro mostró «Edad de interés» en 1 de 30 (evaluación de fuentes del 20/11/2026): tampoco es una fuente que lo resuelva por sí sola.

## El riesgo que hay que mirar primero

Con 0 libros clasificados, `excluir_contenido_adulto: true` **no excluye nada**. Si una persona pide «nada para adultos» (por ejemplo, para un hijo) y el asistente responde como si hubiera filtrado, da una falsa garantía. No lo hemos verificado con el modelo real; es lo primero que se prueba mañana con `preguntar.mjs` y la clave de producción. Si ocurre, hay una mitigación barata e independiente de lo que se decida abajo: que la respuesta de la herramienta diga cuántos libros tienen clasificación (como ya hace con `datosNoVerificados`) y que el prompt obligue a decir que no hay clasificación verificada.

## Caminos para que sirva de algo

| Camino | Qué implica | Costo | Límite |
|---|---|---|---|
| **A. Alimentarlo a mano** | El personal marca `MATURE` en Editar los libros claramente para adultos. Se puede agregar una vista en Editar que ayude a encontrarlos (como el toggle de portadas). | Bajo: sin cambios en el asistente; opcionalmente una vista de ayuda en Editar | Solo importa marcar `MATURE`; hay que decidir quién y con qué criterio, y mantenerlo al día con cada libro nuevo |
| **B. Buscar otra fuente** | Evaluar fuentes con edad de lectura confiable para un catálogo en español (Casa del Libro la trae poco; Google Books no la trajo) | Medio: una exploración por fuente, medir cobertura antes de integrar | La cobertura puede seguir siendo baja y sesgada hacia libros comerciales |
| **C. Cambiar qué significa** | De adulto / no adulto a un rango de lectura (infantil, juvenil, adulto), propuesto con ayuda de las categorías y la sinopsis **pero confirmado por una persona**, nunca inferido por el modelo sin revisión | Alto: modelo de datos, formulario, índice, un filtro nuevo, prompt nuevo, casos nuevos y la compuerta | Resuelve «un libro para mi hijo de 10 años», que sí es una petición real del caso de uso |
| **D. Eliminarlo** | Quitar el campo y el filtro; el asistente deja de ofrecer «sin contenido adulto» | Ver abajo | Se pierde la posibilidad de esa promesa; el asistente tendría que decir que no puede garantizarlo |

## Costo de eliminarlo y no usarlo

**Datos que se pierden hoy: ninguno** (0 de 2.519 tienen valor). Las filas de DynamoDB que ya traen `clasificacionEdad: null` pueden quedarse con ese atributo sin molestar.

**Código y pruebas que se tocan** (medido con `grep` el 01/12/2026):

- **14 archivos de código:** backend (`api-letiende.ts`, `carga-conocimiento.ts`, `metadatos.ts`, `libros.ts`, `indice-asistente.ts`, `indice-vectorial.ts`, `asistente.ts`), frontend (`metadatos.service.ts`, `conocimiento.model.ts`, `catalogar-libro.component.ts`, `conocimiento-libro.component.html`, `conocimiento-libro.formulario.ts`) y dos scripts (`congelar-inventario.mjs`, `verificar-cliente-gemini.mjs`).
- **13 archivos de pruebas** que mencionan el campo.
- **El filtro `excluir_contenido_adulto`:** sale de la declaración de `buscar_libros`, de la validación de argumentos y de `FiltrosAsistente`. Cambiar la declaración de la herramienta **cambia el contrato con el modelo**, y el prompt v7 lo menciona: hace falta una versión nueva (v8), una corrida completa de la suite (62 casos × 3 repeticiones con la clave de pago) y pasar la compuerta antes de activarla. Si solo se oculta el campo del formulario y se deja el filtro, no hay costo de evaluación pero queda un filtro que nunca excluye nada (el riesgo de arriba).
- **Índice:** deja de guardar el campo; es compatible hacia atrás, no hay que reconstruir vectores.
- **Documentación:** `PRD.md` (§5.8), `tech-specs.md`, `fichas/caso-de-uso.md` y la bitácora mencionan el campo.
- **Beneficio:** un campo menos en Catalogar y Editar para el personal, menos código y menos superficie de pruebas.
- **Costo de no tenerlo:** la promesa «sin contenido adulto» desaparece y habría que decirlo con claridad en el prompt. Es una petición verosímil de madres y padres, así que la decisión de eliminarlo es también una decisión sobre qué promete Melquíades.

## Para decidir mañana (02/12/2026)

1. **Comprobar el riesgo** con una pregunta real a `preguntar.mjs` («un libro para mi hijo, nada para adultos») y ver qué responde el modelo con 0 libros clasificados.
2. **Elegir el camino.** Recomendación del agente para discutir: aplicar primero la mitigación barata (decir cuántos libros tienen clasificación) y decidir entre A y D según cuánto le importe a Le Tiende prometer «sin contenido adulto»; dejar C para cuando haya una necesidad real de rangos de edad.
3. **Si se elimina:** un solo PR de código con la v8 y su corrida de la suite, y otro de documentación. Si se alimenta (A): decidir el criterio de marcado y, si ayuda, la vista en Editar.
