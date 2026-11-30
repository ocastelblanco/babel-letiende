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
const cache = { nombres: {}, personas: {}, busquedas: {}, descripciones: {}, ...(existsSync(RUTA_CACHE) ? JSON.parse(readFileSync(RUTA_CACHE, 'utf8')) : {}) };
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
const normalizar = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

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
  const filas = await sparql(`SELECT ?nombre ?item (COUNT(?oc) AS ?ocupaciones) WHERE { VALUES ?nombre { ${valores} } { ?item rdfs:label ?nombre } UNION { ?item skos:altLabel ?nombre } ?item wdt:P31 wd:Q5 . OPTIONAL { ?item wdt:P106 ?oc . VALUES ?oc { ${OCUPACIONES} } } } GROUP BY ?nombre ?item`);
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

// --- 2b. Lo que no coincidió: búsqueda de Wikidata que tolera tildes -------------------------------
// La búsqueda de la API encuentra «Héctor Abad Faciolince» para «Hector Abad Faciolince». Solo se acepta un resultado
// cuyo texto coincidente es IGUAL al nombre una vez quitadas tildes, mayúsculas y puntuación (no hay coincidencias «parecidas»),
// y solo si es una persona. Va despacio (una petición cada 2,5 s) porque la API limita las peticiones.
async function buscarEnApi(nombre) {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&type=item&limit=10&language=es&uselang=es&search=${encodeURIComponent(nombre)}`;
  for (let intento = 0; intento < 5; intento += 1) {
    const r = await fetch(url, { headers: { 'User-Agent': AGENTE } });
    if (r.status === 429 || r.status >= 500) {
      const espera = Number(r.headers.get('retry-after')) * 1000 || 30_000 * (intento + 1);
      console.log(`  La API respondió ${r.status}; espero ${Math.round(espera / 1000)} s.`);
      await esperar(espera);
      continue;
    }
    if (!r.ok) throw new Error(`La API de búsqueda respondió ${r.status}`);
    return (await r.json()).search ?? [];
  }
  throw new Error('La API de búsqueda no respondió después de 5 intentos.');
}
const sinCoincidencia = nombres.filter((n) => (cache.nombres[n] ?? []).length === 0 && !(n in cache.busquedas));
console.log(`${sinCoincidencia.length} nombres sin coincidencia exacta: los busco tolerando tildes.`);
for (const [i, nombre] of sinCoincidencia.entries()) {
  const hallados = await buscarEnApi(nombre);
  cache.busquedas[nombre] = [...new Set(hallados.filter((h) => h.match?.text && normalizar(h.match.text) === normalizar(nombre)).map((h) => h.id))];
  if ((i + 1) % 25 === 0) { guardarCache(); console.log(`  búsqueda: ${i + 1}/${sinCoincidencia.length}`); }
  await esperar(2500);
}
guardarCache();
// Cuáles de esos resultados son personas (y si figuran como escritores).
const porVerificar = [...new Set(Object.values(cache.busquedas).flat())].filter((q) => !(q in (cache.verificadas ??= {})));
for (const lote of lotes(porVerificar, 100)) {
  const filas = await sparql(`SELECT ?item (COUNT(?oc) AS ?ocupaciones) WHERE { VALUES ?item { ${lote.map((q) => `wd:${q}`).join(' ')} } ?item wdt:P31 wd:Q5 . OPTIONAL { ?item wdt:P106 ?oc . VALUES ?oc { ${OCUPACIONES} } } } GROUP BY ?item`);
  for (const q of lote) cache.verificadas[q] = null;
  for (const f of filas) cache.verificadas[qidDe(f.item.value)] = Number(f.ocupaciones.value) > 0;
  guardarCache();
  await esperar(PAUSA_MS);
}
for (const [nombre, qidsHallados] of Object.entries(cache.busquedas)) {
  if ((cache.nombres[nombre] ?? []).length > 0) continue;
  cache.nombres[nombre] = qidsHallados.filter((q) => cache.verificadas[q] !== null && cache.verificadas[q] !== undefined).map((qid) => ({ qid, escritor: cache.verificadas[qid] }));
}
guardarCache();

// --- 3. Datos de cada candidato ---------------------------------------------------------------------
const qids = [...new Set(Object.values(cache.nombres).flat().map((c) => c.qid))].filter((q) => !(q in cache.personas));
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
const sinDescripcion = [...new Set(Object.values(cache.nombres).flat().map((c) => c.qid))].filter((q) => !(q in cache.descripciones));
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
    candidatos: (cache.nombres[nombreBuscado] ?? []).map(({ qid, escritor }) => {
      const { generoQid: _g, ...persona } = cache.personas[qid];
      return { ...persona, escritor, descripcion: cache.descripciones[qid] || null };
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
