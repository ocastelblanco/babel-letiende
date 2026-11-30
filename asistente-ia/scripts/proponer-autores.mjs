#!/usr/bin/env node
/**
 * Propone la identidad de los autores del inventario con Wikidata (T-0051a, ADR-019). SOLO LECTURA: lee los autores de
 * `babel-libros` y consulta el servicio SPARQL público de Wikidata (datos CC0). No escribe nada en AWS: deja una propuesta
 * y un CSV de revisión en `asistente-ia/datos/autores/` (fuera de git) para que una persona decida.
 *
 *   node asistente-ia/scripts/proponer-autores.mjs                     # todo el inventario de producción
 *   node asistente-ia/scripts/proponer-autores.mjs --limit 50          # humo
 *   node asistente-ia/scripts/proponer-autores.mjs --desde-congelado   # usa la copia congelada, sin AWS
 *
 * Reglas (ver asistente-ia/fichas/datos-de-autores.md):
 *  - Solo coincidencia EXACTA del nombre con la etiqueta o un alias de una persona (`instancia de: ser humano`).
 *  - Nada se infiere del nombre: sin coincidencia, no hay propuesta.
 *  - Peticiones por lotes de 40 nombres, con 3 s de pausa y reintento ante 429; lo consultado se guarda en
 *    `cache-wikidata.json` para poder reanudar. User-Agent genérico (WIKIDATA_CONTACTO añade un contacto si lo defines).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escribirCsv, leerCsv, nombreBuscable, separarAutores } from '../../dist-server/api/lib/autores.js';
import { confianzaDe, evaluarParte } from '../../dist-server/api/lib/autores-propuesta.js';
import { argumentos, autoresDeLibros, CARPETA_DATOS, escanear } from './lib-autores.mjs';

const args = argumentos(process.argv.slice(2), { conValor: ['limit'], banderas: ['desde-congelado'] });
const AGENTE = `babel-catalogo-autores/1.0${process.env.WIKIDATA_CONTACTO ? ` (${process.env.WIKIDATA_CONTACTO})` : ''}`;
const TAMANO_LOTE = 40;
const PAUSA_MS = 3000;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const GENEROS = { Q6581072: 'mujer', Q6581097: 'hombre', Q48270: 'no-binario', Q1052281: 'mujer', Q2449503: 'hombre' };
// escritor, poeta, novelista, dramaturgo, ensayista, periodista, traductor, historiador, filósofo, guionista, escritor de literatura infantil
const OCUPACIONES = 'wd:Q36180 wd:Q49757 wd:Q6625963 wd:Q214917 wd:Q11774202 wd:Q1930187 wd:Q333634 wd:Q201788 wd:Q4964182 wd:Q28389 wd:Q4853732';

mkdirSync(CARPETA_DATOS, { recursive: true });
const RUTA_CACHE = join(CARPETA_DATOS, 'cache-wikidata.json');
const cache = { nombres: {}, personas: {}, hallazgos: {}, etiquetas: {}, descripciones: {}, ...(existsSync(RUTA_CACHE) ? JSON.parse(readFileSync(RUTA_CACHE, 'utf8')) : {}) };
// Versión de las consultas de identidad. La 2 admite también «ser humano de existencia disputada» (Q21070568: Homero,
// Esopo, Lao-Tsé…), que la versión 1 dejaba fuera. Si cambia, se vuelven a consultar los nombres (SPARQL, rápido); lo
// buscado con la API (lento, con 429) se conserva y solo se vuelve a verificar.
const VERSION_IDENTIDAD = 2;
delete cache.busquedas; // formato anterior (API de búsqueda, 429 constantes): lo reemplaza `hallazgos`
delete cache.verificadas;
delete cache.versionBusquedas;
if (cache.versionIdentidad !== VERSION_IDENTIDAD) {
  cache.nombres = {};
  cache.versionIdentidad = VERSION_IDENTIDAD;
}
const guardarCache = () => writeFileSync(RUTA_CACHE, JSON.stringify(cache));

async function sparql(consulta) {
  for (let intento = 0; intento < 4; intento += 1) {
    const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': AGENTE, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query: consulta }) });
    if (r.status === 429 || r.status >= 500) {
      const espera = Number(r.headers.get('retry-after')) * 1000 || 30_000 * (intento + 1);
      console.log(`  Wikidata respondió ${r.status}; espero ${Math.round(espera / 1000)} s.`);
      await esperar(espera);
      continue;
    }
    if (!r.ok) throw new Error(`Wikidata respondió ${r.status}`);
    return (await r.json()).results.bindings;
  }
  throw new Error('Wikidata no respondió después de 4 intentos.');
}
const qidDe = (uri) => uri.split('/').pop();
const esc = (t) => t.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const lotes = (lista, tamano = TAMANO_LOTE) => Array.from({ length: Math.ceil(lista.length / tamano) }, (_, i) => lista.slice(i * tamano, (i + 1) * tamano));
// Letras que no se descomponen en «letra + tilde» (ł, ø, đ…) se pasan a su equivalente latino, porque el inventario las escribe
// sin ellas («Stanislaw Lem») y Wikidata con ellas («Stanisław Lem»). Sin esto, esos autores no coinciden nunca.
const LETRAS = { ł: 'l', ø: 'o', đ: 'd', ð: 'd', þ: 'th', æ: 'ae', œ: 'oe', ß: 'ss', ı: 'i' };
const normalizar = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[łøđðþæœßı]/g, (c) => LETRAS[c]).replace(/[^a-z0-9]+/g, ' ').trim();

// --- 1. Autores y nombres a buscar -----------------------------------------------------------------
let libros;
if (args['desde-congelado']) libros = JSON.parse(readFileSync('asistente-ia/evals/congelado/libros.json', 'utf8'));
else libros = await escanear('babel-libros', ['bookId', 'autor', 'titulo']);
let autores = autoresDeLibros(libros);
if (args.limit) autores = autores.slice(0, Number(args.limit));
const partesDe = new Map(autores.map((a) => [a.autorClave, separarAutores(a.autor).map(nombreBuscable)]));
const nombres = [...new Set([...partesDe.values()].flat())];
console.log(`${libros.length} libros, ${autores.length} autores distintos, ${nombres.length} nombres para buscar.`);

// --- 2. Identidad: etiqueta o alias exacto de una persona -----------------------------------------
const pendientes = nombres.filter((n) => !(n in cache.nombres));
for (const [i, lote] of lotes(pendientes).entries()) {
  const valores = lote.flatMap((t) => ['es', 'en', 'mul'].map((l) => `"${esc(t)}"@${l}`)).join(' ');
  const filas = await sparql(`SELECT ?nombre ?item (COUNT(?oc) AS ?ocupaciones) WHERE { VALUES ?nombre { ${valores} } { ?item rdfs:label ?nombre } UNION { ?item skos:altLabel ?nombre } ?item wdt:P31 ?tipoPersona . VALUES ?tipoPersona { wd:Q5 wd:Q21070568 } . OPTIONAL { ?item wdt:P106 ?oc . VALUES ?oc { ${OCUPACIONES} } } } GROUP BY ?nombre ?item`);
  for (const n of lote) cache.nombres[n] = [];
  for (const f of filas) {
    const lista = cache.nombres[f.nombre.value] ?? (cache.nombres[f.nombre.value] = []);
    const qid = qidDe(f.item.value);
    if (!lista.some((c) => c.qid === qid)) lista.push({ qid, escritor: Number(f.ocupaciones.value) > 0 });
  }
  guardarCache();
  console.log(`  identidad: lote ${i + 1}/${Math.ceil(pendientes.length / TAMANO_LOTE)}`);
  await esperar(PAUSA_MS);
}

// --- 2b. Búsqueda que tolera tildes y letras especiales ---------------------------------------------
// La coincidencia exacta de arriba es sensible a las tildes: «Oscar Pantoja» encuentra solo a quien se llama así, no a
// «Óscar Pantoja», y «Stanislaw Lem» no encuentra a «Stanisław Lem». Por eso a TODOS los nombres se les suma la búsqueda de
// Wikidata (`EntitySearch`, dentro de SPARQL: va por lotes y no tiene el límite de la API web). Un resultado solo se
// acepta si es una persona y una de sus etiquetas es IGUAL al nombre una vez quitadas tildes, mayúsculas, puntuación y
// letras como ł o ø (no hay coincidencias «parecidas»). Los candidatos de las dos vías se unen.
const LENGUAS = '"es", "en", "mul", "pt", "fr", "it", "ca", "de", "pl"';
const buscar = nombres.filter((n) => !(n in cache.hallazgos));
for (const [i, lote] of lotes(buscar, 20).entries()) {
  const valores = lote.map((t) => `"${esc(t)}"`).join(' ');
  const filas = await sparql(`SELECT ?nombre ?item WHERE { VALUES ?nombre { ${valores} } SERVICE wikibase:mwapi { bd:serviceParam wikibase:api "EntitySearch" . bd:serviceParam wikibase:endpoint "www.wikidata.org" . bd:serviceParam mwapi:search ?nombre . bd:serviceParam mwapi:language "es" . bd:serviceParam mwapi:limit "10" . ?item wikibase:apiOutputItem mwapi:item . } ?item wdt:P31 ?tipoPersona . VALUES ?tipoPersona { wd:Q5 wd:Q21070568 } }`);
  for (const n of lote) cache.hallazgos[n] = [];
  for (const f of filas) cache.hallazgos[f.nombre.value].push(qidDe(f.item.value));
  guardarCache();
  console.log(`  búsqueda: lote ${i + 1}/${Math.ceil(buscar.length / 20)}`);
  await esperar(PAUSA_MS);
}
// Etiquetas y ocupaciones de lo hallado, para comprobar que el nombre coincide de verdad.
const sinEtiquetas = [...new Set(Object.values(cache.hallazgos).flat())].filter((q) => !(q in cache.etiquetas));
for (const [i, lote] of lotes(sinEtiquetas, 100).entries()) {
  const filas = await sparql(`SELECT ?item ?etiqueta (COUNT(?oc) AS ?ocupaciones) WHERE { VALUES ?item { ${lote.map((q) => `wd:${q}`).join(' ')} } { ?item rdfs:label ?etiqueta } UNION { ?item skos:altLabel ?etiqueta } FILTER(LANG(?etiqueta) IN (${LENGUAS})) OPTIONAL { ?item wdt:P106 ?oc . VALUES ?oc { ${OCUPACIONES} } } } GROUP BY ?item ?etiqueta`);
  for (const q of lote) cache.etiquetas[q] = { textos: [], escritor: false };
  for (const f of filas) {
    const e = cache.etiquetas[qidDe(f.item.value)];
    e.textos.push(f.etiqueta.value);
    if (Number(f.ocupaciones.value) > 0) e.escritor = true;
  }
  guardarCache();
  console.log(`  etiquetas: lote ${i + 1}/${Math.ceil(sinEtiquetas.length / 100)}`);
  await esperar(PAUSA_MS);
}
/** Candidatos de un nombre: la coincidencia exacta y la búsqueda tolerante a tildes, sin repetir. */
function candidatosDe(nombre) {
  const mapa = new Map((cache.nombres[nombre] ?? []).map((c) => [c.qid, { ...c, coincidencia: 'exacta' }]));
  const buscado = normalizar(nombre);
  for (const qid of cache.hallazgos[nombre] ?? []) {
    const e = cache.etiquetas[qid];
    if (e && e.textos.some((t) => normalizar(t) === buscado)) {
      const previo = mapa.get(qid);
      mapa.set(qid, { qid, escritor: Boolean(previo?.escritor || e.escritor), coincidencia: previo ? 'exacta' : 'sin-tildes' });
    }
  }
  return [...mapa.values()];
}

// --- 3. Datos de cada candidato ---------------------------------------------------------------------
const qids = [...new Set(nombres.flatMap(candidatosDe).map((c) => c.qid))].filter((q) => !(q in cache.personas));
for (const [i, lote] of lotes(qids).entries()) {
  const valores = lote.map((q) => `wd:${q}`).join(' ');
  const consultas = {
    basicos: `SELECT ?item ?genero ?nacimiento ?muerte ?etiquetaEs ?etiquetaEn WHERE { VALUES ?item { ${valores} } OPTIONAL { ?item wdt:P21 ?genero } OPTIONAL { ?item wdt:P569 ?nacimiento } OPTIONAL { ?item wdt:P570 ?muerte } OPTIONAL { ?item rdfs:label ?etiquetaEs FILTER(LANG(?etiquetaEs) = "es") } OPTIONAL { ?item rdfs:label ?etiquetaEn FILTER(LANG(?etiquetaEn) = "en") } }`,
    nacionalidades: `SELECT ?item ?pais ?iso ?es ?en WHERE { VALUES ?item { ${valores} } ?item wdt:P27 ?pais . OPTIONAL { ?pais wdt:P298 ?iso } OPTIONAL { ?pais rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ?pais rdfs:label ?en FILTER(LANG(?en) = "en") } }`,
    lugares: `SELECT ?item ?pais ?iso ?es ?en WHERE { VALUES ?item { ${valores} } ?item wdt:P19 ?lugar . ?lugar wdt:P17 ?pais . OPTIONAL { ?pais wdt:P298 ?iso } OPTIONAL { ?pais rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ?pais rdfs:label ?en FILTER(LANG(?en) = "en") } }`,
    lenguas: `SELECT ?item ?lengua ?es ?en WHERE { VALUES ?item { ${valores} } ?item wdt:P1412 ?lengua . OPTIONAL { ?lengua rdfs:label ?es FILTER(LANG(?es) = "es") } OPTIONAL { ?lengua rdfs:label ?en FILTER(LANG(?en) = "en") } }`,
  };
  const resultado = {};
  for (const [clave, consulta] of Object.entries(consultas)) {
    resultado[clave] = await sparql(consulta);
    await esperar(PAUSA_MS);
  }
  const nombreDe = (f) => f.es?.value ?? f.en?.value ?? '';
  for (const q of lote) {
    const propia = (filas) => filas.filter((f) => qidDe(f.item.value) === q);
    const b = propia(resultado.basicos);
    const año = (campo) => { const a = b.map((f) => f[campo]?.value).filter(Boolean).map((v) => Number(v.slice(0, v.indexOf('-', 1)))).filter(Number.isInteger); return a.length ? Math.min(...a) : null; };
    const pais = (f) => ({ qid: qidDe(f.pais.value), nombre: nombreDe(f), iso3: f.iso?.value ?? null });
    const unicos = (lista, clave) => [...new Map(lista.map((x) => [x[clave], x])).values()];
    const generoQid = b.map((f) => f.genero && qidDe(f.genero.value)).find(Boolean);
    cache.personas[q] = {
      qid: q,
      nombre: b[0]?.etiquetaEs?.value ?? b[0]?.etiquetaEn?.value ?? q,
      genero: GENEROS[generoQid] ?? null,
      generoQid: generoQid ?? null,
      nacionalidades: unicos(propia(resultado.nacionalidades).map(pais), 'qid'),
      paisNacimiento: unicos(propia(resultado.lugares).map(pais), 'qid')[0] ?? null,
      nacimiento: año('nacimiento'),
      muerte: año('muerte'),
      lenguas: unicos(propia(resultado.lenguas).map((f) => ({ qid: qidDe(f.lengua.value), nombre: nombreDe(f) })), 'qid'),
    };
  }
  guardarCache();
  console.log(`  datos: lote ${i + 1}/${Math.ceil(qids.length / TAMANO_LOTE)}`);
}

// --- 3b. Descripción de cada candidato (ayuda a quien revisa; no se guarda en la tabla) -------------
const sinDescripcion = [...new Set(nombres.flatMap(candidatosDe).map((c) => c.qid))].filter((q) => !(q in cache.descripciones));
for (const [i, lote] of lotes(sinDescripcion, 100).entries()) {
  const filas = await sparql(`SELECT ?item ?d WHERE { VALUES ?item { ${lote.map((q) => `wd:${q}`).join(' ')} } ?item schema:description ?d FILTER(LANG(?d) IN ("es", "en")) }`);
  for (const q of lote) cache.descripciones[q] = '';
  for (const f of filas) {
    const q = qidDe(f.item.value);
    if (!cache.descripciones[q] || f.d['xml:lang'] === 'es') cache.descripciones[q] = f.d.value;
  }
  guardarCache();
  console.log(`  descripciones: lote ${i + 1}/${Math.ceil(sinDescripcion.length / 100)}`);
  await esperar(PAUSA_MS);
}

// --- 4. Propuesta y CSV de revisión -----------------------------------------------------------------
const ahora = new Date().toISOString();
const propuestas = autores.map((a) => ({
  autorClave: a.autorClave,
  autor: a.autor,
  libros: a.libros,
  titulos: a.titulos,
  consultadoEn: ahora,
  partes: partesDe.get(a.autorClave).map((nombreBuscado) => ({
    nombreBuscado,
    candidatos: candidatosDe(nombreBuscado).map(({ qid, escritor, coincidencia }) => {
      const { generoQid: _g, ...persona } = cache.personas[qid];
      return { ...persona, escritor, coincidencia, descripcion: cache.descripciones[qid] || null };
    }),
  })),
}));
const ORDEN = { varios: 0, baja: 1, media: 2, ninguna: 3, alta: 4 };
const resumenDe = (c) => `${c.qid} ${c.nombre}${c.descripcion ? ` — ${c.descripcion}` : ''} (${c.genero ?? 'sin género'}${c.nacimiento ? `, n. ${c.nacimiento}` : ''}${c.nacionalidades[0] ? `, ${c.nacionalidades.map((n) => n.nombre).join('/')}` : ''}${c.escritor ? '' : ', sin ocupación de escritor'}) https://www.wikidata.org/wiki/${c.qid}`;
const filasCsv = propuestas.map((p) => {
  const confianza = confianzaDe(p);
  const porDefecto = p.partes.map((parte) => evaluarParte(parte).porDefecto);
  const avisos = [];
  if (p.partes.some((x) => x.candidatos.some((c) => c.genero === null))) avisos.push('un candidato no tiene género en Wikidata');
  if (p.partes.some((x) => x.candidatos.some((c) => c.nacionalidades.some((n) => !n.iso3)))) avisos.push('país sin código ISO (histórico): anótalo en regiones.json');
  return {
    autorClave: p.autorClave, autor: p.autor, libros: p.libros, titulos: (p.titulos ?? []).join(' | '), confianza,
    candidatos: p.partes.map((x) => `[${x.nombreBuscado}] ${x.candidatos.length ? x.candidatos.map(resumenDe).join(' || ') : 'sin coincidencia'}`).join(' ## '),
    propuesto: porDefecto.map((c) => c?.qid ?? '').join('+'),
    aviso: avisos.join('; '),
    decision: '',
  };
}).sort((a, b) => ORDEN[a.confianza] - ORDEN[b.confianza] || b.libros - a.libros);
writeFileSync(join(CARPETA_DATOS, 'propuesta.json'), JSON.stringify(propuestas, null, 1));
// Las decisiones que ya tomaste se conservan: el cruce es por autorClave.
const RUTA_REVISION = join(CARPETA_DATOS, 'revision.csv');
const previas = new Map(existsSync(RUTA_REVISION) ? leerCsv(readFileSync(RUTA_REVISION, 'utf8')).filter((f) => f.decision?.trim()).map((f) => [f.autorClave, f.decision.trim()]) : []);
for (const f of filasCsv) f.decision = previas.get(f.autorClave) ?? '';
const perdidas = [...previas.keys()].filter((k) => !filasCsv.some((f) => f.autorClave === k));
if (perdidas.length) console.log(`ATENCIÓN: ${perdidas.length} decisión(es) previas sin fila en la nueva propuesta: ${perdidas.join(', ')}`);
console.log(`Decisiones previas conservadas: ${previas.size - perdidas.length}.`);
writeFileSync(RUTA_REVISION, escribirCsv(['autorClave', 'autor', 'libros', 'titulos', 'confianza', 'candidatos', 'propuesto', 'aviso', 'decision'], filasCsv));
const por = {};
for (const f of filasCsv) por[f.confianza] = (por[f.confianza] ?? 0) + 1;
console.log(`\nPropuesta: ${propuestas.length} autores. Confianza: ${JSON.stringify(por)}.\nArchivos en ${CARPETA_DATOS}/ (propuesta.json y revision.csv).`);
