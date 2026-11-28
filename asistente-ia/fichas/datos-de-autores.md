# Plan: datos de los autores (`T-0051`)

Decidido con Oliver el 28/11/2026. Ampliado el mismo día de «género de la autoría» a «datos de los autores».

**Origen.** En producción, «Recomiéndame novelas de mujeres de Asia del este» (25/11/2026, valorada como positiva) devolvió tres libros. Dos eran de autoras (Hiromi Kawakami y Aki Shimazaki) y uno de un autor (Sosuke Natsukawa). Melquíades no tiene ningún dato de quien escribe: solo ve el nombre, así que **adivinó** el género y la región. Es frecuente que alguien elija libros por el género, la procedencia o la época del autor, y una respuesta adivinada rompe el principio de la bitácora: el modelo redacta y elige, los datos los pone el sistema (ADR-019).

## Decisiones

1. **Fuente: Wikidata con revisión humana.** Un script busca cada autor en Wikidata (datos públicos, licencia CC0) y propone una entidad (QID) con su enlace. Oliver revisa los casos dudosos. **Lo que se verifica es la identidad**: que «Rafael Baena» sea el escritor y no un homónimo. Con el QID aprobado, los demás datos salen de la misma entidad. **Nunca se infiere nada a partir del nombre**, ni por código ni por el modelo.
2. **Qué se guarda de cada autor:**

   | Dato | Propiedad de Wikidata | Uso en el asistente |
   |---|---|---|
   | Género: `mujer`, `hombre`, `no-binario` | P21 | Filtro y dato |
   | Nacionalidades (puede haber varias) | P27 | Dato, y de ahí la región |
   | País de nacimiento | P19, y su país (P17) | Dato, y de ahí la región |
   | Año de nacimiento y año de muerte | P569 y P570 | Dato (la época) |
   | Lenguas en que escribe | P1412 | Dato: comparada con el idioma del libro, indica si es traducción |

   Se descarta el **movimiento literario** (P135): solo lo tiene el 10 %.
3. **Por libro, `autoria`:** el género de su autor, o `mixta` si sus autores son de géneros distintos (antologías, coautorías). Sin dato, `null`.
4. **Sin dato, no se presume.** Si alguien pide autoras o autores de una región, Melquíades solo recomienda libros con el dato verificado. Si no hay suficientes, lo dice con honestidad («de estos tengo confirmado que son de autoras»). Nunca presenta como autora, o como japonés, a alguien sin dato.
5. **Regiones en una tabla propia**, `asistente-ia/conocimiento/regiones.json`. Va de país (QID) a región, según la clasificación M49 de la ONU (por ejemplo, Japón, China, Corea del Sur y Taiwán en «Asia oriental»). Los países históricos (URSS, Prusia, Yugoslavia) tienen su propia fila. La tabla está en git y se puede revisar.

## Lo medido antes de planear (sondas del 28/11/2026)

**Identidad.** Muestra aleatoria de 200 de los 1.992 autores distintos de la copia congelada. Se buscó por SPARQL, en lotes de 40 nombres, la etiqueta o un alias exacto de una persona (`P31 = Q5`) en Wikidata. Los scripts de las sondas no quedaron en el repositorio, y las cifras son estimaciones para planear, no la cobertura final.

| Resultado | Autores | % |
|---|---:|---:|
| Una sola persona con ocupación de escritor | 96 | 48 % |
| Varias personas homónimas, todas del mismo género | 9 | 4,5 % |
| Una sola persona, sin ocupación de escritor (posible homónimo) | 12 | 6 % |
| Homónimos de distinto género | 3 | 1,5 % |
| Varios autores en el mismo campo | 13 | 6,5 % |
| Sin coincidencia | 67 | 33,5 % |

**Datos, entre los 104 autores identificados con claridad:** año de nacimiento 99 %, país o lugar de nacimiento 96 %, lengua en que escribe 94 %, nacionalidad 91 % (10 % con más de una), año de muerte 38 % (la mayoría de los demás viven) y movimiento literario 10 %.

**Lo que dicen las sondas:**
- **El cuello de botella es la identidad, no los datos.** Si la entidad está bien resuelta, casi todos los datos están.
- **Normalizar el nombre importa más que la fuente.** Sin normalizar, la primera pasada encontró el 35 %. Pasar de mayúsculas sostenidas a tipo título («KLEON, AUSTIN» → «Austin Kleon») y no leer como «Apellido, Nombre» lo que en realidad son dos autores subió la cifra al 52 %. Lo que queda sin coincidencia es sobre todo falta de tildes («ARISTOFANES», «HECTOR») y autores locales o de editoriales pequeñas.
- **Sesgo de cobertura.** De los 115 autores con género encontrado, 29 son mujeres y 86 hombres. No se sabe cuánto de eso es el inventario y cuánto es Wikidata, que documenta menos a las mujeres y a los autores locales. Además, el sesgo se suma: un autor sin coincidencia se queda sin **todos** los datos a la vez. **La regla de solo recomendar verificados puede dejar fuera justo a las autoras o los autores latinoamericanos que alguien busca.** Por eso la revisión manual empieza por la lista sin coincidencia, y el dato se puede corregir en Editar.
- Una revisión a ojo de 25 coincidencias únicas no mostró errores (Pizarnik, Ernaux, Ampuero, Rilke, Camus…). En los «sin ocupación de escritor» sí hay homónimos probables, y esos van siempre a revisión.
- **Wikidata limita las peticiones.** La API de búsqueda devolvió 429 a partir de la tercera parte de la sonda. SPARQL por lotes, con 3 s entre lotes, funcionó sin límite visible.

## Diseño

### Datos

- **Tabla `babel-autores`** (`PAY_PER_REQUEST`, sin GSIs). La clave es la **cadena de autor normalizada** (`autorClave`), tal como figura en `babel-libros`. Son unas 2.000 filas, no 2.500, y un mismo autor se decide una sola vez. Si alguien edita el autor de un libro, la clave cambia y el libro queda sin dato, que es lo seguro.
- Cada fila guarda `personas` (una o varias, para los campos con varios autores), y cada persona su `qid` (o `null` si se cargó a mano), `genero`, `nacionalidades` (QID y nombre), `paisNacimiento`, `nacimiento` y `muerte` (solo el año), `lenguas`. A nivel de fila: `fuente` (`wikidata` o `manual`), `revisadoPor`, `revisadoEn` y `consultadoEn` (fecha de la consulta a Wikidata).
- **Una corrección manual gana siempre** sobre Wikidata, y una nueva corrida del script no la pisa.
- **Nada automático se guarda sin revisión** (A08):
  1. `proponer-autores.mjs` (local, SPARQL por lotes) escribe una propuesta fuera de git, con autor, nombre buscado, candidatos con QID y enlace, confianza y datos.
  2. Oliver la revisa. Los «únicos con ocupación de escritor» van en un bloque que se aprueba de una vez después de una revisión por muestreo. Los homónimos, los «sin ocupación» y los de varios autores se deciden uno a uno.
  3. `importar-autores.mjs` escribe en la tabla solo lo aprobado.
- **El script corre en local, no en la Lambda.** No hay salida a internet nueva desde AWS, ni nada que pasar por la guarda SSRF. Usa un User-Agent genérico, sin datos personales.
- **Un reporte de cobertura** con cifras agregadas: autores y libros con dato, por género, región y fuente. Así el sesgo se mide en vez de suponerlo.

### Asistente

- **En el índice, como el precio:** `autoria` y `regiones` viajan en cada entrada, fuera de la huella (cambiarlas no exige un vector nuevo), y se filtran **antes** de la similitud. Es la lección de R07: si se filtra después del top-40, los libros que cumplen no llegan al modelo.
- **`LibroParaModelo` gana un bloque `autor`:** género, nacionalidades, país de nacimiento, años y lenguas, o `null`. Es una lista blanca explícita, como el resto.
- **`buscar_libros` gana los filtros `genero_autoria` y `region_autor`.** Se acepta como región un valor de la tabla de regiones, o un país.
- **Prompt v7:** usa solo el bloque `autor`. Si un dato es `null`, no afirmes nada. Nunca deduzcas el género ni la procedencia del nombre. Di lo que dicen los datos («nacida en Japón»), no orígenes ni identidades («japonesa de corazón», «escritora asiática» si solo hay país de nacimiento). Si pidieron un filtro y quedan pocos libros verificados, dilo.
- **Validación del servidor**, como con `bookId`: si la petición traía un filtro de género o región, una recomendación con otro valor o con `null` se descarta y se cuenta en `meta`.
- **La época no tiene filtro al principio.** Los años viajan como dato y el modelo los usa en el motivo. Si en las conversaciones reales aparecen pedidos como «autores del siglo XIX», se agrega un filtro por rango de años con el mismo patrón.
- **No se muestra en el catálogo público.** Son datos públicos de autores, pero mostrarlos en la ficha es otra decisión que no se ha tomado.

## Tareas (una por PR, en este orden)

1. **Datos (`T-0051a`).**
   - Tabla `babel-autores`, módulo de lectura en el backend y `regiones.json`.
   - Scripts `proponer-autores.mjs` (normalización, SPARQL por lotes, confianza) e `importar-autores.mjs`, con pruebas de la normalización y de la regla «lo manual gana».
   - Después de fusionar: correr en producción, revisar la propuesta (Oliver), importar y anotar la cobertura real, por género y región, en una bitácora nueva (`09-datos-de-autores.md`).
2. **Edición (`T-0051b`).** Bloque «Autor o autora» en Editar, solo para el personal: muestra lo que hay, con el enlace a Wikidata, y permite corregirlo o cargarlo a mano (`fuente: manual`).
3. **Asistente (`T-0051c`).**
   - Índice, `LibroParaModelo`, filtros en `buscar_libros`, validación del servidor y prompt v7.
   - Casos nuevos en la suite: restricciones de género y de región, una pregunta por autoras cuando hay pocas verificadas y una que pide no deducir la procedencia.
   - Como la suite cambia, **la línea base se fija de nuevo en un PR aparte** (con v5, sin los datos nuevos), y después v7 tiene que pasar la compuerta (bitácora 06 §7).

## Riesgos

- **Malgenerizar a una persona, o atribuirle una procedencia equivocada.** Un homónimo mal resuelto contagia todos sus datos. Por eso la revisión se centra en la identidad, cada dato lleva el enlace a su entidad y está la regla de nunca inferir.
- **Personas trans o no binarias.** P21 refleja la identidad declarada, pero puede estar desactualizada. Si alguien lo señala, la corrección manual tiene prioridad.
- **La nacionalidad no es identidad.** Aki Shimazaki nació en Japón, vive en Canadá y escribe en francés. Por eso se guardan nacionalidades, país de nacimiento y lenguas por separado, y el prompt dice lo que dicen los datos.
- **Países históricos y fronteras disputadas.** La tabla de regiones los resuelve de forma explícita y revisable. Si un país no está en la tabla, no tiene región, y queda en `null` antes que en una región adivinada.
- **Seudónimos, colectivos y editoriales como autor** («Libros De Nono Granero»). Quedan en `null` salvo que se revisen.
- **El sesgo de cobertura** descrito arriba. Se mide en el reporte de la tarea 1 y se compensa empezando la revisión manual por lo que no tuvo coincidencia.
- **Privacidad.** Son datos públicos de autores publicados. La nacionalidad no es «origen racial o étnico», que es lo que la Ley 1581 trata como dato sensible. Aun así, la tabla guarda solo lo que el asistente usa, y nada de la vida personal de nadie.
