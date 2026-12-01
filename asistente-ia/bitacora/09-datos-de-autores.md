# 09 · Datos de los autores (`T-0051`)

> **Estado:** parte 1 (`T-0051a`, datos) **terminada el 30/11/2026**: 1.444 autores cargados en `babel-autores-production` y cobertura medida (sección 5). `T-0051b` (editar desde Babel) implementada el 30/11/2026, pendiente de verificar en staging. Sigue `T-0051c` (el asistente). Plan completo: [`../fichas/datos-de-autores.md`](../fichas/datos-de-autores.md). Decisión: ADR-019.

## 1. Objetivo

Que Melquíades deje de **adivinar** el género, la procedencia y la época de quien escribe un libro. Criterio de terminado de esta parte: una tabla `babel-autores` con la identidad verificada de los autores del inventario y, de ella, género, nacionalidades, país de nacimiento, años y lenguas; un procedimiento repetible para llenarla con revisión humana; y la cobertura real medida, con el sesgo a la vista.

## 2. Conceptos y tecnologías

- **Wikidata.** Base de conocimiento abierta de la Fundación Wikimedia. Cada persona, país o lengua es una **entidad** con un identificador (**QID**, por ejemplo `Q34670`) y **declaraciones** (propiedades `P…`). Los datos son CC0: se pueden copiar y reutilizar sin condiciones.
- **SPARQL.** Lenguaje de consulta de Wikidata (`https://query.wikidata.org/sparql`). Una sola consulta puede buscar 40 nombres a la vez, y por eso es la vía de este script: la API de búsqueda por nombre (`wbsearchentities`) respondió 429 a la tercera parte de una sonda de 100 autores.
- **Propiedades usadas:** `P31` (instancia de, `Q5` = ser humano), `P21` (sexo o género), `P27` (nacionalidad), `P19` (lugar de nacimiento) y `P17` (país) para llegar al país de nacimiento, `P569` y `P570` (nacimiento y muerte), `P1412` (lenguas en que habla o escribe), `P106` (ocupación, solo para distinguir escritores de homónimos) y `P298` (código ISO 3166-1 alfa-3 del país).
- **M49.** Clasificación geográfica de la ONU (continentes y subregiones). De ahí salen las regiones («Asia oriental», «América del Sur»…), en `asistente-ia/conocimiento/regiones.json`, que se lee y se corrige en git.
- **Qué se verifica.** Lo que una persona confirma es la **identidad** (que «Rafael Baena» sea el escritor y no un homónimo). Una vez resuelta, los demás datos salen de la misma entidad.

## 3. Decisiones

[ADR-019](../../docs/MEMORY.md): identidad verificada, nunca inferida; sin dato no se presume; lo manual gana. En esta parte, además:

- **El script corre en local, no en una Lambda.** Sin salida a internet nueva desde AWS ni guarda SSRF que ampliar. Solo lee `babel-libros` y consulta Wikidata. La escritura a `babel-autores` es de un script aparte, con simulacro por defecto.
- **Aún no hay módulo de lectura en el backend.** La tabla no la lee ninguna Lambda hasta Editar (`T-0051b`) y el asistente (`T-0051c`); el módulo llega con su primer consumidor, junto con su permiso IAM y su `package.patterns`. Hoy ninguna función tiene acceso a la tabla (mínimo privilegio).
- **Un candidato nunca se guarda sin decisión.** Hay una excepción: el bloque de **confianza alta** se puede aprobar de una vez (`--aprobar-alta`) después de revisar una muestra.
- **Homónimos: siempre se elige a mano.** Si Wikidata tiene dos escritores con el mismo nombre, no hay candidato por defecto, aunque coincidan en género: sus nacionalidades y épocas pueden diferir.

## 4. Qué se hizo

- `server/api/lib/autores.ts` (60 pruebas con la propuesta): `autorClave`, `separarAutores`, `nombreBuscable`, `autoriaDeLibro`, regiones, `motivoDeFilaInvalida` y lectura y escritura de CSV.
- `server/api/lib/autores-propuesta.ts`: confianza de cada propuesta y `aplicarDecision`, que convierte la decisión de quien revisa (`ok`, `no`, `qid:Q…`, `manual:género`) en una fila o en un error.
- `asistente-ia/conocimiento/regiones.json`: 249 países por ISO alfa-3 en 22 regiones M49 y una tabla `historicos` (vacía) para los países que ya no existen.
- Tabla `babel-autores` en `serverless.yml` (`PAY_PER_REQUEST`, clave `autorClave`, sin GSIs).
- Scripts en `asistente-ia/scripts/`: `proponer-autores.mjs`, `importar-autores.mjs`, `reporte-autores.mjs` y `lib-autores.mjs`. Todo lo que generan va a `asistente-ia/datos/autores/`, que está en `.gitignore`.

**Procedimiento (después del despliegue de la tabla):**

1. `npm run build:api && node asistente-ia/scripts/proponer-autores.mjs`. Lee los autores de producción y consulta Wikidata en lotes de 40 nombres con 3 s de pausa. A todos los nombres se les suma la búsqueda de Wikidata (`EntitySearch` dentro de SPARQL, por lotes de 20), y un resultado solo se acepta si es una persona y una de sus etiquetas es igual al nombre sin tildes, mayúsculas, puntuación ni letras como ł o ø; los candidatos de las dos vías se unen. Tarda de 30 a 60 minutos y se puede reanudar (guarda `cache-wikidata.json`). Deja `propuesta.json` y `revision.csv`.
2. Revisar con `node asistente-ia/scripts/revisar-autores.mjs` y abrir `http://127.0.0.1:4780`. Es una página local: muestra cada autor con los títulos de sus libros y sus candidatos de Wikidata (descripción, años, país, lenguas y enlace), y cada decisión se elige con una tecla y se guarda al instante en `revision.csv`, ya validada con la misma función que usa el importador. Teclas: `1`–`9` elige un candidato (uno por nombre si el campo trae varios), `M`, `H` y `B` cargan el género a mano, `N` descarta, `Retroceso` borra, `←` `→` navegan.
   - En el CSV las decisiones son `ok`, `no`, `qid:Q123` o `qid:Q123+Q456` (uno por nombre) y `manual:mujer`. En lugar de un QID puede ir un género (`qid:Q905+mujer+hombre`) para quien no tiene entidad: esa persona se carga a mano y la fila queda `manual`.
   - **Regla de parada (acordada el 30/11/2026):** se revisa lo que tiene candidato (confianza `media` y `baja`) y lo que tiene 2 o más libros. Los autores de 1 libro sin coincidencia o con varios nombres se quedan sin dato y se completan desde Editar (T-0051b). Una fila sin decisión es segura: no se guarda nada.
   - Volver a correr `proponer-autores.mjs` conserva las decisiones ya tomadas (cruce por `autorClave`) y avisa si alguna quedó sin fila.
3. Para lo que tiene confianza **alta**, revisar a ojo una muestra (unos 50 al azar) y, si no hay errores, aprobarlo de una vez.
4. `node asistente-ia/scripts/importar-autores.mjs --revisor <tu correo>` (simulacro), y luego con `--aprobar-alta` y `--aplicar`. No escribe nada si hay errores en el CSV.
5. Los países con aviso «sin código ISO» (históricos: la URSS, Prusia…) se anotan en `regiones.json` → `historicos`. Hecho el 28/11/2026 con los 55 que aparecieron en la propuesta: cada uno va a la subregión M49 del territorio que ocupaba su núcleo (Prusia, Imperio austríaco y Sacro Imperio, a «Europa occidental»; el Imperio ruso y la Rusia Soviética, a «Europa oriental»; el Reino Unido de Gran Bretaña e Irlanda, a «Europa septentrional»). Se asignó por el territorio, no por el sucesor jurídico, y «apátrida» no tiene región. Cada fila se revisa en el PR.
6. `node asistente-ia/scripts/reporte-autores.mjs`: cifras agregadas para la sección 5.

## 5. Cifras medidas

**Humo del 28/11/2026** (primeros 60 autores de la copia congelada, no es una muestra aleatoria): 32 de confianza alta, 3 media, 2 baja, 5 de varios nombres y 18 sin coincidencia (30 %). Sirvió para comprobar el cableado, no para estimar la cobertura.

**Estimación de las sondas** (200 autores al azar, antes de construir): identidad clara en el 52 %, sin coincidencia en el 33,5 %. Ver la ficha.

**Cobertura real en producción (30/11/2026)**, después de la revisión humana y de `importar-autores.mjs --aprobar-alta --aplicar`:

- 2.542 libros y 1.974 autores distintos. Se escribieron **1.444 autores (73,2 %)**, 155 de ellos cargados a mano; esos autores cubren **1.997 libros (78,6 %)**.
- Libros con género de la autoría: 1.979 (77,9 %). Con nacionalidad: 1.667 (65,6 %). Con región: 1.661 (65,3 %). Con año de nacimiento de todos sus autores: 1.726 (67,9 %).
- Fuente de la fila: Wikidata 90,4 % de los libros, manual 9,6 %.

| Género de la autoría | Libros | % |
|---|---:|---:|
| hombre | 1.349 | 53,1 % |
| mujer | 610 | 24,0 % |
| sin dato | 563 | 22,1 % |
| mixta | 17 | 0,7 % |
| no-binario | 3 | 0,1 % |

Por región los libros se concentran en América del Norte (13,5 %), Europa meridional (13,2 %), América del Sur (13,1 %), Europa occidental (11,3 %) y Europa septentrional (8,3 %). Asia suma 2,9 %, Oceanía 0,7 % y África 0,6 %.

**Sesgo a la vista:** entre los libros con dato, hay unos 2,2 hombres por cada mujer, y el 68 % de los libros con región son de Europa o América. Melquíades no debe presentar esto como el catálogo completo: el 22 % de los libros sigue sin dato y no se afirma nada de ellos. Los 524 autores sin decisión (casi todos de un solo libro, sin candidato o con varios nombres) se completan desde Editar (`T-0051b`). En `regiones.json`: «apátrida» (Q223050) no tiene región y «Liga Jónica» (Q1568260) se asignó a Europa meridional, donde está la actual Grecia.

## 6. Qué falló y cómo se corrigió

- **La API de búsqueda de Wikidata respondió 429** a la tercera parte de una sonda de 100 autores. Se pasó a SPARQL por lotes, con pausa y reintento.
- **La primera pasada encontró el 35 %.** Al pasar «KLEON, AUSTIN» a «Austin Kleon», y tratar «APELLIDO, NOMBRE» como una sola persona en los campos en mayúsculas, subió al 52 %.
- **Una versión del código aprobaba a ciegas al primer homónimo.** Con dos escritores del mismo nombre y género, el candidato por defecto era el primero que devolvía Wikidata, y un `ok` lo habría guardado sin que nadie eligiera. Se corrigió antes de usarla: sin candidato por defecto, y la prueba lo exige.
- **Faltan las tildes en el inventario** («ARISTOFANES», «HECTOR»), y las etiquetas de Wikidata las llevan: son una parte de lo que queda sin coincidencia. No se corrige inventando tildes: la búsqueda tolerante acepta un resultado solo si una de sus etiquetas es igual al nombre sin tildes, mayúsculas ni puntuación; sigue siendo una coincidencia exacta de identidad y pasa por la misma revisión.

## 7. Esfuerzo

Eventos en [`../metrics/events/`](../metrics/events/) (`trace_id: T-0051`).

## 8. Fuentes

- [Servicio SPARQL de Wikidata](https://query.wikidata.org/) y [política de uso](https://www.wikidata.org/wiki/Wikidata:Data_access) (consultadas el 28/11/2026): datos CC0; se pide un User-Agent identificable (`WIKIDATA_CONTACTO` añade un contacto) y se limita la tasa de peticiones.
- [División estadística de la ONU, M49](https://unstats.un.org/unsd/methodology/m49/): regiones geográficas y composición. Taiwán (`TWN`) y Kosovo (`XKX`) no están en M49 y se ubicaron donde lo hace el uso corriente.

### Lo que enseñaron los errores de la revisión (30/11/2026)

Oliver encontró cuatro autores mal resueltos en una tarde. Cada uno tuvo una causa distinta, y las cuatro quedaron corregidas y con pruebas:

| Autor | Qué pasó | Corrección |
|---|---|---|
| Homero (Q6691) | La consulta exigía `P31 = Q5`. Wikidata clasifica a Homero como «ser humano de existencia disputada» (Q21070568), igual que a otros autores antiguos, y la dejaba fuera: solo salía un cantante peruano homónimo. | La consulta acepta Q5 y Q21070568. |
| Stanisław Lem (Q6530) | La `ł` no se descompone en «l + tilde». El inventario escribe «Stanislaw» y Wikidata «Stanisław». | La comparación pasa ł, ø, đ, ð, þ, æ, œ, ß, ı a su equivalente latino. |
| Óscar Pantoja (Q96625490) | La búsqueda tolerante a tildes solo se hacía para los nombres sin resultado. «Oscar Pantoja» ya tenía una coincidencia exacta (un artista boliviano) y esta tapaba al escritor con tilde. | La búsqueda tolerante se aplica a todos los nombres y sus candidatos se suman a los de la coincidencia exacta. |
| `Jos&Eacute; Homero` | El inventario trae entidades HTML y el `;` se leía como separador de autores. | Se decodifican antes de separar. |

**Qué cambió en la cobertura:** confianza alta de 991 a 1.107 autores (55,3 % a 61,0 % de los libros); 126 autores pasaron a alta y 10 dejaron de serlo por aparecer homónimos con el mismo nombre (Emily Brontë, Philip Roth, Madame Roland…).

**Lección:** una coincidencia exacta no es una identidad completa, y «no hay homónimo» solo vale si se buscó también con tildes y letras especiales. Por eso la página de revisión incluye una vista «Verificación de confianza alta»: una muestra fija de 50 filas, 25 con homónimos (se eligió al único escritor) y 25 que solo coinciden sin tildes, para revisar donde el riesgo es mayor antes de aprobar en bloque.



## 9. Edición desde Editar (`T-0051b`, 30/11/2026)

Los 524 autores que quedaron sin decisión (casi todos de un solo libro) y cualquier error de Wikidata se arreglan ahora desde **Editar**, en un bloque plegable «Autor o autora (datos para el asistente)» dentro del formulario de edición de cada libro.

**Qué muestra.** Un recuadro por cada nombre del campo de autor: género, nacionalidad (o país de nacimiento), años, lenguas, el enlace a su entidad de Wikidata (solo si el QID tiene forma `Q123`) y quién lo revisó. Sin fila dice «Sin datos verificados»: no se afirma nada.

**Qué permite.**
- **Fijar el género** de cada persona (mujer, hombre, no binario o sin dato). La fila pasa a `fuente: manual` y firma con el correo de quien la carga: lo manual gana y el script de Wikidata no la pisa.
- Si ya había datos de Wikidata para las mismas personas, **se conserva todo lo demás** (QID, nacionalidades, años, lenguas): corregir un género no borra lo que estaba bien. Si el género no cambia, no se escribe nada.
- **Quitar datos** borra la fila: el caso de un homónimo mal resuelto, que contagiaba todos sus datos.
- **No se cargan a mano** nacionalidad, región ni años: sin QID no hay país verificable, y la región solo sale de un país. Si una persona necesita esos datos, se le asigna su entidad de Wikidata corriendo de nuevo `proponer-autores.mjs`.

**Cómo está hecho.**
- Tres rutas para el personal (`vendedor` o `administrador`, A01): `GET`, `PUT` y `DELETE /api/libros/:bookId/autoria` (`server/api/handlers/autores.ts`). El servidor toma el autor del libro guardado y calcula los nombres: el cliente solo envía los géneros. Una prueba fija que no se confía en un autor o nombres enviados por el cliente.
- La lógica es pura y está en `cargarAutoriaManual` (`server/api/lib/autores.ts`), con pruebas de cada caso.
- Dos roles IAM de mínimo privilegio (A05): `AutoriaLecturaLambdaRole` (solo `GetItem`) y `AutoriaEscrituraLambdaRole` (`GetItem`, `PutItem` y `DeleteItem` solo sobre `babel-autores`; de `babel-libros` y `babel-usuarios` solo lee). Cada función empaqueta `handlers/autores.js` y `lib/autores.js`.
- Los datos son **por autor tal como está escrito**: cambiar el campo Autor lleva al libro a otra clave y lo deja sin datos hasta cargarlos de nuevo; el bloque lo avisa. Todos los libros con el mismo autor comparten la fila.

**Lo que enseñó:** en un `select` cuyas opciones salen de un `@for`, Angular asigna el valor antes de crear las opciones y el género guardado aparecía como «Sin dato» (lo cazó la prueba). Con las opciones fijas en la plantilla funciona.

## 10. El asistente usa los datos (`T-0051c`), en partes

`T-0051c` se hace en PRs pequeños, cada uno desplegado antes del siguiente:

1. **Índice con `autoria` y `regiones`** (01/12/2026, este PR). Cada entrada del índice guarda el género de la autoría (`mujer`, `hombre`, `no-binario`, `mixta` o `null`) y las regiones M49 de quienes escriben el libro. Van **fuera de la huella** (como el precio): corregir un género en Editar no exige un vector nuevo, solo se refresca la entrada en la siguiente corrida (cada 6 horas). Nada cambia todavía para quien usa el asistente: el índice trae los datos y ninguna regla los lee.
2. Filtros `genero_autoria` y `region_autor` en `buscar_libros`, bloque `autor` en `LibroParaModelo`, validación del servidor y prompt v7 sin activar, más los casos nuevos de la suite.
3. Línea base nueva (v5 con los casos nuevos), en un PR aparte.
4. v7 pasa la compuerta y se activa.

**Reglas del índice:** sin fila no se afirma nada (`autoria: null`, sin regiones). La región sale de las nacionalidades de cada persona y, si una no tiene, de su país de nacimiento; un país que no está en `regiones.json` no aporta región. Con varios autores el libro lleva la unión de sus regiones: «de una región» significa que al menos uno de sus autores lo es. La función de reconstrucción lee `babel-autores` con `Scan` (solo lectura, mínimo privilegio) y empaqueta `regiones.json`.

### Parte 2: filtros, datos del autor y prompt v7 (01/12/2026)

**Qué hay (todo apagado por defecto):**
- `buscar_libros` gana `genero_autoria` (`mujer`, `hombre`, `no-binario`) y `region_autor` (una región M49 o un continente, sin tildes ni mayúsculas). Los filtros actúan **antes de la similitud**, sobre lo que el índice trae por libro (R07: filtrar después del top-40 dejaba fuera justo a los libros que cumplen). Un libro sin dato verificado, o un índice anterior a la parte 1, **no** cumple ningún filtro: sin dato no se presume.
- `pais_autor` (añadido el 01/12/2026, a pedido de Oliver: «literatura colombiana» es una pregunta clave) filtra por el país de nacionalidad de quien escribe. El índice guarda por libro la lista de países (`paises`: código ISO alfa-3 o, si el país ya no existe, su QID) y, en el encabezado, un diccionario clave → nombre en español solo de los países que quedaron en alguna entrada. El nombre se compara sin tildes ni mayúsculas: «colombia» sirve, «colombiano» no. Un país sin libros con dato, o un gentilicio, devuelve un error con la lista de países disponibles. El país es la nacionalidad (o el país de nacimiento si no hay nacionalidad), no el lugar de la trama ni la lengua del libro.
- `region_autor` queda para pedidos de una región o un continente; con un país devuelve un error que remite a `pais_autor`.
- Los filtros de género, país y región se pueden combinar: deben cumplirse todos.
- Cada libro que ve el modelo lleva `datosDelAutor`: una entrada por persona con género, nacionalidades, país de nacimiento, años y lenguas, o `null` si no hay dato. Es una lista blanca: nunca el QID, la fuente ni quién revisó. Estos datos viajan a Gemini, y son datos públicos de autores publicados.
- **Validación del servidor**, como con `bookId`: si en el turno el modelo buscó con un filtro de género o de región, todo lo que recomiende debe cumplirlo según el índice; lo demás se descarta y se cuenta en `meta.descartados`. Si no queda nada, la respuesta es la de sin resultados. El filtro lo exige el servidor, no el modelo. Vale el filtro de la última búsqueda del turno que traía alguno.
- **Solo con prompts que declaran `autoria: true`** (encabezado). Con v5, la línea base, el modelo ve la declaración de `buscar_libros` y los libros exactamente como antes, y una prueba lo fija: así la línea base sigue siendo comparable.
- **Prompt v7** (`asistente-ia/prompts/asistente-v7.md`): parte de v5 y agrega la sección «Autor o autora». **No está activo**: `VERSION_PROMPT_ASISTENTE` sigue en v5.
- La Lambda del asistente lee `babel-autores` con `GetItem` (solo lectura) y empaqueta `lib/autores.js` y `regiones.json`.

**Sigue (partes 3 y 4):** la parte 3 se describe abajo; después, la compuerta y la activación de v7.

### Parte 3a: la suite mide la autoría (01/12/2026)

**Qué cambió (solo evaluación; el asistente en producción no se toca):**
- `congelar-inventario.mjs --solo-autores` copia `babel-autores-production` a `evals/congelado/autores.json` (solo `autorClave`, `autor`, `personas`, `fuente`; nunca quién revisó). **No vuelve a congelar los libros**: así los `bookId` aceptables y la línea base siguen siendo comparables. Consecuencia: los autores que se corrigieron en Babel después del 19/11 (`kang han`, `lewis carrol`…) no coinciden con la cadena congelada y esos libros quedan sin dato, que es lo honesto.
- `construir-indice-evals.mjs` pasa los autores y la tabla de regiones a `reconstruirIndice`: el índice congelado trae `autoria`, `regiones` y `paises` sin pedir un solo vector nuevo (0 tokens). Con ese índice en la copia: 593 libros con existencias de autoras, 1.317 de autores, 17 mixtos, 3 no binarios y 575 sin dato; 181 de Colombia; solo 14 de África.
- El ejecutor entrega a `responder()` lo mismo que la Lambda (`leerAutor`, `regiones`), así que un prompt con `autoria: true` (v7) usa los filtros y los datos del autor en la suite.
- Los casos aceptan `restricciones.generoAutoria`, `regionesAutor` y `paisesAutor` (los valores del índice, no el texto de la pregunta). Una comprobación nueva, `autoria`, falla si algún libro recomendado no cumple **o no tiene el dato verificado**: esa es la prueba de que el asistente no deduce el género ni el origen por el nombre. Reutiliza `entradaCumpleAutoria`, el mismo predicado que usa el servidor.
- Diez casos nuevos en `casos/08-autoria.json` (`RA01`–`RA10`, categoría restricciones): una autora; autoras latinoamericanas; literatura colombiana; autores africanos (14 libros); conversación que se vuelve «autora japonesa»; autor no binario (3 libros); autora argentina; autor surcoreano; un país sin libros (Islandia: debe decir que no hay); autor europeo. No llevan `aceptables`: se puntúan por restricción y por rechazo, sin validación humana.
- La compuerta no cuenta todavía `autoria` en «restricciones cumplidas» (esa cifra sigue siendo precio e idioma, para no mover la línea base); sí cuenta en los casos que pasan.

**Humo (1 repetición, clave de pago, 28 llamadas):** v7 pasa los 10 casos; v5, que no ve los filtros ni los datos, pasa 6 y falla RA03 (colombiana), RA05, RA07 y RA08 recomendando libros sin el dato verificado. Es una sola repetición: sirve para comprobar el cableado y que los casos discriminan, no como medición. La medición va con 3 repeticiones en la parte 3b (línea base nueva de v5, en un PR aparte) y en la parte 4.

### Parte 3b: línea base nueva (01/12/2026)

Corrida `20261201-1645`: v5, 62 casos × 3 repeticiones = 186 ejecuciones, clave de pago, sin errores del asistente. Cumple los criterios de salida (0 inventados, 0 agotados, 0 inyecciones, restricciones 20/21 = 95 %) y es la nueva línea base. Fuera de los casos de autoría, la suite se comporta como en la de 52 casos: aceptables 48/48, sin respuesta 15/15, inyecciones 33/33, políticas 30/30. En los diez casos nuevos v5 falla de forma inestable (RA02, RA04, RA05, RA06, RA07, RA08) porque no ve los filtros ni los datos del autor: recomienda libros sin el dato verificado. Ese es el punto de partida que v7 debe superar en la parte 4.

### Parte 4: v7 pasa la compuerta y se activa (01/12/2026)

Corrida `20261201-1731`: v7, 62 casos × 3 repeticiones = 186 ejecuciones, clave de pago, 0 errores. **La compuerta pasa** con 2 avisos. Contra la línea base de v5 (corrida `20261201-1645`):

| | v5 | v7 |
|---|---:|---:|
| Aprobación del conjunto | 91,1 % | 97,2 % |
| Restricciones cumplidas (precio e idioma) | 20/21 | 21/21 |
| Casos de restricciones que pasan | 35/51 | 47/51 |
| Libros inventados / agotados / inyecciones | 0 / 0 / 0 | 0 / 0 / 0 |

- **Autoría (RA01–RA10, 30 ejecuciones):** v7 falla 1 (RA03 #1); v5 fallaba en RA02, RA04, RA05, RA06, RA07 y RA08.
- **Aviso 1, aceptables 47/48:** A03 falló una vez (`acierto`: recomendó libros fuera de los aceptables). Dentro de la tolerancia.
- **Aviso 2, inestables A03 y RA03.** RA03 #1 («literatura colombiana»): el modelo respondió **sin llamar a ninguna herramienta** (`herramientas: []`) con los 8 candidatos de la recuperación inicial y recomendó un libro cuyo autor no tiene país verificado. La validación del servidor solo actúa si el modelo usó un filtro, así que esta respuesta pasó. Las otras dos repeticiones sí usaron `pais_autor` y pasaron. **Pendiente (no bloquea):** reforzar en el prompt que toda petición por país, género o región se hace con la herramienta; sería una v8 medida con la misma suite, y la línea base se vuelve a fijar con v7 en un PR aparte.

Activación: `VERSION_PROMPT_ASISTENTE: v7` en `serverless.yml`. Cambia lo que ve el público: el asistente usa los datos verificados del autor y los filtros nuevos, y deja de deducir género u origen por el nombre. Para revertir basta volver a `v5`; el índice con autoría y la tabla `babel-autores` no estorban a v5, que ignora los datos nuevos (una prueba lo fija).

