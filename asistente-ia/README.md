# Asistente de Babel — recomendador de libros con IA

> **Estado (11/12/2026):** **Melquíades está en producción y abierto al público desde el 02/12/2026** (aviso de la Ley 1581 aprobado por Le Tiende). Corre con el prompt **v9** desde el 07/12, que distingue el libro de un género del libro *sobre* el género. Fases 0 a 8 y la compuerta de evaluación (4c) están hechas, incluido el panel de administración y la revisión manual de respuestas reales; la comparación con Azure y el simulacro de cambio de modelo (Fase 9) quedaron hechos el 12/12/2026 (cuatro modelos de Azure y otra versión de Gemini; Gemini sigue siendo la mejor opción); falta el empaque (Fase 10). El avance detallado vive en [`PLAN.md`](PLAN.md) y en la [bitácora](bitacora/README.md).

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
| 10 | Empaque: README final con cifras, versión en inglés, guía para la librería | En curso: cinco PRs (`T-0100a` a `T-0100e`, ver [`PLAN.md`](PLAN.md)); `T-0100a` (línea base v9) `T-0100b` (registro de esfuerzo al día) y `T-0100c` (reporte final y bitácora 12) hechas |

**Cifras vigentes** (suite de 67 casos, 3 repeticiones, modelo `gemini-3.5-flash-lite`): la compuerta de v9 aprueba el 95,9 % del conjunto contra el 91,1 % de la línea base v5 (v7, sin el filtro de edad, sacó 97,2 % sobre los 62 casos de entonces). Las restricciones de precio e idioma se cumplen, no se inventan libros, no se recomiendan agotados y no hay caída en inyecciones. **En producción:** de 46 respuestas revisadas una por una, 43 fueron bien, 3 mal y 0 inventadas; los tres errores eran de criterio o de texto, no libros falsos, y dos los ataca v9. Con 46 respuestas, casi todas del personal, no se puede afirmar una tasa de error. Detalle en [bitácora 09 §10](bitacora/09-datos-de-autores.md) y [bitácora 10](bitacora/10-revision-manual-y-v9.md).

**Lo que falta, en orden de cercanía:** observar la primera semana pública con los pulgares reales y repetir el análisis cuando haya unas 100 respuestas con peso del público; fijar v9 como línea base de la compuerta (PR aparte); el empaque (Fase 10); el costo por conversación de los modelos de Azure y la comparación de embeddings de Azure (Fase 9, backlog); y, al final del backlog, el rango de edad desde las editoriales ([ficha](fichas/clasificacion-por-edad.md)). Opcional: que toda petición por país, género o región pase por `buscar_libros`.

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
  README.md                  este archivo
  PLAN.md                    fases, criterios de terminado y estado
  fichas/
    caso-de-uso.md           problema, usuarios, datos, indicadores, riesgos, escalamiento (antes de construir)
    riesgos-y-controles.md   OWASP Top 10 para LLM aplicado a este asistente
    datos-de-autores.md      plan de los datos de autores (T-0051)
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
