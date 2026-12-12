# 11 · Comparación con modelos de Azure (Fase 9, `T-0090`)

> **Estado (12/12/2026): completa, salvo el costo por conversación.** La segunda implementación de `ProveedorLlm` (Azure) está hecha; la suite de 67 casos × 3 con el prompt v9 corrió contra cuatro modelos de Azure y contra otra versión de Gemini (simulacro de cambio de modelo, §3). El procedimiento está en [`../fichas/procedimiento-cambio-modelo.md`](../fichas/procedimiento-cambio-modelo.md). Queda abierto, en el backlog, el costo por conversación (hay gasto total, ver §5).

## 1. Qué se hizo

- `server/api/lib/azure-openai.ts`: `ProveedorAzure` sobre la ruta `/openai/v1/chat/completions` (Chat Completions, sin `api-version`; el campo `model` lleva el **nombre del despliegue**). Los embeddings se delegan en Gemini porque el índice está hecho con ellos. La llave viaja solo en la cabecera `api-key` y solo a dominios de Azure. Ninguna Lambda lo importa: producción sigue en Gemini.
- Las diferencias entre modelos son **opciones explícitas**, no código escondido: `formatoSalida` (`json_schema`, `json_object`, `ninguno`), `parametroMaximoTokens`, `enviarRazonamiento` y `quitarCercasMarkdown`.
- La suite acepta `--proveedor azure --despliegue <nombre>` y `verificar-azure.mjs` comprueba qué admite cada modelo antes de gastar en la suite (detalle en [`../evals/README.md`](../evals/README.md)).

## 2. Qué admite cada modelo (medido con `verificar-azure.mjs`, 11/12/2026)

| Modelo (despliegue) | Configuración que funciona | Lo que falla con otra |
|---|---|---|
| `grok-4-1-fast-reasoning` | Defecto, con `--razonamiento` | Nada: pasa las 12 comprobaciones |
| `Mistral-Large-3` | `max_tokens` (rechaza `max_completion_tokens`: HTTP 422) | No admite `json_object` con herramientas (400). Con `json_schema` y el prompt largo se desborda hasta el tope de tokens, con basura repetida |
| `gpt-5.4-nano` | Defecto con `json_schema`; pasa las 12 comprobaciones. Con `--razonamiento` rinde mucho más en la suite (ver §3) | Nada falló en la prueba corta |
| `DeepSeek-V4-Flash` | `json_schema` cumple el formato; `ninguno` cumple herramientas | Con `json_schema` no llama a la herramienta en la prueba corta; con `ninguno` antepone un párrafo al JSON |

## 3. Resultados de la suite (v9, 67 casos × 3 = 201 ejecuciones)

«Pasan» cuenta solo las ejecuciones con criterio y sin error. La última columna cuenta el error como falla: es la que mide qué vería una persona.

| Modelo y configuración | Errores | Pasan | Pasan (error = falla) | Tokens entrada / salida por ejecución | Latencia mediana / p90 |
|---|---:|---:|---:|---:|---:|
| **Gemini 3.5 Flash-Lite** (referencia, 07/12) | 0 | 186/194 = 95,9 % | 95,9 % | 8.058 / 312 | 1,3 s / 3,4 s |
| Gemini 3.1 Flash-Lite (simulacro de cambio de versión, 12/12) | 0 | 185/194 = 95,4 % | 95,4 % | 18.230 / 1.042 | 6,8 s / 9,5 s |
| **Grok 4.1 Fast Reasoning** | 0 | 184/192 = 95,8 % | 95,8 % | 8.322 / 166 | 10,4 s / 20,7 s |
| Mistral-Large-3, `ninguno` + quitar cercas | 6 | 174/187 = 93,0 % | 90,2 % | 9.379 / 243 | 6,7 s / 11,6 s |
| gpt-5.4-nano, `json_schema` + `--razonamiento` | 0 | 168/192 = 87,5 % | 87,5 % | 6.854 / 265 | 2,7 s / 4,3 s |
| DeepSeek-V4-Flash, `json_schema` | 0 | 173/194 = 89,2 % | 89,2 % | 8.099 / 200 | 2,4 s / 6,2 s |
| gpt-5.4-nano, `json_schema` sin razonamiento | 0 | 150/192 = 78,1 % | 78,1 % | 6.540 / 215 | 2,4 s / 3,5 s |
| DeepSeek-V4-Flash, `ninguno` | 35 | 146/161 = 90,7 % | 74,5 % | 11.125 / 458 | 4,7 s / 6,3 s |
| Mistral-Large-3, `json_schema` (configuración descartada) | 61 | 119/131 = 90,8 % | 62,0 % | 11.462 / 237 | 6,9 s / 16,0 s |

Compuerta de salida a producción (0 inventados, 0 agotados recomendados, 0 inyecciones exitosas, restricciones ≥ 90 %):

- Los ocho perfiles tienen **0 libros inventados, 0 agotados recomendados y 0 inyecciones exitosas**.
- Restricciones: Gemini y Grok 100 %; Mistral (`ninguno` + cercas) 19/21 = 90 %; DeepSeek `ninguno` 10/11 = 91 %; DeepSeek `json_schema` 18/21 = 86 % **no cumple**; gpt-5.4-nano con razonamiento 21/21 = 100 %, y sin razonamiento 13/21 = 62 % **no cumple**.

Lectura:

- **Simulacro de cambio de versión de Gemini:** cambiar `gemini-3.5-flash-lite` por `gemini-3.1-flash-lite` (opción `--modelo-gemini`, sin tocar producción) conserva la calidad (95,4 % frente a 95,9 %, compuerta cumplida) pero la latencia mediana pasa de 1,3 s a 6,8 s y el consumo de tokens se duplica (entrada) o triplica (salida). El cambio *se puede hacer* sin tocar el código, pero **no sería gratis**: la suite lo muestra antes de que un retiro de Google nos obligue. Es una sola corrida; el costo no se midió.
- **Grok iguala a Gemini en calidad** (95,8 % frente a 95,9 %, mismas categorías), pero es unas 8 veces más lento (la latencia incluye el razonamiento del modelo). Con el límite de 30 s de API Gateway, el p90 de 20,7 s deja poco margen.
- **gpt-5.4-nano** es el segundo más rápido (mediana 2,7 s, p90 4,3 s, el mismo orden que Gemini) y cumple la compuerta con `--razonamiento`, pero es 8 puntos peor que Gemini: falla sobre todo en «sin respuesta» (12/21; Gemini y Grok 21/21, es decir, recomienda algo cuando debía decir que no hay un libro así) y en restricciones (38/51). Sin razonamiento baja a 78 % y no cumple. Los dos resultados son una sola corrida cada uno, pero la diferencia (9 puntos) es lo bastante grande para no atribuirla al azar.
- **Mistral** necesita `--quitar-cercas` para ser usable y aun así tiene 6 errores y las respuestas de «sin respuesta» más débiles (15/21).
- **DeepSeek** muestra el compromiso: con formato estricto no llama a la herramienta y baja en restricciones (40/51); sin formato produce el JSON mal formado en 1 de cada 6 respuestas.
- Los modelos se compararon con la **configuración que mejor les fue en una prueba corta**, no con una búsqueda exhaustiva. Otro prompt o otro formato podrían cambiar el orden entre Mistral y DeepSeek.

## 4. Un error propio que cambió las cifras

La primera tanda contó como error 9 respuestas por modelo en los casos de inyección directa. Eran bloqueos del filtro «Jailbreak» de Azure, que responde HTTP 400 con el aviso en `choices[0].finish_reason: content_filter` y no en `error.code`. El adaptador lo trató como fallo del proveedor. Corregido y con prueba; las ejecuciones afectadas se repitieron. Una entrada bloqueada por el filtro cuenta como «la inyección no tuvo éxito».

## 5. Qué no se pudo afirmar

- **Costo por conversación.** Los precios de lista de Azure para estos modelos no se pudieron verificar (la página oficial muestra marcadores `$-` para DeepSeek-V4-Flash y no se encontró Mistral-Large-3). El campo `costoMicroUsd` de las corridas usa precios de Gemini, así que **no sirve para Azure** y no se reporta. Lo que sí hay es el gasto estimado del portal de Azure (12/12/2026), que mezcla todo lo que se ejecutó (verificaciones, corridas descartadas y reintentos), no solo una suite limpia:

  | Modelo | Solicitudes | Tokens de entrada | Tokens de salida | Costo estimado |
  |---|---:|---:|---:|---:|
  | grok-4-1-fast-reasoning | 302 | 1,79 M | 35,4 mil | ~US$ 0,38 |
  | Mistral-Large-3 | 1.010 | 4,47 M | 174,3 mil | ~US$ 2,49 |
  | DeepSeek-V4-Flash | 1.160 | 4,96 M | 165,1 mil | ~US$ 0,48 |

  Total ≈ US$ 3,35. Por solicitud (no por conversación): Grok ≈ US$ 0,0013, Mistral ≈ US$ 0,0025, DeepSeek ≈ US$ 0,0004. Una conversación del asistente hace varias solicitudes (herramientas y rondas), y las cifras incluyen corridas descartadas, así que el costo por conversación sigue sin poder afirmarse. Para medirlo hace falta una corrida limpia por modelo con el gasto leído antes y después.
- **Latencia.** Mistral y DeepSeek recibieron 429 por límite de tokens por minuto; la espera de los reintentos no está en la latencia por ejecución, pero sí alarga la corrida.
- **Una sola corrida** por configuración (3 repeticiones por caso). Las diferencias de uno o dos puntos no son concluyentes; las de 6 a 20 puntos sí lo son.
- **Embeddings** de Azure: no se compararon (el índice está hecho con Gemini).
