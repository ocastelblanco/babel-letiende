#!/usr/bin/env node
/**
 * Página local para revisar la identidad de los autores (T-0051a, ADR-019). Reemplaza la edición de `revision.csv` a mano:
 * muestra cada autor con sus candidatos de Wikidata (descripción, años, país, enlace) y los títulos de sus libros, y cada
 * decisión se elige con una tecla y se guarda al instante en `revision.csv`. No toca AWS ni escribe en ningún otro archivo.
 *
 *   node asistente-ia/scripts/revisar-autores.mjs              # abre http://127.0.0.1:4780
 *   node asistente-ia/scripts/revisar-autores.mjs --puerto 5000
 *
 * Seguridad: solo escucha en 127.0.0.1, rechaza peticiones cuyo `Host` no sea local (anti DNS-rebinding) y exige en cada
 * escritura un token que solo recibe la página que sirve este mismo proceso. Cada decisión se valida con la misma
 * función que usa el importador (`aplicarDecision`), así que no puede quedar en el CSV una decisión que luego falle.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { escribirCsv, leerCsv } from '../../dist-server/api/lib/autores.js';
import { aplicarDecision, confianzaDe, evaluarParte } from '../../dist-server/api/lib/autores-propuesta.js';
import { argumentos, CARPETA_DATOS } from './lib-autores.mjs';

const args = argumentos(process.argv.slice(2), { conValor: ['puerto'], banderas: [] });
const PUERTO = Number(args.puerto ?? 4780);
const RUTA_PROPUESTA = join(CARPETA_DATOS, 'propuesta.json');
const RUTA_REVISION = join(CARPETA_DATOS, 'revision.csv');
const PAGINA = readFileSync(new URL('./revisar-autores.html', import.meta.url), 'utf8');
const TOKEN = randomBytes(16).toString('hex');
const ORDEN = { baja: 0, media: 1, varios: 2, ninguna: 3, alta: 4 };

if (!existsSync(RUTA_PROPUESTA) || !existsSync(RUTA_REVISION)) {
  console.error(`Falta ${RUTA_PROPUESTA} o ${RUTA_REVISION}: corre antes proponer-autores.mjs.`);
  process.exit(2);
}
// La propuesta se vuelve a leer sola si `proponer-autores.mjs` la regenera mientras la página está abierta.
let propuestas = [];
let porClave = new Map();
let versionPropuesta = 0;
function cargarPropuesta() {
  const version = statSync(RUTA_PROPUESTA).mtimeMs;
  if (version === versionPropuesta) return;
  propuestas = JSON.parse(readFileSync(RUTA_PROPUESTA, 'utf8'));
  porClave = new Map(propuestas.map((p) => [p.autorClave, p]));
  versionPropuesta = version;
}
cargarPropuesta();

const leerDecisiones = () => new Map(leerCsv(readFileSync(RUTA_REVISION, 'utf8')).map((f) => [f.autorClave, f.decision?.trim() ?? '']));

const MUESTRA_POR_GRUPO = 25;
const huella = (clave) => createHash('sha1').update(clave).digest('hex');

/**
 * Verificación de la confianza alta: lo que se aprueba en bloque merece un vistazo donde el riesgo es mayor. Dos grupos,
 * 25 filas al azar de cada uno (siempre las mismas, por huella de la clave): las que tienen homónimos (se eligió al único
 * escritor) y las que solo coinciden sin tildes (se encontraron por la búsqueda tolerante, no por el nombre exacto).
 */
function muestraDeAlta() {
  const alta = propuestas.filter((p) => confianzaDe(p) === 'alta');
  const grupos = [
    alta.filter((p) => p.partes[0].candidatos.length > 1),
    alta.filter((p) => p.partes[0].candidatos.length === 1 && p.partes[0].candidatos[0].coincidencia === 'sin-tildes'),
  ];
  return new Set(grupos.flatMap((g) => g.sort((a, b) => huella(a.autorClave).localeCompare(huella(b.autorClave))).slice(0, MUESTRA_POR_GRUPO).map((p) => p.autorClave)));
}

/** Lo que hay que revisar: todo lo que no es de confianza alta, ordenado por libros y por qué tan dudoso es; más la muestra de alta. */
function datos() {
  cargarPropuesta();
  const decisiones = leerDecisiones();
  const muestra = muestraDeAlta();
  // Decisiones que el importador rechazaría hoy (la propuesta cambió, o se tomaron antes de que la gramática las aceptara).
  const errores = new Map();
  for (const p of propuestas) {
    const decision = decisiones.get(p.autorClave);
    if (!decision) continue;
    const r = aplicarDecision(p, decision, { aprobarAlta: false, revisadoPor: 'revision-local@invalido.test', ahora: new Date().toISOString() });
    if (r.tipo === 'error') errores.set(p.autorClave, r.motivo);
  }
  const filas = propuestas
    .map((p) => ({ p, confianza: confianzaDe(p) }))
    .filter(({ p, confianza }) => confianza !== 'alta' || muestra.has(p.autorClave) || errores.has(p.autorClave))
    .map(({ p, confianza }) => ({
      error: errores.get(p.autorClave) ?? null,
      autorClave: p.autorClave,
      autor: p.autor,
      libros: p.libros,
      titulos: p.titulos ?? [],
      confianza,
      // Regla de parada: lo que tiene candidato, y lo que tiene 2 o más libros. El resto se queda sin dato.
      enRegla: confianza !== 'alta' && (confianza === 'media' || confianza === 'baja' || p.libros >= 2),
      enMuestra: confianza === 'alta',
      partes: p.partes,
      propuesto: p.partes.map((parte) => evaluarParte(parte).porDefecto?.qid ?? null),
      decision: decisiones.get(p.autorClave) ?? '',
    }))
    .sort((a, b) => b.libros - a.libros || ORDEN[a.confianza] - ORDEN[b.confianza] || a.autor.localeCompare(b.autor));
  return { filas };
}

function guardarDecision(autorClave, decision) {
  cargarPropuesta();
  const p = porClave.get(autorClave);
  if (!p) return { estado: 404, cuerpo: { error: 'Ese autor no está en la propuesta.' } };
  if (typeof decision !== 'string' || decision.length > 200) return { estado: 400, cuerpo: { error: 'Decisión inválida.' } };
  const texto = decision.trim();
  if (texto !== '') {
    const r = aplicarDecision(p, texto, { aprobarAlta: false, revisadoPor: 'revision-local@invalido.test', ahora: new Date().toISOString() });
    if (r.tipo === 'error') return { estado: 400, cuerpo: { error: r.motivo } };
  }
  const filas = leerCsv(readFileSync(RUTA_REVISION, 'utf8'));
  const fila = filas.find((f) => f.autorClave === autorClave);
  if (!fila) return { estado: 404, cuerpo: { error: 'Ese autor no está en revision.csv.' } };
  fila.decision = texto;
  const temporal = `${RUTA_REVISION}.tmp`;
  writeFileSync(temporal, escribirCsv(Object.keys(filas[0]), filas));
  renameSync(temporal, RUTA_REVISION);
  return { estado: 200, cuerpo: { ok: true } };
}

const servidor = createServer((req, res) => {
  const enviar = (estado, cuerpo, tipo = 'application/json; charset=utf-8') => {
    res.writeHead(estado, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'" });
    res.end(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo));
  };
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host ?? '')) return enviar(403, { error: 'Host no permitido.' });
  try {
    if (req.method === 'GET' && req.url === '/') return enviar(200, PAGINA.replace('__TOKEN__', TOKEN), 'text/html; charset=utf-8');
    if (req.method === 'GET' && req.url === '/api/datos') return enviar(200, datos());
    if (req.method === 'POST' && req.url === '/api/decision') {
      if (req.headers['x-token'] !== TOKEN) return enviar(403, { error: 'Token inválido: recarga la página.' });
      let cuerpo = '';
      req.on('data', (c) => { cuerpo += c; if (cuerpo.length > 5000) req.destroy(); });
      req.on('end', () => {
        try {
          const { autorClave, decision } = JSON.parse(cuerpo);
          const r = guardarDecision(autorClave, decision);
          enviar(r.estado, r.cuerpo);
        } catch {
          enviar(400, { error: 'Petición inválida.' });
        }
      });
      return undefined;
    }
    return enviar(404, { error: 'No existe.' });
  } catch (error) {
    console.error(error);
    return enviar(500, { error: 'Error interno.' });
  }
});
servidor.listen(PUERTO, '127.0.0.1', () => {
  const { filas } = datos();
  const enRegla = filas.filter((f) => f.enRegla);
  console.log(`Revisión de autores en http://127.0.0.1:${PUERTO}`);
  console.log(`En la regla de parada: ${enRegla.length} (${enRegla.filter((f) => !f.decision).length} sin decidir). Fuera de ella: ${filas.length - enRegla.length}.`);
  console.log('Ctrl+C para terminar. Cada decisión se guarda al instante en revision.csv.');
});
