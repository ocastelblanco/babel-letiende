import type { APIGatewayProxyEventV2, APIGatewayProxyHandlerV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import {
  ATRIBUTOS_CANDIDATO,
  ATRIBUTOS_REVISION,
  esVeredicto,
  normalizarNota,
  ordenarPendientes,
  type RegistroCandidato,
  type Revision,
  type RevisionResumida,
} from '../lib/revision-asistente';
import { TokenInvalidoError, verificarTokenDesdeHeader } from '../lib/verificar-token';
import { escanearProyeccion, guardar, obtenerPorClave } from '../services/dynamodb';

/**
 * Cola de revisión manual de Melquíades (Fase 8, T-0080c). Exclusivo de `administrador` (CLAUDE.md A01).
 *  - `GET /api/asistente/revision`: la siguiente respuesta por revisar (pregunta enmascarada y libros propuestos).
 *    El texto de la pregunta solo sale aquí, para el administrador; no se exporta ni se guarda en el veredicto.
 *  - `PUT /api/asistente/revision/{registroId}` con `{ veredicto, nota? }`: guarda el veredicto en una tabla aparte.
 */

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

interface LibroDelCatalogo {
  titulo?: string;
  autor?: string;
}

async function siguiente(): Promise<APIGatewayProxyResultV2> {
  const [registros, revisiones] = await Promise.all([
    escanearProyeccion<RegistroCandidato>(variable('TABLA_REGISTROS'), [...ATRIBUTOS_CANDIDATO]),
    escanearProyeccion<RevisionResumida>(variable('TABLA_REVISIONES'), [...ATRIBUTOS_REVISION]),
  ]);
  const pendientes = ordenarPendientes(registros, new Set(revisiones.map((r) => r.registroId)));
  const candidato = pendientes[0];
  if (!candidato) {
    return respuestaJson(200, { pendientes: 0, revisadas: revisiones.length, registro: null });
  }
  const tablaLibros = variable('TABLA_LIBROS');
  const libros = await Promise.all(
    (candidato.bookIdsPropuestos ?? []).map(async (bookId) => {
      const libro = await obtenerPorClave<LibroDelCatalogo>(tablaLibros, { bookId });
      return { bookId, titulo: libro?.titulo ?? null, autor: libro?.autor ?? null };
    }),
  );
  return respuestaJson(200, {
    pendientes: pendientes.length,
    revisadas: revisiones.length,
    registro: {
      registroId: candidato.registroId,
      dia: candidato.dia,
      consulta: candidato.consulta,
      turnos: candidato.turnos,
      valoracion: candidato.valoracion ?? null,
      banderas: candidato.banderas,
      libros,
    },
  });
}

async function guardarVeredicto(registroId: string, cuerpo: string | undefined, revisadoPor: string): Promise<APIGatewayProxyResultV2> {
  let datos: { veredicto?: unknown; nota?: unknown } | null = null;
  try {
    datos = JSON.parse(cuerpo ?? '') as { veredicto?: unknown; nota?: unknown } | null;
  } catch {
    datos = null;
  }
  if (!datos || !esVeredicto(datos.veredicto)) {
    return respuestaJson(400, { error: 'El veredicto debe ser «bien», «mal» o «inventado».' });
  }
  const registro = await obtenerPorClave<{ dia?: string }>(variable('TABLA_REGISTROS'), { registroId });
  if (!registro?.dia) {
    return respuestaJson(404, { error: 'Esa respuesta ya no existe (los registros caducan a los 90 días).' });
  }
  const revision: Revision = {
    registroId,
    dia: registro.dia,
    veredicto: datos.veredicto,
    nota: normalizarNota(datos.nota),
    revisadoPor,
    revisadoEn: new Date().toISOString(),
  };
  await guardar(variable('TABLA_REVISIONES'), revision);
  return respuestaJson(200, { registroId, veredicto: revision.veredicto });
}

export const handler: APIGatewayProxyHandlerV2 = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  try {
    const { email } = await verificarTokenDesdeHeader(event.headers['authorization']);
    const usuario = await obtenerPorClave<{ rol?: string }>(variable('TABLA_USUARIOS'), { email });
    if (usuario?.rol !== 'administrador') {
      return respuestaJson(403, { error: 'Este correo no está autorizado para revisar respuestas de Melquíades.' });
    }
    if (event.requestContext.http.method === 'PUT') {
      const registroId = event.pathParameters?.['registroId'];
      if (!registroId) {
        return respuestaJson(400, { error: 'Falta la respuesta a revisar.' });
      }
      return await guardarVeredicto(registroId, event.body, email);
    }
    return await siguiente();
  } catch (error) {
    if (error instanceof TokenInvalidoError) {
      return respuestaJson(401, { error: 'Sesión no válida.' });
    }
    console.error('Error en /api/asistente/revision', error instanceof Error ? error.message : 'desconocido');
    return respuestaJson(500, { error: 'No se pudo completar la revisión. Intenta de nuevo.' });
  }
};
