/**
 * Piezas compartidas por los scripts de datos de autores (T-0051, ADR-019). Requiere `npm run build:api`.
 * Usan el perfil de AWS por defecto de tu máquina (us-east-1) y la etapa de `ETAPA` (por defecto `production`).
 */
import { DynamoDBClient, ScanCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { autorClave } from '../../dist-server/api/lib/autores.js';

export const ETAPA = process.env.ETAPA ?? 'production';
export const CARPETA_DATOS = 'asistente-ia/datos/autores'; // en .gitignore: nunca se versiona
export const cliente = new DynamoDBClient({ region: 'us-east-1' });

/** `Scan` paginado a mano (uno sin paginar se corta en 1.000 sin avisar), con lista blanca de campos. */
export async function escanear(tabla, campos) {
  const nombres = {};
  const proyeccion = campos.map((campo, i) => { nombres[`#c${i}`] = campo; return `#c${i}`; }).join(',');
  const filas = [];
  let clave;
  do {
    const r = await cliente.send(new ScanCommand({ TableName: `${tabla}-${ETAPA}`, ProjectionExpression: proyeccion, ExpressionAttributeNames: nombres, ExclusiveStartKey: clave }));
    filas.push(...(r.Items ?? []).map((i) => unmarshall(i)));
    clave = r.LastEvaluatedKey;
  } while (clave);
  return filas;
}

/** Autores distintos del inventario: por clave normalizada, con la cadena más frecuente, cuántos libros tiene y hasta 4 títulos. */
export function autoresDeLibros(libros) {
  const porClave = new Map();
  for (const { autor, titulo } of libros) {
    const texto = (autor ?? '').trim();
    if (!texto) continue;
    const clave = autorClave(texto);
    if (!clave) continue;
    const e = porClave.get(clave) ?? { autorClave: clave, libros: 0, cadenas: new Map(), titulos: [] };
    e.libros += 1;
    if (titulo && e.titulos.length < 4 && !e.titulos.includes(titulo)) e.titulos.push(titulo);
    e.cadenas.set(texto, (e.cadenas.get(texto) ?? 0) + 1);
    porClave.set(clave, e);
  }
  return [...porClave.values()].map((e) => ({ autorClave: e.autorClave, libros: e.libros, autor: [...e.cadenas.entries()].sort((a, b) => b[1] - a[1])[0][0], titulos: e.titulos }));
}

export function argumentos(argv, { conValor = [], banderas = [] }) {
  const o = {};
  for (let i = 0; i < argv.length; i += 1) {
    const nombre = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--')) throw new Error(`Argumento inesperado: ${argv[i]}`);
    if (banderas.includes(nombre)) o[nombre] = true;
    else if (conValor.includes(nombre)) {
      if (argv[i + 1] === undefined) throw new Error(`Falta el valor de ${argv[i]}`);
      o[nombre] = argv[++i];
    } else throw new Error(`Opción desconocida: ${argv[i]}`);
  }
  return o;
}
