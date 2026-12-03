import { randomUUID } from 'node:crypto';
import type { APIGatewayProxyHandlerV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { TokenInvalidoError, verificarTokenDesdeHeader } from '../lib/verificar-token';
import { guardar, obtenerPorClave } from '../services/dynamodb';

/**
 * `PUT /api/asistente/interruptor` con `{ "activo": boolean }` (Fase 8, T-0080b): enciende o apaga a Melquíades
 * sin desplegar. Exclusivo de `administrador` (CLAUDE.md A01): el rol sale de `babel-usuarios`, nunca del cliente.
 * Deja constancia de quién y cuándo: en el ítem `interruptor` (último cambio) y en un ítem de historial
 * `interruptor-evento#<fecha>#<id>` que caduca al año (TTL `expiraEn`).
 */

const DIAS_DE_HISTORIAL = 365;

function respuestaJson(statusCode: number, cuerpo: unknown): APIGatewayProxyResultV2 {
  return { statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(cuerpo) };
}

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}.`);
  }
  return valor;
}

function leerActivo(cuerpo: string | undefined): boolean | null {
  try {
    const datos: unknown = JSON.parse(cuerpo ?? '');
    const activo = (datos as { activo?: unknown } | null)?.activo;
    return typeof activo === 'boolean' ? activo : null;
  } catch {
    return null;
  }
}

export const handler: APIGatewayProxyHandlerV2 = async (event): Promise<APIGatewayProxyResultV2> => {
  try {
    const { email } = await verificarTokenDesdeHeader(event.headers['authorization']);
    const usuario = await obtenerPorClave<{ rol?: string }>(variable('TABLA_USUARIOS'), { email });
    if (usuario?.rol !== 'administrador') {
      return respuestaJson(403, { error: 'Este correo no está autorizado para cambiar el interruptor de Melquíades.' });
    }

    const activo = leerActivo(event.body);
    if (activo === null) {
      return respuestaJson(400, { error: 'Envía { "activo": true } o { "activo": false }.' });
    }

    const ahora = new Date();
    const cambiadoEn = ahora.toISOString();
    const tablaControl = variable('TABLA_CONTROL');
    await guardar(tablaControl, { clave: 'interruptor', activo, cambiadoPor: email, cambiadoEn });
    await guardar(tablaControl, {
      clave: `interruptor-evento#${cambiadoEn}#${randomUUID()}`,
      activo,
      cambiadoPor: email,
      cambiadoEn,
      expiraEn: Math.floor(ahora.getTime() / 1000) + DIAS_DE_HISTORIAL * 86_400,
    });
    console.log(JSON.stringify({ evento: 'interruptor-asistente', activo, cambiadoPor: email, cambiadoEn }));
    return respuestaJson(200, { activo, cambiadoPor: email, cambiadoEn });
  } catch (error) {
    if (error instanceof TokenInvalidoError) {
      return respuestaJson(401, { error: 'Sesión no válida.' });
    }
    console.error('Error en PUT /api/asistente/interruptor', error instanceof Error ? error.message : 'desconocido');
    return respuestaJson(500, { error: 'No se pudo cambiar el interruptor. Intenta de nuevo.' });
  }
};
