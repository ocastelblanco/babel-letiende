# 09 · Datos de los autores (`T-0051`)

> **Estado:** parte 1 (`T-0051a`, datos) implementada el 28/11/2026. Falta correrla sobre producción y anotar la cobertura real (sección 5). Plan completo: [`../fichas/datos-de-autores.md`](../fichas/datos-de-autores.md). Decisión: ADR-019.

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

1. `npm run build:api && node asistente-ia/scripts/proponer-autores.mjs`. Lee los autores de producción y consulta Wikidata en lotes de 40 nombres con 3 s de pausa. Tarda unos 15 a 25 minutos y se puede reanudar (guarda `cache-wikidata.json`). Deja `propuesta.json` y `revision.csv`.
2. Revisar `revision.csv` en una hoja de cálculo. Viene ordenado de lo más dudoso a lo más seguro (`varios`, `baja`, `media`, `ninguna`, `alta`) y por número de libros. En la columna `decision`:
   - `ok`: aceptar lo propuesto (solo si hay un candidato por defecto);
   - `no`: descartar;
   - `qid:Q123` o `qid:Q123+Q456`: elegir el candidato (uno por nombre);
   - `manual:mujer`, `manual:hombre`, `manual:no-binario` o `manual:mujer+hombre`: cargar el género a mano, sin entidad de Wikidata.
3. Para lo que tiene confianza **alta**, revisar a ojo una muestra (unos 50 al azar) y, si no hay errores, aprobarlo de una vez.
4. `node asistente-ia/scripts/importar-autores.mjs --revisor <tu correo>` (simulacro), y luego con `--aprobar-alta` y `--aplicar`. No escribe nada si hay errores en el CSV.
5. Los países con aviso «sin código ISO» (históricos: la URSS, Prusia…) se anotan en `regiones.json` → `historicos`. Hecho el 28/11/2026 con los 55 que aparecieron en la propuesta: cada uno va a la subregión M49 del territorio que ocupaba su núcleo (Prusia, Imperio austríaco y Sacro Imperio, a «Europa occidental»; el Imperio ruso y la Rusia Soviética, a «Europa oriental»; el Reino Unido de Gran Bretaña e Irlanda, a «Europa septentrional»). Se asignó por el territorio, no por el sucesor jurídico, y «apátrida» no tiene región. Cada fila se revisa en el PR.
6. `node asistente-ia/scripts/reporte-autores.mjs`: cifras agregadas para la sección 5.

## 5. Cifras medidas

**Humo del 28/11/2026** (primeros 60 autores de la copia congelada, no es una muestra aleatoria): 32 de confianza alta, 3 media, 2 baja, 5 de varios nombres y 18 sin coincidencia (30 %). Sirvió para comprobar el cableado, no para estimar la cobertura.

**Estimación de las sondas** (200 autores al azar, antes de construir): identidad clara en el 52 %, sin coincidencia en el 33,5 %. Ver la ficha.

**Cobertura real en producción:** pendiente. Se anota aquí después del paso 6: autores y libros con dato, por género (con la proporción de mujeres y hombres), por región y por fuente.

## 6. Qué falló y cómo se corrigió

- **La API de búsqueda de Wikidata respondió 429** a la tercera parte de una sonda de 100 autores. Se pasó a SPARQL por lotes, con pausa y reintento.
- **La primera pasada encontró el 35 %.** Al pasar «KLEON, AUSTIN» a «Austin Kleon», y tratar «APELLIDO, NOMBRE» como una sola persona en los campos en mayúsculas, subió al 52 %.
- **Una versión del código aprobaba a ciegas al primer homónimo.** Con dos escritores del mismo nombre y género, el candidato por defecto era el primero que devolvía Wikidata, y un `ok` lo habría guardado sin que nadie eligiera. Se corrigió antes de usarla: sin candidato por defecto, y la prueba lo exige.
- **Faltan las tildes en el inventario** («ARISTOFANES», «HECTOR»), y las etiquetas de Wikidata las llevan: son una parte de lo que queda sin coincidencia. No se corrige inventando tildes; esos autores van a la revisión manual.

## 7. Esfuerzo

Eventos en [`../metrics/events/`](../metrics/events/) (`trace_id: T-0051`).

## 8. Fuentes

- [Servicio SPARQL de Wikidata](https://query.wikidata.org/) y [política de uso](https://www.wikidata.org/wiki/Wikidata:Data_access) (consultadas el 28/11/2026): datos CC0; se pide un User-Agent identificable (`WIKIDATA_CONTACTO` añade un contacto) y se limita la tasa de peticiones.
- [División estadística de la ONU, M49](https://unstats.un.org/unsd/methodology/m49/): regiones geográficas y composición. Taiwán (`TWN`) y Kosovo (`XKX`) no están en M49 y se ubicaron donde lo hace el uso corriente.
