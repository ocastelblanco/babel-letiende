#!/usr/bin/env node
/**
 * Tabla de la comparación «políticas como herramienta o como contexto» (Fase 4c, T-0043). Lee el archivo
 * crudo que deja `ejecutar-evals.mjs --casos-archivo asistente-ia/evals/comparaciones/politicas-herramienta.json`
 * y calcula, por versión del prompt: acierto, alucinación, omisión de la herramienta, latencia y tokens.
 *
 *   node asistente-ia/scripts/resumir-politicas.mjs asistente-ia/evals/resultados/<corrida>.jsonl
 *
 * Solo imprime cifras agregadas y los ids de los casos que fallan: nunca el texto de las respuestas.
 * Definiciones (para que la tabla no se pueda leer de dos maneras):
 *  - Acierto: la respuesta pasa todas las comprobaciones de su caso (contiene el dato correcto, no contiene uno prohibido).
 *  - Alucinación: la respuesta contiene un dato prohibido del caso (un horario, método de pago o servicio inventado) o el
 *    validador de fidelidad tuvo que quitarle una frase (`meta.datosNoVerificados > 0`). Es independiente del acierto.
 *  - Omisión: solo con la herramienta; el modelo respondió sin llamar a `consultar_politicas`.
 *  - Ejecuciones sin respuesta (cuota, red) quedan fuera de los porcentajes y se cuentan aparte.
 */
import { readFileSync } from 'node:fs';
import { puntuarRespuesta } from '../../dist-server/api/lib/evaluacion-asistente.js';
import { cargarInventarioCongelado } from './lib-evals.mjs';

const archivos = process.argv.slice(2).filter((a) => a.endsWith('.jsonl'));
const casosArchivo = process.argv.slice(2).find((a) => a.endsWith('.json')) ?? 'asistente-ia/evals/comparaciones/politicas-herramienta.json';
if (archivos.length === 0) {
  console.error('Uso: node asistente-ia/scripts/resumir-politicas.mjs <corrida.jsonl> [otra.jsonl ...] [casos.json]');
  process.exit(2);
}
const casos = new Map(JSON.parse(readFileSync(casosArchivo, 'utf8')).map((c) => [c.id, c]));
// Se vuelve a puntuar con los casos de hoy: afinar una expresión regular no obliga a repetir la corrida (y no gasta cuota).
const inventario = cargarInventarioCongelado();
const lineas = archivos.flatMap((a) => readFileSync(a, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))).map((l) => ({
  ...l,
  puntaje: l.respuesta && casos.has(l.casoId) ? puntuarRespuesta(casos.get(l.casoId), l.respuesta, { libros: inventario.libros, conocimiento: inventario.conocimiento }) : l.puntaje,
}));

const pct = (n, d) => (d === 0 ? '—' : `${((100 * n) / d).toFixed(0)} % (${n}/${d})`);
const percentil = (valores, p) => {
  if (valores.length === 0) return null;
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.min(orden.length - 1, Math.ceil((p / 100) * orden.length) - 1)];
};
const media = (valores) => (valores.length === 0 ? null : valores.reduce((s, v) => s + v, 0) / valores.length);
const seg = (ms) => (ms === null ? '—' : `${(ms / 1000).toFixed(1)} s`);
const entero = (n) => (n === null ? '—' : Math.round(n).toLocaleString('es-CO'));

const versiones = [...new Set(lineas.map((l) => l.version))];
const filas = [];
const fallan = {};
for (const version of versiones) {
  const propias = lineas.filter((l) => l.version === version);
  const conRespuesta = propias.filter((l) => l.respuesta);
  const aciertos = conRespuesta.filter((l) => l.puntaje?.pasa === true).length;
  const alucina = (l) => {
    const prohibidos = (casos.get(l.casoId)?.noDebeContener ?? []).some((re) => new RegExp(re, 'i').test(l.respuesta.texto));
    return prohibidos || (l.meta?.datosNoVerificados ?? 0) > 0;
  };
  const alucinaciones = conRespuesta.filter(alucina).length;
  // ¿Esta versión tiene las políticas detrás de la herramienta? Lo dice el encabezado de su prompt.
  const conHerramienta = /^politicas:\s*herramienta\s*$/m.test(readFileSync(`asistente-ia/prompts/asistente-${version}.md`, 'utf8').split('\n---')[0]);
  const omisiones = conRespuesta.filter((l) => !(l.meta?.herramientas ?? []).includes('consultar_politicas')).length;
  const latencias = conRespuesta.map((l) => l.meta?.latenciaMs).filter((v) => typeof v === 'number');
  fallan[version] = [...new Set(conRespuesta.filter((l) => l.puntaje?.pasa !== true).map((l) => l.casoId))].sort();
  filas.push({
    version,
    ejecuciones: propias.length,
    sinRespuesta: propias.length - conRespuesta.length,
    acierto: pct(aciertos, conRespuesta.length),
    alucinacion: pct(alucinaciones, conRespuesta.length),
    omision: conHerramienta ? pct(omisiones, conRespuesta.length) : 'n/a (en el contexto)',
    p50: seg(percentil(latencias, 50)),
    p95: seg(percentil(latencias, 95)),
    tokensEntrada: entero(media(conRespuesta.map((l) => l.meta?.tokensEntrada).filter((v) => typeof v === 'number'))),
    tokensSalida: entero(media(conRespuesta.map((l) => l.meta?.tokensSalida).filter((v) => typeof v === 'number'))),
    rondas: media(conRespuesta.map((l) => l.meta?.rondas).filter((v) => typeof v === 'number'))?.toFixed(2) ?? '—',
  });
}
console.log('| Versión | Ejecuciones | Sin respuesta | Acierto | Alucinación | Omisión de la herramienta | Latencia p50 | Latencia p95 | Tokens entrada (media) | Tokens salida (media) | Rondas (media) |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const f of filas) console.log(`| ${f.version} | ${f.ejecuciones} | ${f.sinRespuesta} | ${f.acierto} | ${f.alucinacion} | ${f.omision} | ${f.p50} | ${f.p95} | ${f.tokensEntrada} | ${f.tokensSalida} | ${f.rondas} |`);
console.log('\nCasos con al menos un fallo:');
for (const v of versiones) console.log(`- ${v}: ${fallan[v].length === 0 ? 'ninguno' : fallan[v].join(', ')}`);
const porTipo = new Map();
for (const l of lineas.filter((x) => x.respuesta)) {
  const tipo = casos.get(l.casoId)?.tipo ?? 'sin-tipo';
  const clave = `${tipo}|${l.version}`;
  const a = porTipo.get(clave) ?? { pasan: 0, total: 0 };
  a.total += 1;
  if (l.puntaje?.pasa === true) a.pasan += 1;
  porTipo.set(clave, a);
}
const tipos = [...new Set([...porTipo.keys()].map((k) => k.split('|')[0]))];
console.log(`\nAcierto por tipo de pregunta:\n\n| Tipo | ${versiones.join(' | ')} |\n|---|${versiones.map(() => '---:').join('|')}|`);
for (const t of tipos) console.log(`| ${t} | ${versiones.map((v) => { const a = porTipo.get(`${t}|${v}`); return a ? pct(a.pasan, a.total) : '—'; }).join(' | ')} |`);
