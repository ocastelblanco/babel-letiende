# Bitácora del Asistente de Babel

Registro de lo que se hizo, cómo y por qué, escrito para **consultarlo después**: cada entrada explica las tecnologías, los protocolos y los flujos aplicados, no solo los cambios. Las cifras son medidas, nunca estimadas; lo que no funcionó también se cuenta.

## Índice de entradas

| # | Entrada | Fase | Estado |
|---|---|---|---|
| 00 | [Planeación y alcance](00-planeacion.md) | 0 | Completa (16/11/2026) |
| 01 | [Datos: enriquecer el inventario con sinopsis](01-datos-sinopsis.md) | 1 | Completa (`T-0011` a `T-0014` fusionadas; carga en producción corrida el 19/11/2026) |
| 02 | [Cliente de Gemini detrás de `ProveedorLlm`](02-cliente-gemini.md) | 2 | Completa (`T-0021` y `T-0024` fusionadas) |
| 03 | [Índice de embeddings](03-indice-embeddings.md) | 2 | Completa (`T-0022` fusionada) |
| 04 | [El asistente mínimo: endpoint, búsqueda híbrida, prompt v1 y validador](04-asistente-minimo.md) | 2 | Completa (`T-0023` fusionada y verificada en `staging`) |
| 05 | [Llamado de herramientas: contrato verificado, validación de argumentos y bucle acotado](05-herramientas.md) | 3 | Completa (`T-0030` fusionada, prompt v5) |
| 06 | [Suite de evaluación y línea base](06-evaluacion.md) | 4 | Completa: 4a (`T-0041` #165), 4b (`T-0042` #166) y 4c (`T-0043`: compuerta #184, políticas #185) |
| 07 | [Iteración con evidencia: guardas del servidor, casos redefinidos y v6](07-iteracion.md) | 5 | Completa (`T-0050`, PR #168) |
| 08 | [Operación segura: control de gasto y de tasa](08-operacion-segura.md) | 6 | Completa en backend (`T-0060`: partes 1, 2 y 3 hechas, 21, 23 y 24/11/2026); queda abierto el aviso de la Ley 1581, que es de la Fase 7 |
| 09 | [Datos de los autores: identidad en Wikidata, género, procedencia y época](09-datos-de-autores.md) | 5 | Completa (`T-0051a` a `T-0051c`, PRs #187 a #201; v7 activa desde el 01/12/2026) |
| 10 | [Revisión manual de producción y prompt v9](10-revision-manual-y-v9.md) | 8 | Completa (`T-0080a` a `T-0080c`, PRs #208 a #211; v9 activa desde el 07/12/2026) |
| 11 | [Comparación con modelos de Azure y simulacro de cambio de modelo](11-comparacion-azure.md) | 9 | Completa (`T-0090`: `ProveedorAzure`, suite con cuatro modelos de Azure, simulacro con otra versión de Gemini y [ficha del procedimiento](../fichas/procedimiento-cambio-modelo.md); falta el costo por conversación, en el backlog) |
| 12 | [Empaque y cierre: costos y reporte final](12-empaque-y-cierre.md) | 10 | En curso (`T-0100c` hecha: tres costos separados, reporte de esfuerzo y lo que no se puede afirmar) |
| 12 | Empaque y cierre | 10 | Pendiente |
| — | [Ruta de estudio](estudio.md) | Transversal | En curso |

## Plantilla de cada entrada

Cada archivo `NN-tema.md` sigue la misma estructura, para que todas se lean igual:

1. **Objetivo** — qué capacidad demuestra la fase y su criterio de terminado.
2. **Conceptos y tecnologías** — explicados como referencia: qué son, cómo funcionan, por qué se eligieron aquí y qué alternativas había.
3. **Decisiones** — con enlace al ADR correspondiente en `docs/MEMORY.md` §3.
4. **Qué se hizo** — flujo, archivos clave (`ruta:línea`) y PR.
5. **Cifras medidas** — con la fecha y la forma de medirlas.
6. **Qué falló y cómo se corrigió** — incluido lo que detectó la suite.
7. **Esfuerzo** — tiempo humano vs. agente, tokens y costo, desde `../metrics/`.
8. **Fuentes** — documentación oficial consultada, con fecha de consulta.

## Mapa capacidad → evidencia

Se completa a medida que cada evidencia existe. Una capacidad solo se marca como demostrada cuando su evidencia está en el repositorio (o en producción) y tiene cifras medidas.

| Capacidad | Evidencia | Estado |
|---|---|---|
| Comunicar el caso de uso antes de construir | [`../fichas/caso-de-uso.md`](../fichas/caso-de-uso.md) (16/11/2026, antes de cualquier código) | Demostrada |
| Fuentes de conocimiento: estructura, carga y consulta | `babel-libros-conocimiento` y `babel-autores`, adaptadores por fuente, Wikidata con revisión humana, cobertura medida ([01](01-datos-sinopsis.md), [09](09-datos-de-autores.md)) | Demostrada |
| Recuperación híbrida | Índice de embeddings con filtros previos a la similitud, Recall@8 0,64 y Hit@8 1,00 ([03](03-indice-embeddings.md), [06](06-evaluacion.md)) | Demostrada |
| Asistente con límites de respuesta | Endpoint, validador de `bookId` y de fidelidad, «no tengo nada así» medido; en producción y abierto al público desde el 02/12/2026 ([04](04-asistente-minimo.md), [08](08-operacion-segura.md), [10](10-revision-manual-y-v9.md)) | Demostrada |
| Llamado de herramientas | `buscar_libros` y `consultar_disponibilidad` con validación de argumentos y bucle acotado ([05](05-herramientas.md)) | Demostrada |
| Evaluación y regresión de agentes | 67 casos, compuerta, línea base, tabla por versión ([06](06-evaluacion.md), [09](09-datos-de-autores.md), [10](10-revision-manual-y-v9.md)) | Demostrada |
| Versionado y optimización de prompts | `prompts/` v1 a v9 con CHANGELOG, v6 medida y no adoptada, v7, v8 y v9 activadas tras la compuerta ([07](07-iteracion.md), [09](09-datos-de-autores.md), [10](10-revision-manual-y-v9.md)) | Demostrada |
| Uso responsable, privacidad y seguridad | Registro enmascarado, topes, inyección directa e indirecta medidas, revisión OWASP, datos de autores sin inferencia ([08](08-operacion-segura.md), [`../fichas/riesgos-y-controles.md`](../fichas/riesgos-y-controles.md)) | Demostrada; falta la revisión del aviso de la Ley 1581 |
| Métricas de desempeño y consumo | Panel `/admin/melquiades`, cola de revisión manual, 46 respuestas revisadas y una mejora aplicada y medida (prompt v9) ([10](10-revision-manual-y-v9.md)) | Demostrada (falta repetir con más tráfico del público) |
| Cambio de modelo y Azure | Tabla comparativa, procedimiento | Pendiente (Fase 9) |
| Capacitación | Guía de una página para la librería | Pendiente (Fase 10) |

## Glosario

Se amplía en cada fase. Las definiciones son las que se usan en este proyecto.

| Término | Definición |
|---|---|
| **LLM** | Modelo de lenguaje grande: genera texto a partir de instrucciones y contexto. Aquí redacta la recomendación y decide qué herramientas llamar. |
| **Prompt del sistema** | Instrucciones fijas que definen el rol, los límites y el formato de respuesta del asistente. Se versiona como un archivo. |
| **Embedding** | Vector numérico que representa el significado de un texto. Dos textos con significado parecido tienen vectores cercanos. |
| **Similitud coseno** | Medida de cercanía entre dos vectores (el coseno del ángulo entre ellos). Se usa para encontrar las sinopsis más parecidas a la consulta. |
| **RAG** (generación aumentada con recuperación) | Patrón en el que primero se recuperan documentos relevantes y después el modelo responde usando solo esos documentos. |
| **Búsqueda híbrida** | Combinar filtros estructurados (idioma, precio, existencias) con búsqueda por significado (embeddings). |
| **Top-k / recall@k** | Los k resultados más parecidos. Recall@k: proporción de libros correctos que aparecen entre esos k. |
| **Hit@k** | Si al menos un resultado aceptable aparece entre los k propuestos. |
| **Llamado de herramientas** (*function calling*) | El modelo no consulta datos por sí mismo: pide ejecutar una función declarada (nombre + esquema de argumentos) y el servidor la ejecuta y le devuelve el resultado. |
| **Salida estructurada** | Respuesta del modelo obligada a seguir un esquema JSON, para poder validarla con código. |
| **Validador determinista** | Código (no IA) que revisa la respuesta del modelo contra la fuente de verdad, aquí el inventario. |
| **Alucinación** | Contenido que el modelo presenta como cierto sin sustento; aquí, sobre todo, libros inexistentes. |
| **Inyección de prompt** | Texto que intenta cambiar el comportamiento del modelo. Directa: la escribe el usuario. Indirecta: viene dentro de datos de terceros, como una sinopsis. |
| **Suite de evaluación** | Conjunto fijo de casos con resultados esperados que se corre contra cada versión de prompt o de modelo. |
| **Línea base** | Resultado de la suite contra la versión vigente; cada cambio se compara contra ella. |
| **Compuerta de regresión** | Paso automático que bloquea un cambio si alguna métrica empeora más de la tolerancia. |
| **LLM como juez** | Usar un modelo para calificar las respuestas de otro. Útil para criterios difíciles de codificar; tiene sesgos (posición, longitud, preferencia por su propio estilo). |
| **Tokens** | Unidades de texto que el modelo procesa; con ellas se miden el consumo y el costo. |
| **Cuantización** | Guardar los vectores con menos precisión (por ejemplo, int8 en lugar de float32) para reducir su tamaño a cambio de una pérdida pequeña de exactitud. |
| **TTL** | Tiempo de vida de un registro en DynamoDB: pasado ese tiempo, se borra solo. |
