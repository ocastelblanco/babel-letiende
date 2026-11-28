#!/usr/bin/env node
/**
 * Cobertura de los datos de autores (T-0051a, ADR-019): cifras AGREGADAS, sin nombres, listas para la bitácora 09.
 * SOLO LECTURA sobre `babel-libros` (autor) y `babel-autores`.
 *
 *   node asistente-ia/scripts/reporte-autores.mjs
 */
import { autoriaDeLibro, autorClave, cargarRegiones, regionDePais } from '../../dist-server/api/lib/autores.js';
import { autoresDeLibros, escanear, ETAPA } from './lib-autores.mjs';

const libros = await escanear('babel-libros', ['bookId', 'autor']);
const filas = new Map((await escanear('babel-autores', ['autorClave', 'personas', 'fuente'])).map((f) => [f.autorClave, f]));
const regiones = cargarRegiones(process.cwd());
const pct = (n, d) => (d === 0 ? '—' : `${((100 * n) / d).toFixed(1)} %`);
const suma = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

const porGenero = new Map();
const porRegion = new Map();
const porContinente = new Map();
const porFuente = new Map();
let conFila = 0;
let conGenero = 0;
let conNacionalidad = 0;
let conRegion = 0;
let conAnioNacimiento = 0;
for (const { autor } of libros) {
  const fila = filas.get(autorClave(autor ?? ''));
  if (!fila) { suma(porGenero, 'sin dato'); continue; }
  conFila += 1;
  suma(porFuente, fila.fuente);
  const autoria = autoriaDeLibro(fila.personas);
  suma(porGenero, autoria ?? 'sin dato');
  if (autoria) conGenero += 1;
  if (fila.personas.some((p) => p.nacionalidades.length > 0)) conNacionalidad += 1;
  if (fila.personas.every((p) => p.nacimiento !== null)) conAnioNacimiento += 1;
  const dadas = new Set(fila.personas.flatMap((p) => p.nacionalidades.map((n) => regionDePais(regiones, n)).filter(Boolean).map((r) => `${r.continente}|${r.region}`)));
  if (dadas.size > 0) conRegion += 1;
  for (const d of dadas) { const [c, r] = d.split('|'); suma(porRegion, r); suma(porContinente, c); }
}
const autores = autoresDeLibros(libros);
const autoresConFila = autores.filter((a) => filas.has(a.autorClave)).length;
const sinIso = new Set();
for (const f of filas.values()) for (const p of f.personas) for (const n of p.nacionalidades) if (!n.iso3 && !regionDePais(regiones, n)) sinIso.add(`${n.qid} ${n.nombre}`);

const tabla = (titulo, mapa, total) => [`\n**${titulo}**\n`, '| Valor | Libros | % |', '|---|---:|---:|', ...[...mapa.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `| ${k} | ${v} | ${pct(v, total)} |`)].join('\n');
console.log(`# Cobertura de los datos de autores (${ETAPA}, ${new Date().toISOString().slice(0, 10)})\n`);
console.log(`- Libros: ${libros.length}. Autores distintos: ${autores.length}.`);
console.log(`- Autores con fila: ${autoresConFila} (${pct(autoresConFila, autores.length)}). Libros con fila: ${conFila} (${pct(conFila, libros.length)}).`);
console.log(`- Libros con género de la autoría: ${conGenero} (${pct(conGenero, libros.length)}). Con nacionalidad: ${conNacionalidad} (${pct(conNacionalidad, libros.length)}). Con región: ${conRegion} (${pct(conRegion, libros.length)}). Con año de nacimiento de todos sus autores: ${conAnioNacimiento} (${pct(conAnioNacimiento, libros.length)}).`);
console.log(tabla('Género de la autoría', porGenero, libros.length));
console.log(tabla('Continente (un libro cuenta en cada uno de los suyos)', porContinente, libros.length));
console.log(tabla('Región', porRegion, libros.length));
console.log(tabla('Fuente de la fila', porFuente, conFila));
if (sinIso.size > 0) console.log(`\n**Países sin región** (anótalos en \`regiones.json\` → \`historicos\`): ${[...sinIso].join('; ')}`);
