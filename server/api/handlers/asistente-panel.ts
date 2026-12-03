import type { APIGatewayProxyHandlerV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { limitesDelEntorno } from '../lib/control-asistente';
import {
  ATRIBUTOS_PANEL,
  calcularPanel,
  diasDelRango,
  leerRango,
  type Panel,
  type RegistroParaPanel,
} from '../lib/panel-asistente';
import { ATRIBUTOS_REVISION, resumirRevisiones, type ResumenRevision, type RevisionResumida } from '../lib/revision-asistente';
import { TokenInvalidoError, verificarTokenDesdeHeader } from '../lib/verificar-token';
import { escanearProyeccion, obtenerPorClave } from '../services/dynamodb';

/**
 * `GET /api/asistente/panel?dias=7|30` (Fase 8, T-0080a): cifras de operación de Melquíades para el administrador.
 * Solo lectura: no escribe nada ni toca `/api/asistente`. Lee `babel-asistente-registros` SIN el texto de las
 * consultas (proyección explícita) y, de `babel-asistente-control`, el gasto de cada día y el interruptor.
 * Exclusivo de `administrador` (CLAUDE.md A01): el rol sale de `babel-usuarios`, nunca del cliente.
 */

interface RespuestaPanel extends Panel {
  /** Resultado de la revisión manual de respuestas dentro del rango (T-0080c). */
  revision: ResumenRevision;
  /** Estado de operación hoy. */
  estado: {
    activoEnEntorno: boolean;
    acceso: 'personal' | 'publico';
    interruptorEncendido: boolean;
    /** Último cambio del interruptor desde el panel; `null` si nunca se ha cambiado ahí. */
    interruptorCambiadoPor: string | null;
    interruptorCambiadoEn: string | null;
    topeDiarioMicroUsd: number;
    mensajesPorVisitanteDia: number;
  };
}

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

interface Usuario {
  rol?: string;
}

async function esAdministrador(encabezado: string | undefined): Promise<boolean> {
  const { email } = await verificarTokenDesdeHeader(encabezado);
  const usuario = await obtenerPorClave<Usuario>(variable('TABLA_USUARIOS'), { email });
  return usuario?.rol === 'administrador';
}

export const handler: APIGatewayProxyHandlerV2 = async (event): Promise<APIGatewayProxyResultV2> => {
  try {
    if (!(await esAdministrador(event.headers['authorization']))) {
      return respuestaJson(403, { error: 'Este correo no está autorizado para ver el panel de Melquíades.' });
    }

    const ahoraMs = Date.now();
    const dias = leerRango(event.queryStringParameters?.['dias']);
    const tablaControl = variable('TABLA_CONTROL');

    const [registros, revisiones, gastos, interruptor] = await Promise.all([
      escanearProyeccion<RegistroParaPanel>(variable('TABLA_REGISTROS'), [...ATRIBUTOS_PANEL]),
      escanearProyeccion<RevisionResumida>(variable('TABLA_REVISIONES'), [...ATRIBUTOS_REVISION]),
      Promise.all(
        diasDelRango(ahoraMs, dias).map(async (dia) => {
          const item = await obtenerPorClave<{ microUsd?: number }>(tablaControl, { clave: `gasto#${dia}` });
          return [dia, typeof item?.microUsd === 'number' ? item.microUsd : null] as const;
        }),
      ),
      obtenerPorClave<{ activo?: boolean; cambiadoPor?: string; cambiadoEn?: string }>(tablaControl, { clave: 'interruptor' }),
    ]);

    const limites = limitesDelEntorno();
    const cuerpo: RespuestaPanel = {
      ...calcularPanel(registros, Object.fromEntries(gastos), ahoraMs, dias),
      revision: resumirRevisiones(revisiones, diasDelRango(ahoraMs, dias)),
      estado: {
        activoEnEntorno: process.env['ASISTENTE_ACTIVO'] === 'true',
        acceso: process.env['ASISTENTE_ACCESO'] === 'publico' ? 'publico' : 'personal',
        interruptorEncendido: interruptor?.activo !== false,
        interruptorCambiadoPor: interruptor?.cambiadoPor ?? null,
        interruptorCambiadoEn: interruptor?.cambiadoEn ?? null,
        topeDiarioMicroUsd: limites.topeDiarioMicroUsd,
        mensajesPorVisitanteDia: limites.mensajesPorVisitanteDia,
      },
    };
    return respuestaJson(200, cuerpo);
  } catch (error) {
    if (error instanceof TokenInvalidoError) {
      return respuestaJson(401, { error: 'Sesión no válida.' });
    }
    console.error('Error en GET /api/asistente/panel', error instanceof Error ? error.message : 'desconocido');
    return respuestaJson(500, { error: 'No se pudo cargar el panel. Intenta de nuevo.' });
  }
};
