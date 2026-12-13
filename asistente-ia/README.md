# Asistente de Babel — recomendador de libros con IA

> **Estado (12/12/2026):** **Melquíades está en producción y abierto al público desde el 02/12/2026** (aviso de la Ley 1581 aprobado por Le Tiende) con el prompt **v9**, que distingue el libro de un género del libro *sobre* el género, y con Gemini como modelo. Las fases 0 a 9 están hechas: construcción, evaluación con compuerta, operación segura, panel de administración, revisión manual de respuestas reales, y la comparación con cuatro modelos de Azure y otra versión de Gemini, que no superó a Gemini. La fase 10 (empaque) quedó hecha el 12/12/2026: el subproyecto está completo y en mantenimiento. El avance detallado vive en [`PLAN.md`](PLAN.md) y en la [bitácora](bitacora/README.md). Versión en inglés: [`README.en.md`](README.en.md).

Asistente conversacional para el catálogo público de **Babel**, la aplicación de inventario de la librería del centro cultural **Le Tiende** (Bogotá). Un visitante escribe lo que busca en lenguaje natural:

> "¿Qué libro le regalo a mi hijo adolescente, al que le gustan el manga y las historias tipo Harry Potter?"

y el asistente responde con 3 a 5 libros **que de verdad están en el estante**, explica cada recomendación a partir de su sinopsis, da el precio y la ubicación física, y dice "no tengo nada así" cuando no hay nada adecuado.

Más que la función en sí, el objetivo de este subproyecto es **demostrar con evidencia medible** el ciclo completo de ingeniería de prompts y agentes: fuentes de conocimiento, recuperación, llamado de herramientas, evaluación y regresión, versionado de prompts, métricas de operación, seguridad, privacidad y cambio de proveedor de modelo.

---

## Dónde estamos

| Fase | Qué es | Estado |
|---|---|---|
| 0 | Documentación y ficha de caso de uso | Hecha (16/11) |
| 1 | Sinopsis, idioma y datos del inventario (2.541 libros, 86,6 % con sinopsis útil) | Hecha (17 a 19/11) |
| 2 y 3 | Índice de embeddings, asistente con búsqueda híbrida, herramientas y validador | Hecha (17 a 19/11) |
| 4 | Suite de evaluación: 67 casos, ejecutor, línea base, compuerta y comparación de políticas | Hecha (19/11 a 07/12) |
| 5 | Iteración de prompts (v6 medida y no adoptada; v7 a v9 en las fases siguientes) | Hecha (20/11) |
| `T-0051` | Datos de los autores: 1.444 autores en `babel-autores`, edición en Editar, filtros por género, región y país, prompt **v7** (v8 quitó el filtro de edad, 02/12) | Hecha (01 y 02/12) |
| 6 | Operación segura: registro enmascarado, topes de gasto y de tasa, reintentos, validador de fidelidad, revisión OWASP | Hecha (21 a 24/11) |
| 7 | Chat en el catálogo (acceso `personal` o `publico`, valoración, aviso) | Hecha. **Producción en `publico` desde el 02/12/2026** |
| 8 | Panel «Melquíades» (`/admin/melquiades`), interruptor, cola de revisión manual y análisis de respuestas reales; prompt **v9** | **Hecha (02 a 07/12); v9 activa desde el 07/12** |
| 9 | Cambio de modelo y comparación con Azure | **Hecha (12/12/2026)**: `ProveedorAzure`, suite contra cuatro modelos y simulacro de versión de Gemini ([bitácora 11](bitacora/11-comparacion-azure.md), [procedimiento](fichas/procedimiento-cambio-modelo.md)); queda el costo por conversación |
| 10 | Empaque: README final con cifras, versión en inglés, guía para la librería | **Hecha (12/12/2026)**: línea base v9, registro de esfuerzo, reporte final, este README y la [guía para la librería](fichas/guia-para-la-libreria.md) (`T-0100a` a `T-0100e`, ver [`PLAN.md`](PLAN.md)) |

## Cifras medidas

Cada cifra enlaza a la evidencia que la respalda. Lo que no se pudo medir está en la última fila de la tabla y en la [bitácora 12 §3](bitacora/12-empaque-y-cierre.md).

| Qué | Cifra | Evidencia |
|---|---|---|
| Inventario con sinopsis útil | 2.541 libros, 86,6 % con sinopsis | [Bitácora 01](bitacora/01-datos-sinopsis.md) |
| Suite de evaluación | 67 casos × 3 repeticiones = 201 ejecuciones por corrida | [`evals/`](evals/README.md), [bitácora 06](bitacora/06-evaluacion.md) |
| Prompt vigente (v9), línea base de la compuerta | **95,9 %** de aprobación contra 91,1 % de v5; 0 libros inventados, 0 agotados recomendados, 0 inyecciones | [`evals/linea-base.json`](evals/linea-base.json), [bitácora 10](bitacora/10-revision-manual-y-v9.md) |
| Revisión manual en producción | 46 respuestas revisadas una por una: 43 bien, 3 mal, 0 inventadas | [Bitácora 10](bitacora/10-revision-manual-y-v9.md) |
| Uso real desde la apertura al público | 24 respuestas de 7 visitantes (hasta el 11/12), mediana de 3,4 s, ~US$0,0026 por respuesta | Tabla de registros leída el 12/12, [bitácora 12](bitacora/12-empaque-y-cierre.md) |
| Otros modelos (misma suite, v9) | Gemini 3.1 Flash-Lite 95,4 %; Grok 4.1 Fast 95,8 %; Mistral-Large-3 93,0 %; DeepSeek-V4-Flash 89,2 % (no cumple restricciones); gpt-5.4-nano 87,5 %. Ninguno superó a Gemini 3.5 Flash-Lite (95,9 %, 1,3 s) | [Bitácora 11](bitacora/11-comparacion-azure.md), [procedimiento de cambio](fichas/procedimiento-cambio-modelo.md) |
| Seguridad (OWASP, 07 al 11/12) | 72 chequeos cumplen, 13 no aplican, 0 fallan | Resumen en [`../docs/TODO.md`](../docs/TODO.md); el reporte completo no se publica |
| Pruebas del backend | 1.238 pruebas pasan | [`../docs/MEMORY.md`](../docs/MEMORY.md) |
| Costo de construcción | US$355,83 a precio de lista (precio sombra: plan de tarifa fija, costo marginal 0); 57 eventos medidos; 4,7 h de agente activo | [Reporte de esfuerzo](metrics/reports/2026-11-16-a-2026-12-12.md), [bitácora 12](bitacora/12-empaque-y-cierre.md) |
| Gasto real fuera de la suscripción | Gemini COP$25.200 desde noviembre (evaluación y operación juntas); Azure US$3,77 (cuatro modelos) | [Bitácora 12 §1](bitacora/12-empaque-y-cierre.md) |
| **No se puede afirmar** | Una tasa de error en producción (46 respuestas, casi todas del personal); el costo por conversación de Azure; el costo de construcción completo (el registro es un piso) | [Bitácora 12 §3](bitacora/12-empaque-y-cierre.md) |

**Lo que sigue:** observar la primera semana pública y repetir el análisis cuando haya unas 100 respuestas con peso del público; y, en el backlog, el costo por conversación y los embeddings de Azure, que toda petición por país, género o región pase por `buscar_libros`, y el rango de edad desde las editoriales ([ficha](fichas/clasificacion-por-edad.md)).

---

## Qué demuestra cada parte

| Capacidad | Dónde se construye | Evidencia |
|---|---|---|
| Fuentes de conocimiento: estructura, carga y consulta | Fase 1 — enriquecimiento del inventario con sinopsis, categorías, idioma y páginas; `T-0051`, datos de los autores (Wikidata con revisión humana) | Proceso de carga, reporte de cobertura por idioma y fuente; [plan de datos de autores](fichas/datos-de-autores.md) con su sonda de cobertura |
| Recuperación (RAG híbrido) | Fase 2 — índice de embeddings + filtros estructurados | Índice, recall@k medido sobre la suite |
| Asistente con límites de respuesta | Fases 2 y 7 — solo propone libros del inventario y sabe decir "no tengo nada así" | Demo en el catálogo público, código |
| Llamado de herramientas | Fase 3 — existencias, precio, estante y políticas, en vivo y de solo lectura | Código de las herramientas y casos de prueba |
| Pruebas funcionales y de regresión de agentes | Fase 4 — suite de 67 casos con compuerta que bloquea si algo empeora | `evals/`, tabla de resultados por versión |
| Versionar y optimizar prompts | Fase 5 — prompts en git con versión, motivo y corrida que lo justifica | `prompts/` con historial y fichas |
| Uso responsable, privacidad y seguridad | Fase 6 — topes, registro sin datos personales, inyección directa e indirecta | [Ficha de riesgos y controles](fichas/riesgos-y-controles.md), casos de seguridad |
| Métricas de desempeño y consumo | Fase 8 — panel de respuestas, valoraciones, costo y latencia, y revisión manual de libros inventados | Panel en `/admin/melquiades` y [análisis de las 46 respuestas revisadas](bitacora/10-revision-manual-y-v9.md) |
| Cambio de modelo y Azure | Fase 9 — misma suite contra otro modelo de Gemini y uno alojado en Azure | Tabla comparativa y procedimiento de cambio |
| Comunicar el caso de uso y capacitar | Fases 0 y 10 | [Ficha de caso de uso](fichas/caso-de-uso.md) (escrita antes de construir) y guía para la librería |

---

## Arquitectura

```mermaid
flowchart LR
  V[Visitante del catálogo público] --> C[ChatAsistenteComponent<br/>Angular, solo cliente]
  C -->|POST /api/asistente| L[Lambda asistente]
  L --> G{Interruptor<br/>tope por visitante<br/>tope de gasto diario}
  G --> P[Contexto fijo<br/>fecha de Bogotá + políticas de la librería] --> M[LLM con llamado de herramientas<br/>Gemini · Azure vía ProveedorLlm]
  M --> T1[buscar_libros<br/>filtros + similitud coseno]
  M --> T2[consultar_disponibilidad<br/>precio, existencias, estante]
  T1 --> S3[(Índice de embeddings<br/>vectores + precio, idioma, autoría, regiones y países)]
  T2 --> D[(babel-libros y babel-autores<br/>solo lectura, campos permitidos)]
  M --> VAL[Validador determinista<br/>cada bookId existe y está disponible]
  VAL --> C
  L --> R[(babel-asistente-registros<br/>sin datos personales, con TTL)]
```

Decisiones clave (detalle en los ADR-013 a ADR-019 de [`../docs/MEMORY.md`](../docs/MEMORY.md) §3):

- **Sin base vectorial administrada.** Unos 3.000 libros caben en un archivo de pocos MB que la Lambda compara en memoria. Costo cercano a cero (ADR-013).
- **El modelo nunca es la fuente de verdad del inventario.** Las herramientas devuelven solo campos públicos, y un validador descarta cualquier libro que no exista o esté agotado antes de responder. La tarjeta que ve el visitante se pinta con datos de Babel, no con texto del modelo (ADR-014).
- **Proveedor de modelo intercambiable** detrás de una interfaz `ProveedorLlm` (ADR-015).
- **Evaluación antes de cada cambio** de prompt o de modelo, contra una copia congelada del inventario (ADR-017). La compuerta bloquea si algo empeora.
- **Los datos de quien escribe vienen de una fuente verificada, nunca del nombre** (ADR-019): Wikidata con revisión humana, corregible desde Editar. El índice filtra por género, región y país *antes* de comparar similitud, y el servidor descarta cualquier recomendación que no cumpla el filtro que el modelo usó. Sin dato, no se afirma nada.

---

## Estructura de esta carpeta

```
asistente-ia/
  README.md                  este archivo (README.en.md: versión en inglés)
  PLAN.md                    fases, criterios de terminado y estado
  fichas/
    caso-de-uso.md           problema, usuarios, datos, indicadores, riesgos, escalamiento (antes de construir)
    riesgos-y-controles.md   OWASP Top 10 para LLM aplicado a este asistente
    datos-de-autores.md      plan de los datos de autores (T-0051)
    guia-para-la-libreria.md  una página para el librero: qué hace, cómo apagarlo, a quién escalar
    procedimiento-cambio-modelo.md  cómo cambiar de modelo o de versión con evidencia
    clasificacion-por-edad.md  campo «Clasificación por edad» eliminado (02/12/2026): qué se averiguó y condiciones para retomar el rango de edad
  bitacora/
    README.md                índice, glosario y mapa capacidad → evidencia
    00-planeacion.md ...     una entrada por fase: tecnologías, decisiones, cifras, qué falló
    estudio.md               ruta de estudio (evaluación, Azure/AI-900, NIST AI RMF, Ley 1581)
  metrics/
    events/                  registro de esfuerzo (JSONL, ai-effort-tracking)
    reports/                 reportes de esfuerzo y costo por hito
  prompts/                   prompts v1 a v9 + CHANGELOG (v9 vigente desde el 07/12/2026)
  evals/                     67 casos, línea base, resúmenes agregados y comparaciones (resultados crudos y copia congelada, fuera de git)
  conocimiento/              políticas de la librería y `regiones.json` (regiones M49)
  datos/                     propuestas y revisión de autores (fuera de git)
  scripts/                   ejecutor y compuerta de evals, congelado del inventario, revisión de autores, `preguntar.mjs`
```

El código de producción vive donde manda la convención de Babel (`server/api/...`, `src/app/features/...`). El mapa de qué pieza demuestra qué capacidad está en [`bitacora/README.md`](bitacora/README.md).

---

## Registro de esfuerzo

Cada sesión de trabajo se registra con la skill `ai-effort-tracking`: tiempo humano vs. tiempo de agente, peaje de revisión, tokens y costo, medidos desde el transcript y los hooks (nunca declarados de memoria). Los eventos de este subproyecto están en [`metrics/events/`](metrics/events/) (`project_id: babel-asistente-ia`) y los reportes por hito en [`metrics/reports/`](metrics/reports/). El instrumento compartido (configuración, precios, estado de hooks) está en `../metrics/` porque los hooks lo buscan en la raíz del repositorio.

Babel lleva además su registro general en `../tracking-detail.csv` (CLAUDE.md §8); cada tarea de este subproyecto aparece en ambos.

---

## Qué no se publica

El repositorio es público. **No** se suben las sinopsis (texto de editoriales obtenido vía Google Books y sitios de librerías), las copias congeladas del inventario, los resultados crudos de las evaluaciones ni ningún dato de ventas, costos o clientes de Le Tiende. A git solo van el código, los casos de prueba y las tablas agregadas. Ver `.gitignore`.
