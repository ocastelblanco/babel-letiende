# 12 · Empaque y cierre (Fase 10, `T-0100c`)

> **Estado (12/12/2026): reporte final y costos hechos.** Faltan el README final (`T-0100d`) y la guía para la librería (`T-0100e`). Esta bitácora reúne lo que costó construir, evaluar y operar a Melquíades, y dice con claridad qué no se puede afirmar.

## 1. Tres costos que no se suman

Cada uno responde una pregunta distinta y viene de una fuente distinta. Sumarlos en una sola cifra mezclaría un precio de lista con una factura.

| Costo | Qué es | Cifra | Fuente | Tipo |
|---|---|---|---|---|
| **Construcción** | El trabajo de Claude Code que construyó el asistente (16/11 al 12/12) | **US$355,83** a tarifa de lista, en 57 eventos | Registro de esfuerzo, [reporte](../metrics/reports/2026-11-16-a-2026-12-12.md) | **Precio sombra**: el plan de Claude es de tarifa fija, así que el costo marginal es 0 |
| **Evaluación** | Las corridas de la suite (67 casos × 3) contra Gemini y cuatro modelos de Azure | **Azure: US$3,77** (portal, cuatro modelos). **Gemini: va dentro de la cifra de abajo** | Cost Management de Azure; facturación de AI Studio | Gasto real |
| **Operación** | Melquíades respondiendo en producción con Gemini | **~US$0,0026 por respuesta** (24 respuestas desde la apertura al público, 02/12) | `costoMicroUsd` de la tabla de registros (cálculo de la propia app a tarifa de lista) | Estimación de la app, no factura |

**Gasto real en Gemini (AI Studio) desde noviembre: COP$25.200**, dato de Oliver (12/12/2026) tomado de su facturación. Esa cifra **junta la evaluación y la operación**: la factura no distingue entre una llamada de la suite y una respuesta a un visitante, y no se puede separar sin inventar. No la convierto a dólares: depende de la tasa de cambio del día y no la tengo medida.

Lectura honesta: el gasto real de todo el asistente fuera de la suscripción de Claude es COP$25.200 en Gemini más US$3,77 en Azure. Lo que costó la construcción es tiempo de la suscripción, no dinero adicional.

## 2. Reporte de esfuerzo (16/11 al 12/12/2026)

Generado con `report.mjs` sobre los 57 eventos válidos del registro. Todos son de nivel de captura **N1** (medido con el adaptador del transcript), así que no hay mezcla de niveles. Reporte completo: [`metrics/reports/2026-11-16-a-2026-12-12.md`](../metrics/reports/2026-11-16-a-2026-12-12.md).

| Dato | Valor |
|---|---|
| Unidades de trabajo | 57 (41 con Sonnet 5.5, 16 con Opus 5.5) |
| Precio sombra | Sonnet US$253,55 · Opus US$102,28 · total US$355,83 |
| Tiempo activo del agente | 4,7 h |
| Tiempo de revisión humana medido | 11,9 h |
| Tokens | 899,8 M leídos de caché, 23,9 M escritos en caché largo, 4,7 M de salida (1,3 M de razonamiento) |
| Costo por cambio aceptado (CPAC) | US$6,24 |
| Retrabajo (RR) | 0 % |

## 3. Qué no se puede afirmar

- **El registro no cubre todo el tiempo.** Del 07/12 por la tarde al 11/12 por la tarde se hizo seguridad (OWASP), CSP y dependencias: no es del asistente y no entra. Hay además trabajo del 12/12 posterior a `T-0090` (publicaciones, plan de la Fase 10, `T-0100a` a `T-0100c`) sin evento propio. Las cifras de construcción son un **piso**, no el total.
- **La asignación de tareas es aproximada.** `T-0100b` capturó un evento por día y modelo; un día suele mezclar varias tareas y su `trace_id` y su PR son los dominantes. No sirven para costear una tarea individual.
- **La revisión humana se mide por hueco** (`gap_based`), no por foco: un hueco mayor de 15 minutos cuenta como ausencia. Por eso 11,9 h de revisión no equivalen a 11,9 h de atención de Oliver.
- **`wall_s` es un lapso**, no trabajo continuo. El evento del 03 al 06/12 abarca varios días.
- **Sin dato, `null`:** `human_active_s`, carga cognitiva, archivos y líneas tocadas, tasa de fallo de cambios (CFR).
- **Costo por conversación de Azure:** no se puede afirmar. El portal no mostró costo separado para `gpt-5.4-nano` y la cifra de US$3,77 es el total de cuatro modelos; `costoMicroUsd` no vale para Azure.
- **Costo de operación:** son 24 respuestas de 7 visitantes (el personal no se distingue). Sirve para confirmar el orden de magnitud, no para proyectar un mes.
- **Calidad en producción:** la revisión manual cubrió 46 respuestas, casi todas del personal ([bitácora 10](10-revision-manual-y-v9.md)). Falta la muestra del público.

## 4. Qué queda por hacer en la fase

- `T-0100d`: README final con la tabla de cifras enlazadas a su evidencia y versión en inglés.
- `T-0100e`: guía para la librería y cierre de documentos.
- De Oliver, al cerrar esta tarea: borrar desde la consola de Azure los cuatro despliegues (`grok-4-1-fast-reasoning`, `Mistral-Large-3`, `DeepSeek-V4-Flash`, `gpt-5.4-nano`) para que nada pueda cobrar, y mantener la alerta de US$ 20 al mes.
