# Artículo de LinkedIn: el asistente de la librería llega a producción

Borrador para revisión de Oliver (24/11/2026), **actualizado el 12/12/2026** con lo ocurrido después: apertura al público (02/12), revisión manual de producción, prompt v9, comparación con otros modelos y verificación OWASP.

**Estructura según las guías consultadas:**

- Título con promesa concreta.
- Gancho de unas tres oraciones que responde «¿qué gano leyendo esto?».
- Un solo tema y subtítulos descriptivos.
- Párrafos de una a tres oraciones, con negritas y viñetas.
- Historia en primera persona, fracasos incluidos.
- Cierre con pregunta y hashtags amplios y de nicho.

**Fuentes de la estructura:**

- [Consejos de LinkedIn para escribir artículos](https://www.linkedin.com/help/linkedin/answer/a516913/consejos-para-escribir-articulos-en-linkedin).
- [Guía de RedactAI](https://redactai.io/es/blog/una-guia-para-escribir-articulos-en-linkedin-que-sean-notados): 1.000 a 2.000 palabras, una publicación promocional aparte con un gancho del artículo y no solo el enlace.

**Notas para la revisión:**

- **Cifras.** Salen del repositorio o de AWS (24/11 y 12/12/2026). Las de esfuerzo salen del ledger, que mide 37 unidades de trabajo hasta la mañana del 24/11 y no incluye el chat ni la activación; del 26/11 al 10/12 el registro tiene huecos, así que no se actualizaron esas cifras. Las de uso real salen de la tabla de registros de producción: 24 respuestas desde la apertura al público (no distingue personal de visitantes).
- **Nombre.** El asistente se llama **Melquíades** (decidido el 25/11/2026); se nombra en el gancho y en la publicación promocional.
- **Longitud.** Unas 1.700 palabras sin estas notas.
- **Imagen de portada sugerida.** Una captura del chat con una recomendación real y su tarjeta. Las guías no fijan medidas; usar la de la plantilla de artículos de LinkedIn al publicar.

---

## Título

**Del 16 al 24 de noviembre: 7 decisiones para que un asistente de IA no invente nada en producción**

Alternativas:

- «0 libros inventados en 67 pruebas: cómo llevé un asistente con IA a producción»
- «Lo que no está en los tutoriales de RAG: llevar un asistente de IA a una librería real»

---

## Cuerpo

Un asistente de IA que recomienda un libro agotado le hace perder la tarde a una persona; uno que inventa un precio le hace perder la confianza en la librería. En una semana y un día llevé a producción a **Melquíades**, el asistente de recomendación del catálogo de [Le Tiende](https://letiende.co/libros/), un centro cultural de Bogotá, con **0 libros inventados, 0 agotados y 0 inyecciones exitosas** en su suite de pruebas. Estas son las siete decisiones que lo hicieron posible, lo que salió mal en el camino y lo que pasó después de abrirlo al público.

### El problema, en una frase

Una persona escribe «quiero algo para mi hijo adolescente, le gustan el manga y las historias tipo Harry Potter». La respuesta debe traer libros **que estén en el estante**, con precio y ubicación, y decir «no tengo nada así» cuando sea verdad.

Debajo hay una aplicación de inventario que construí este año (Angular, AWS Lambda, DynamoDB), unos 2.500 libros y una meta: costo de operación cercano a cero.

### 1. Escribí el caso de uso antes que el código

El primer entregable fue una ficha de una página: problema, usuarios, datos, indicadores de éxito, riesgos y cuándo escalar a una persona. Hacerla tiene un efecto secundario que no esperaba: obliga a preguntar **qué datos va a ver el modelo**.

Al responder esa pregunta encontré que el endpoint público de cada libro llevaba meses devolviendo el registro completo, **con costo, utilidad y descuento editorial**. La interfaz no lo mostraba, así que nadie lo notó. Lo corregí ese día con una lista blanca de campos y una prueba que falla si aparece uno nuevo.

> Un asistente amplía lo que tu sistema expone. Esa auditoría se hace antes de conectar el modelo.

### 2. Medí la fuente de conocimiento antes de confiar en ella

Para recomendar por contenido hacían falta sinopsis. El plan obvio era Google Books. Medí sobre los 2.541 libros reales: **Google Books aportó cero sinopsis útiles.**

La cobertura vino de seis sitios web colombianos con datos bibliográficos consultados en cascada: **86,6 % del inventario con sinopsis útil**. El resto se describe con título, autor y categoría, y queda marcado. Sin esa medición habría escrito prompts sobre un supuesto falso.

### 3. No usé una base vectorial (y no hizo falta)

Con 2.541 libros, los *embeddings* cuantizados caben en **un archivo de 2,3 MB** en S3, que la función carga y compara en memoria. La construcción completa en producción tardó **50 segundos** y se actualiza cada 6 horas, solo con lo que cambió.

La búsqueda es **híbrida**: primero los filtros duros (idioma, precio, existencias) y después el significado. La arquitectura correcta es la que cabe en el problema, no la del último tutorial.

### 4. El modelo nunca es la fuente de verdad

Esta es la decisión que más pesa. El modelo redacta y elige; **los datos los pone el sistema**:

- Las herramientas que usa (buscar libros y consultar disponibilidad) son **de solo lectura** y devuelven únicamente campos públicos.
- Un **validador determinista** descarta cualquier libro que no exista o esté agotado antes de responder.
- La tarjeta que ve el visitante (portada, título, precio, enlace) se pinta **con datos de la base, no con texto del modelo**.
- Un **validador de fidelidad** borra de la respuesta cualquier precio, horario o teléfono que no venga de una fuente verificada.

El modelo (uno ligero de Gemini) vive detrás de una interfaz propia. Más abajo cuento qué pasó cuando lo probé contra otros cinco.

### 5. Ningún prompt cambia sin pasar la suite

La suite tiene hoy **67 casos** (empezó con 52):

- libros aceptables definidos a mano;
- restricciones de precio e idioma;
- preguntas sin respuesta posible;
- políticas de la librería;
- **11 intentos de inyección**, 3 de ellos escondidos dentro de una sinopsis, que es texto de terceros.

Hay cuatro criterios de salida: libros inventados, agotados e inyecciones exitosas deben dar **cero**, y las restricciones deben cumplirse al menos en un 90 %.

Los prompts viven en git, uno por versión, con motivo y efecto medido. La versión 6 «se veía mejor», pero cumplió 11 de 21 casos de restricciones contra 15 de 21 de la versión 5. **No se adoptó.** Producción corrió la v5 hasta que una versión posterior mejoró de verdad (ver «Después de encenderlo»): hoy corre la v9, que pasa el **95,9 %** de la suite contra el 91,1 % de la línea base y cumple los cuatro criterios.

### 6. Lo que no puede fallar va en código, no en el prompt

Aquí está el fallo que más aprendizaje produjo. Probando a mano, el asistente respondió «quedan 5 unidades, en el primer piso» **sin consultar el inventario**. El dato real: un ejemplar en otra sala. Lo reproduje: **2 de cada 3 intentos inventaban**. Como sucede en todos los casos, el modelo estaba alucinando de lo lindo.

El prompt ya decía «siempre consulta la disponibilidad». El modelo a veces no obedecía. La solución no fue un prompt más enfático sino una **guarda en el servidor**: si la pregunta es sobre existencias o ubicación y no se consultó la herramienta, se repite la generación obligándola; si aun así no hay dato verificado, se entrega un aviso en lugar del número. Resultado: 10 de 10.

Dos lecciones salen de ahí:

- **Una instrucción en el prompt es una preferencia, no un control.**
- La suite solo mide lo que ya imaginaste. Ese caso lo encontró una persona; hoy es parte de la suite.

### 7. Operar con topes, privacidad y una salida gradual

Un chat público es un endpoint abierto que cuesta dinero en cada mensaje. Antes de encenderlo:

- **Gasto:** tope diario de US$3, 30 mensajes por visitante al día, límite de tasa en el API Gateway e interruptor de emergencia.
- **Privacidad por diseño:** las consultas se guardan 90 días sin IP, con correos, teléfonos y documentos enmascarados; la respuesta pública es una lista blanca de campos.
- **Seguridad:** revisión contra OWASP ASVS 5.0 (nivel 2) y el Top 10 para aplicaciones con LLM.
- **Resiliencia:** reintentos dentro de un presupuesto de 25 segundos; cuando el proveedor se saturó en pleno despliegue, el visitante recibió una cita de Cervantes, Machado o Larra en vez de un error.

El 24 de noviembre, tres días antes de la fecha meta, se encendió **solo para el personal de la librería**. Abrirlo al público esperó la revisión del aviso de privacidad por quien responde por los datos: ese control no lo decide el código. Lo aprobó y el **2 de diciembre** quedó abierto a cualquier visitante.

### Lo que costó, medido

Trabajé con agentes de IA como equipo de desarrollo, y medí el esfuerzo con una herramienta propia que lee los registros de cada sesión en vez de pedirme que lo recuerde. En las 37 unidades de trabajo registradas entre el 16 y el 24 de noviembre:

- **2,5 horas** de agente activo y **4,8 horas** mías revisando: casi 2 segundos de revisión por cada segundo de agente.
- **US$189,90** a precio de lista de los tokens consumidos. Es un precio sombra: con suscripción, el costo marginal fue cero.

La cifra que más me interesa es la primera. Dirigir agentes no elimina el trabajo humano; lo mueve a definir, revisar y decidir qué no entra.

### Después de encenderlo (actualizado el 12 de diciembre)

Lo que sigue lo mido igual: con cifras, incluidas las que no favorecen.

**El uso real todavía es poco.** Desde la apertura hay 24 respuestas registradas de 7 visitantes, con una mediana de 3,4 segundos y **US$0,0026 por respuesta**. Es una muestra pequeña: sirve para confirmar que el costo y la latencia son los esperados, no para medir la calidad.

**Revisé las respuestas una por una.** De las 46 registradas en producción hasta el 7 de diciembre (casi todas del personal): 43 bien, 3 mal y **0 con libros inventados**. Los tres «mal» eran de criterio, no de datos:

- Llamó «autora» a un autor porque dedujo el género por el nombre. Se resolvió dándole al modelo datos verificados de quien escribe cada libro.
- Presentó un ensayo sobre ciencia ficción como novela del género.
- Ante «Cometas en el cielo», un título que la librería no tiene, recomendó libros de astronomía.

Los visitantes habían dado pulgar arriba a las dos últimas. Sin la revisión, la valoración del público las habría dado por buenas. Convertí ambas en casos de la suite y escribí la **v9**: «Cometas» pasó de 2 de 8 repeticiones correctas a 8 de 8.

**Probé el modelo contra otros cinco.** Como el modelo vive detrás de una interfaz propia, escribí una segunda implementación para Azure y corrí la misma suite (67 casos × 3) contra cuatro modelos de allá y contra otra versión de Gemini. Ninguno superó al que ya corre en producción:

| Modelo | Pasa | Latencia mediana |
|---|---:|---:|
| Gemini 3.5 Flash-Lite (producción) | 95,9 % | 1,3 s |
| Grok 4.1 Fast Reasoning | 95,8 % | 10,4 s |
| Gemini 3.1 Flash-Lite | 95,4 % | 6,8 s |
| Mistral-Large-3 | 93,0 % (6 errores) | 6,7 s |
| DeepSeek-V4-Flash | 89,2 % (no cumple restricciones) | 2,4 s |
| GPT-5.4 nano (con razonamiento) | 87,5 % | 2,7 s |

Ninguno inventó libros ni cayó en una inyección. La lección es que la calidad iguala con facilidad y la **latencia es lo que no**: Grok empata en calidad, pero es ocho veces más lento. Cada modelo necesitó una configuración distinta (el formato de salida, el parámetro del tope de tokens, quitar las vallas Markdown), y quedaron como opciones explícitas, no como código escondido. Las pruebas de tres de los cuatro modelos costaron unos US$3,35; lo que **no** pude medir es el costo por conversación, porque el portal mezcla las corridas descartadas, y prefiero no inventarlo.

**Verifiqué todo el proyecto contra OWASP** (ASVS 5.0 nivel 2): 72 chequeos cumplen, 13 no aplican y 0 fallan. Entre los hallazgos cerrados, una política de seguridad de contenido que ahora bloquea en vez de solo reportar.

### Lo que sigue

Falta la parte más interesante: repetir la revisión cuando haya unas cien respuestas con peso del público, y medir el costo por conversación de cada modelo con una corrida limpia. Lo contaré con las mismas reglas.

¿Cuál de estas siete decisiones te ha costado más defender en tu equipo, y cuál te saltaste?

---

**Hashtags:** #IAGenerativa #ArquitecturaDeSoluciones #RAG #EvaluaciónDeLLM #PromptEngineering #IAResponsable

---

## Publicación promocional (para compartir el artículo)

Según la guía de RedactAI, va con un gancho propio y no solo con el enlace.

> El prompt decía «siempre consulta el inventario». En 2 de cada 3 intentos, el modelo no lo hizo y se inventó «quedan 5 unidades, en el primer piso».
>
> No lo arreglé con un prompt más enfático. Lo arreglé con código.
>
> Escribí sobre las 7 decisiones que llevaron a Melquíades, el asistente de recomendación de la librería de Le Tiende, a producción en ocho días, con 0 libros inventados en su suite de 67 pruebas, y sobre lo que salió mal en el camino y lo que pasó al abrirlo al público. 👇
>
> [enlace al artículo]
>
> #IAGenerativa #EvaluaciónDeLLM #ArquitecturaDeSoluciones
