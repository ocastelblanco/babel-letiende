import type { APIGatewayProxyEventV2, APIGatewayProxyHandlerV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { autoriaDeLibro, autorClave, cargarAutoriaManual, nombresDeAutoria, type FilaAutor } from '../lib/autores';
import { TokenInvalidoError, verificarTokenDesdeHeader } from '../lib/verificar-token';
import { eliminar, guardar, obtenerPorClave } from '../services/dynamodb';

/**
 * Autoría de un libro para Editar (T-0051b, ADR-019): lo que `babel-autores` sabe de quien lo escribe, y cómo el
 * personal lo corrige o lo carga a mano. Solo `vendedor` o `administrador` (A01): son datos internos que aún no se
 * muestran al público. Lo manual gana: la fila queda `manual` y ninguna corrida del script de Wikidata la pisa.
 */

interface LibroAutoria {
  bookId: string;
  autor: string;
}

function respuestaJson(statusCode: number, cuerpo: unknown): APIGatewayProxyResultV2 {
  return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) };
}

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}.`);
  }
  return valor;
}

type Contexto = { ok: true; email: string; libro: LibroAutoria } | { ok: false; respuesta: APIGatewayProxyResultV2 };

/** Token válido, rol del personal y libro existente; si algo falla devuelve la respuesta de error. */
async function validarPeticion(event: APIGatewayProxyEventV2): Promise<Contexto> {
  const { email } = await verificarTokenDesdeHeader(event.headers['authorization']);
  const usuario = await obtenerPorClave<{ rol: string }>(variable('TABLA_USUARIOS'), { email });
  if (!usuario || (usuario.rol !== 'vendedor' && usuario.rol !== 'administrador')) {
    return { ok: false, respuesta: respuestaJson(403, { error: 'Este correo no está autorizado para ver o editar la autoría de un libro.' }) };
  }
  const bookId = event.pathParameters?.['bookId'];
  if (!bookId) {
    return { ok: false, respuesta: respuestaJson(400, { error: 'Falta el bookId en la ruta.' }) };
  }
  const libro = await obtenerPorClave<LibroAutoria>(variable('TABLA_LIBROS'), { bookId });
  if (!libro) {
    return { ok: false, respuesta: respuestaJson(404, { error: 'El libro no existe.' }) };
  }
  return { ok: true, email, libro };
}

function errorDeServidor(error: unknown): APIGatewayProxyResultV2 {
  if (error instanceof TokenInvalidoError) {
    return respuestaJson(401, { error: error.message });
  }
  return respuestaJson(500, { error: 'Error interno del servidor.' });
}

function vista(libro: LibroAutoria, fila: FilaAutor | null): unknown {
  return {
    autor: libro.autor,
    nombres: nombresDeAutoria(libro.autor),
    fila,
    autoria: fila ? autoriaDeLibro(fila.personas) : null,
  };
}

const filaDe = (autor: string): Promise<FilaAutor | undefined> =>
  obtenerPorClave<FilaAutor>(variable('TABLA_AUTORES'), { autorClave: autorClave(autor) });

/** `GET /api/libros/:bookId/autoria` — la fila de su autor (o `null`: sin dato) y los nombres que contiene el campo. */
export const handlerObtener: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    const contexto = await validarPeticion(event);
    if (!contexto.ok) {
      return contexto.respuesta;
    }
    return respuestaJson(200, vista(contexto.libro, (await filaDe(contexto.libro.autor)) ?? null));
  } catch (error) {
    return errorDeServidor(error);
  }
};

/** `PUT /api/libros/:bookId/autoria` con `{ generos: (género|null)[] }` — un género por cada nombre del campo de autor. */
export const handlerGuardar: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    const contexto = await validarPeticion(event);
    if (!contexto.ok) {
      return contexto.respuesta;
    }
    let generos: unknown;
    try {
      generos = (JSON.parse(event.body ?? '') as { generos?: unknown }).generos;
    } catch {
      return respuestaJson(400, { error: 'El cuerpo debe ser JSON.' });
    }
    const resultado = cargarAutoriaManual(
      contexto.libro.autor,
      generos,
      (await filaDe(contexto.libro.autor)) ?? null,
      contexto.email,
      new Date().toISOString(),
    );
    if (resultado.tipo === 'error') {
      return respuestaJson(400, { error: resultado.motivo });
    }
    if (resultado.tipo === 'fila') {
      await guardar(variable('TABLA_AUTORES'), resultado.fila);
    }
    return respuestaJson(200, vista(contexto.libro, resultado.fila));
  } catch (error) {
    return errorDeServidor(error);
  }
};

/** `DELETE /api/libros/:bookId/autoria` — deja a su autor sin datos (por ejemplo, si Wikidata lo confundió con un homónimo). */
export const handlerQuitar: APIGatewayProxyHandlerV2 = async (event) => {
  try {
    const contexto = await validarPeticion(event);
    if (!contexto.ok) {
      return contexto.respuesta;
    }
    await eliminar(variable('TABLA_AUTORES'), { autorClave: autorClave(contexto.libro.autor) });
    return respuestaJson(200, vista(contexto.libro, null));
  } catch (error) {
    return errorDeServidor(error);
  }
};
