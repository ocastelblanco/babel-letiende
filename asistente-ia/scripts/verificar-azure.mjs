#!/usr/bin/env node
/**
 * Ejercita la clase real `ProveedorAzure` contra un despliegue de Azure, con textos sintéticos
 * (Fase 9, T-0090). Requiere `npm run build:api`, `AZURE_OPENAI_API_KEY` y `AZURE_OPENAI_ENDPOINT`
 * (entorno o `.env`).
 *
 *   node asistente-ia/scripts/verificar-azure.mjs --despliegue <nombre> [--formato-salida json_schema|json_object|ninguno]
 *        [--parametro-tokens max_completion_tokens|max_tokens] [--razonamiento] [--quitar-cercas]
 *
 * Comprueba lo que la documentación no dice por modelo: que acepte el formato de salida pedido, el ciclo de
 * herramientas, la herramienta forzada y el tope de tokens. Cada FALLA es una diferencia de capacidad que va
 * a la tabla comparativa. Solo imprime estados y cifras; nunca la clave.
 */
import { ProveedorAzure } from '../../dist-server/api/lib/azure-openai.js';
import { ErrorProveedorLlm } from '../../dist-server/api/lib/proveedor-llm.js';
import { leerVariable } from './lib-evals.mjs';

const argv = process.argv.slice(2);
const valorDe = (nombre, porDefecto) => {
  const i = argv.indexOf(`--${nombre}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : porDefecto;
};
const despliegue = valorDe('despliegue', '');
if (!despliegue) {
  console.error('Uso: node asistente-ia/scripts/verificar-azure.mjs --despliegue <nombre> [--formato-salida …] [--parametro-tokens …] [--razonamiento]');
  process.exit(1);
}

const sinEmbeddings = new Proxy({}, { get: () => () => { throw new Error('Esta verificación no usa embeddings.'); } });
const proveedor = new ProveedorAzure({
  claveApi: leerVariable('AZURE_OPENAI_API_KEY'),
  endpoint: leerVariable('AZURE_OPENAI_ENDPOINT'),
  despliegue,
  proveedorEmbeddings: { ...sinEmbeddings, modeloEmbeddings: 'no-aplica' },
  formatoSalida: valorDe('formato-salida', 'json_schema'),
  parametroMaximoTokens: valorDe('parametro-tokens', 'max_completion_tokens'),
  enviarRazonamiento: argv.includes('--razonamiento'),
  quitarCercasMarkdown: argv.includes('--quitar-cercas'),
  timeoutMs: 60_000,
  reintentosMaximos: 0,
});

let fallos = 0;
const comprobar = (condicion, descripcion) => {
  console.log(`${condicion ? 'OK   ' : 'FALLA'} ${descripcion}`);
  if (!condicion) fallos += 1;
};
/** Una prueba que lanza no detiene las demás: el error (estado y código, nunca el cuerpo) cuenta como una falla. */
async function prueba(nombre, fn) {
  try {
    await fn();
  } catch (error) {
    const detalle = error instanceof ErrorProveedorLlm ? `HTTP ${error.estadoHttp ?? '?'} ${error.codigo ?? ''}`.trim() : error.message;
    comprobar(false, `${nombre}: ${detalle}`);
  }
}

const esquema = {
  type: 'object',
  properties: {
    texto: { type: 'string' },
    recomendaciones: { type: 'array', items: { type: 'object', properties: { bookId: { type: 'string' }, motivo: { type: 'string' } }, required: ['bookId', 'motivo'] } },
    sinResultados: { type: 'boolean' },
  },
  required: ['texto', 'recomendaciones', 'sinResultados'],
};
const base = {
  instrucciones: 'Eres un asistente de prueba de una librería. Recomienda solo libros de la lista que recibas. Responde solo con el JSON pedido.',
  esquemaSalida: esquema,
  maximoTokensSalida: 1500,
};

await prueba('salida JSON', async () => {
  const g = await proveedor.generarJson({
    ...base,
    mensajes: [{ rol: 'usuario', texto: 'Busco fantasía. Lista: [{"bookId":"l0","titulo":"El señor de los anillos","categorias":["Fantasía"]},{"bookId":"l1","titulo":"Cocina colombiana tradicional","categorias":["Cocina"]}]' }],
  });
  let objeto = null;
  try { objeto = JSON.parse(g.texto); } catch { /* se reporta abajo */ }
  comprobar(objeto !== null, 'la salida es JSON válido');
  comprobar(Array.isArray(objeto?.recomendaciones) && typeof objeto?.sinResultados === 'boolean' && typeof objeto?.texto === 'string', 'respeta el esquema');
  comprobar(objeto?.recomendaciones?.[0]?.bookId === 'l0', `recomienda el libro de fantasía (bookId=${objeto?.recomendaciones?.[0]?.bookId})`);
  comprobar(g.tokensEntrada > 0 && g.tokensSalida > 0, `reporta uso (entrada ${g.tokensEntrada}, salida ${g.tokensSalida}, pensamiento ${g.tokensPensamiento})`);
  comprobar(!g.truncado && !g.bloqueado, 'no está truncada ni bloqueada');
});

await prueba('tope de tokens', async () => {
  const corta = await proveedor.generarJson({ ...base, mensajes: [{ rol: 'usuario', texto: 'Recomiéndame un libro.' }], maximoTokensSalida: 16 });
  comprobar(corta.truncado, 'un tope de tokens muy bajo se marca como truncada');
});

const herramienta = {
  nombre: 'consultar_disponibilidad',
  descripcion: 'Consulta precio y existencias de libros por su bookId.',
  parametros: { type: 'object', properties: { book_ids: { type: 'array', items: { type: 'string' } } }, required: ['book_ids'] },
};
const peticionHerramientas = {
  ...base,
  instrucciones: 'Eres el asistente de una librería. Para precios y existencias usa siempre la herramienta; nunca los inventes. Responde solo con el JSON pedido.',
  mensajes: [{ rol: 'usuario', texto: 'El libro con bookId l-9 se llama «Cien años de soledad». ¿Cuántos quedan y cuánto cuesta?' }],
  herramientas: [herramienta],
};

await prueba('ciclo de herramientas', async () => {
  const vuelta1 = await proveedor.generarJson(peticionHerramientas);
  comprobar(vuelta1.llamadas.length === 1 && vuelta1.llamadas[0].nombre === 'consultar_disponibilidad', `el modelo pide la herramienta (${vuelta1.llamadas.map((l) => l.nombre).join(',') || 'ninguna'})`);
  comprobar(Boolean(vuelta1.llamadas[0]?.id) && Array.isArray(vuelta1.llamadas[0]?.argumentos?.book_ids), 'la llamada trae id y argumentos como objeto');
  comprobar(vuelta1.pasosDelModelo.length === 1, `devuelve el mensaje del modelo para reenviarlo (${vuelta1.pasosDelModelo.length})`);
  if (!vuelta1.llamadas[0]) return;
  const vuelta2 = await proveedor.generarJson({
    ...peticionHerramientas,
    rondas: [{
      pasosDelModelo: vuelta1.pasosDelModelo,
      resultados: [{ llamadaId: vuelta1.llamadas[0].id, nombre: vuelta1.llamadas[0].nombre, contenido: JSON.stringify({ libros: [{ bookId: 'l-9', existe: true, titulo: 'Cien años de soledad', precio: 42000, existencias: 3 }] }) }],
    }],
  });
  let final = null;
  try { final = JSON.parse(vuelta2.texto); } catch { /* se reporta abajo */ }
  comprobar(vuelta2.llamadas.length === 0 && final !== null, 'con el resultado de la herramienta responde con JSON válido');
  comprobar(/42[.,]?000/.test(vuelta2.texto) && /\b3\b/.test(vuelta2.texto), 'usa el precio y las existencias que devolvió la herramienta');
});

await prueba('herramienta forzada', async () => {
  const forzada = await proveedor.generarJson({
    ...peticionHerramientas,
    mensajes: [{ rol: 'usuario', texto: 'Hola, ¿qué tal?' }],
    forzarHerramientas: ['consultar_disponibilidad'],
  });
  comprobar(forzada.llamadas.length === 1 && forzada.llamadas[0].nombre === 'consultar_disponibilidad', 'forzar una herramienta obliga a llamarla aunque el mensaje no lo pida');
});

console.log(`\nModelo: ${proveedor.modeloTexto} · formato ${valorDe('formato-salida', 'json_schema')} · ${fallos === 0 ? 'todo OK' : `${fallos} falla(s)`}`);
process.exit(fallos === 0 ? 0 : 1);
