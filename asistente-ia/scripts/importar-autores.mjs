#!/usr/bin/env node
/**
 * Importa a `babel-autores` lo que una persona aprobó (T-0051a, ADR-019). Por defecto NO escribe nada: muestra qué haría.
 *
 *   node asistente-ia/scripts/importar-autores.mjs --revisor oliver@letiende.co                     # simulacro
 *   node asistente-ia/scripts/importar-autores.mjs --revisor oliver@letiende.co --aprobar-alta      # incluye la confianza alta
 *   node asistente-ia/scripts/importar-autores.mjs --revisor oliver@letiende.co --aplicar           # escribe de verdad
 *
 * Lee `asistente-ia/datos/autores/propuesta.json` y la columna `decision` de `revision.csv` (ok, no, qid:Q…, manual:género).
 * Un candidato nunca se guarda sin decisión; `--aprobar-alta` es la única excepción y se usa después de revisar una muestra.
 * Una fila `manual` ya guardada NO la pisa una propuesta de Wikidata. Cada fila pasa por `motivoDeFilaInvalida` antes de escribirse.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import { leerCsv, motivoDeFilaInvalida } from '../../dist-server/api/lib/autores.js';
import { aplicarDecision } from '../../dist-server/api/lib/autores-propuesta.js';
import { argumentos, CARPETA_DATOS, cliente, ETAPA } from './lib-autores.mjs';

const args = argumentos(process.argv.slice(2), { conValor: ['revisor'], banderas: ['aprobar-alta', 'aplicar'] });
if (!args.revisor || !/^[^\s@]+@[^\s@]+$/.test(args.revisor)) {
  console.error('Falta --revisor con tu correo: queda en cada fila (revisadoPor).');
  process.exit(2);
}
const propuestas = JSON.parse(readFileSync(join(CARPETA_DATOS, 'propuesta.json'), 'utf8'));
const decisiones = new Map(leerCsv(readFileSync(join(CARPETA_DATOS, 'revision.csv'), 'utf8')).map((f) => [f.autorClave, f.decision]));
const opciones = { aprobarAlta: Boolean(args['aprobar-alta']), revisadoPor: args.revisor, ahora: new Date().toISOString() };

const filas = [];
const omitidos = {};
const errores = [];
for (const p of propuestas) {
  const r = aplicarDecision(p, decisiones.get(p.autorClave) ?? '', opciones);
  if (r.tipo === 'omitir') omitidos[r.motivo] = (omitidos[r.motivo] ?? 0) + 1;
  else if (r.tipo === 'error') errores.push(`${p.autor}: ${r.motivo}`);
  else {
    const motivo = motivoDeFilaInvalida(r.fila);
    if (motivo) errores.push(`${p.autor}: ${motivo}`);
    else filas.push(r.fila);
  }
}
const huerfanas = [...decisiones.keys()].filter((k) => !propuestas.some((p) => p.autorClave === k));
console.log(`Etapa ${ETAPA}. Propuestas: ${propuestas.length}. A escribir: ${filas.length} (${filas.filter((f) => f.fuente === 'manual').length} manuales). Omitidas: ${JSON.stringify(omitidos)}. Errores: ${errores.length}.`);
if (huerfanas.length) console.log(`Filas del CSV que no están en la propuesta (se ignoran): ${huerfanas.length}.`);
for (const e of errores) console.error(`  ERROR ${e}`);
if (errores.length > 0) {
  console.error('\nCorrige los errores en revision.csv y vuelve a correr: no se escribe nada con errores pendientes.');
  process.exit(1);
}
if (!args.aplicar) {
  console.log('\nSimulacro: no se escribió nada. Agrega --aplicar para escribir.');
  process.exit(0);
}
let escritas = 0;
let respetadas = 0;
for (const fila of filas) {
  try {
    await cliente.send(new PutItemCommand({
      TableName: `babel-autores-${ETAPA}`,
      Item: marshall(fila, { removeUndefinedValues: true }),
      // Una carga manual existente no la pisa una propuesta de Wikidata (una carga manual nueva sí pisa cualquier cosa).
      ...(fila.fuente === 'manual'
        ? {}
        : { ConditionExpression: 'attribute_not_exists(autorClave) OR #f <> :manual', ExpressionAttributeNames: { '#f': 'fuente' }, ExpressionAttributeValues: marshall({ ':manual': 'manual' }) }),
    }));
    escritas += 1;
  } catch (error) {
    if (error.name !== 'ConditionalCheckFailedException') throw error;
    respetadas += 1;
  }
}
console.log(`Escritas: ${escritas}. Respetadas (ya había una carga manual): ${respetadas}.`);
