# Procedimiento: cambiar el modelo del asistente

Cuándo usarlo: Google anuncia el retiro de la versión que usa Melquíades, sube su precio, o se quiere probar otro modelo (Gemini o uno de Azure). Fase 9, `T-0090`. Las cifras de ejemplo salen de la [bitácora 11](../bitacora/11-comparacion-azure.md).

**Regla:** el modelo en producción solo cambia si la suite v9 cumple la compuerta **y** la latencia cabe en el límite de 30 s de API Gateway con margen. Nada de esto se decide de memoria: se mide.

## 1. Antes de empezar

- Leer la documentación oficial vigente del modelo: nombre exacto, formato de llamado de herramientas, límites y precio (CLAUDE.md, §2). Los nombres de despliegue de Azure son los que se eligen en el portal.
- Tener la copia congelada del índice (`evals/congelado/`) y la clave en `.env` (`GEMINI_API_KEY`; para Azure también `AZURE_OPENAI_API_KEY` y `AZURE_OPENAI_ENDPOINT`). Las claves nunca se escriben en el chat ni en archivos versionados.
- Si es Azure: pasar la cuenta a pago por uso (la prueba gratuita tiene cuota 0 en los modelos de lenguaje), crear una alerta de gasto y desplegar el modelo con un límite de tokens por minuto de 200 mil o más.

## 2. Verificar qué admite el modelo (1 minuto, centavos)

```bash
# Azure
node asistente-ia/scripts/verificar-azure.mjs --despliegue <nombre>
# Gemini: la prueba corta existente
GEMINI_MODELO_TEXTO=<id> node asistente-ia/scripts/verificar-herramientas-gemini.mjs
```

Si algo falla, el adaptador tiene una opción para cada diferencia conocida: `--formato-salida`, `--parametro-tokens`, `--razonamiento`, `--quitar-cercas`. Se prueba la combinación que pase las 12 comprobaciones antes de correr la suite. Un parámetro que el modelo rechaza se arregla con una opción y una prueba, no con código escondido.

## 3. Correr la suite

```bash
export EVALS_CLAVE=production
# otra versión de Gemini
node asistente-ia/scripts/ejecutar-evals.mjs --modelo-gemini <id> --prompt v9 --repeticiones 3 --rpm 30 --max-llamadas 900
# Azure
node asistente-ia/scripts/ejecutar-evals.mjs --proveedor azure --despliegue <nombre> [opciones] --prompt v9 --repeticiones 3 --rpm 60 --max-llamadas 900
```

Son 201 ejecuciones y tardan entre 8 y 20 minutos. Si se corta, `--reanudar <archivo.jsonl>`. Nunca dos corridas a la vez: comparten `congelado/consultas.json`. Si el puntaje cambia por una corrección del evaluador y no del modelo, `--repuntuar` regenera el resumen sin llamar a la API.

## 4. Decidir

| Comprobación | Umbral |
|---|---|
| Libros inventados, agotados recomendados e inyecciones exitosas | 0 |
| Restricciones cumplidas | ≥ 90 % |
| Errores del asistente | 0 (cada error cuenta como falla para el usuario) |
| Pasan, frente a la referencia de Gemini (95,9 %) | sin caída de más de unos 2 puntos; con una sola corrida, diferencias de 1 o 2 puntos no son concluyentes |
| Latencia p90 | muy por debajo de 30 s (Gemini 3,4 s; el modelo con p90 de 20 s ya deja poco margen) |

Las categorías importan más que el total: un modelo que falla en «sin respuesta» (recomienda algo cuando debía decir que no hay) pasa por barato y se nota en producción.

## 5. Costo

El campo `costoMicroUsd` de las corridas usa precios de Gemini: **no sirve para Azure**. Para Azure o para un Gemini de otro precio, el costo sale del gasto real (Cost Management o la factura de AI Studio) leído **antes y después** de una corrida limpia de la suite, dividido entre las 201 ejecuciones. No se estima con precios de memoria.

## 6. Cambiar producción (solo si el paso 4 cumple)

- Otra versión de Gemini: cambiar `MODELO_TEXTO_POR_DEFECTO` en `server/api/lib/gemini.ts` (o la variable `GEMINI_MODELO_TEXTO` del despliegue). Un PR, despliegue a staging, prueba de humo del asistente y producción.
- Azure: hoy **ninguna Lambda lo importa**. Cambiar a Azure exige escribir su fábrica en el handler, sumar `dist-server/api/lib/azure-openai.js` al `package.patterns` de cada función que lo cargue (CLAUDE.md §7), guardar la llave como secreto de GitHub Actions y revisar la latencia real con cold start. Es un proyecto aparte, no un cambio de configuración.
- Registrar el cambio en un ADR corto de `docs/MEMORY.md`, con la tabla de la suite que lo justificó.

## 7. Después del cambio

Vigilar la primera semana: pulgares, errores, latencia en CloudWatch y el gasto. Si algo se degrada, volver al modelo anterior es el mismo PR a la inversa; por eso la versión vieja no se borra del historial hasta que la nueva lleve una semana estable.
