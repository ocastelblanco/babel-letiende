import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenInvalidoError } from '../lib/verificar-token';

const { verificarMock, obtenerMock, guardarMock, eliminarMock } = vi.hoisted(() => ({
  verificarMock: vi.fn(),
  obtenerMock: vi.fn(),
  guardarMock: vi.fn(),
  eliminarMock: vi.fn(),
}));

vi.mock('../lib/verificar-token', async () => ({
  ...(await vi.importActual<typeof import('../lib/verificar-token')>('../lib/verificar-token')),
  verificarTokenDesdeHeader: verificarMock,
}));
vi.mock('../services/dynamodb', () => ({ obtenerPorClave: obtenerMock, guardar: guardarMock, eliminar: eliminarMock }));

const { handlerObtener, handlerGuardar, handlerQuitar } = await import('./autores');

const evento = (cuerpo?: unknown, bookId: string | undefined = 'libro-1'): APIGatewayProxyEventV2 =>
  ({
    headers: { authorization: 'Bearer t' },
    pathParameters: bookId ? { bookId } : undefined,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  }) as unknown as APIGatewayProxyEventV2;

const llamar = (h: typeof handlerObtener, e: APIGatewayProxyEventV2) => h(e, {} as never, {} as never);

const filaWikidata = {
  autorClave: 'chico buarque',
  autor: 'Chico Buarque',
  personas: [{ qid: 'Q1', nombre: 'Chico Buarque', genero: 'hombre', nacionalidades: [], paisNacimiento: null, nacimiento: 1944, muerte: null, lenguas: [] }],
  fuente: 'wikidata',
  revisadoPor: 'oliver@letiende.co',
  revisadoEn: '2026-11-30T10:00:00.000Z',
  consultadoEn: '2026-11-29T10:00:00.000Z',
};

/** Usuarios, libros y autores: se responde según la tabla pedida. */
function datos(opciones: { rol?: string | null; libro?: object | null; fila?: object | null }) {
  obtenerMock.mockImplementation(async (tabla: string) => {
    if (tabla === 'usuarios-t') return opciones.rol === null ? undefined : { rol: opciones.rol ?? 'vendedor' };
    if (tabla === 'libros-t') return opciones.libro === null ? undefined : (opciones.libro ?? { bookId: 'libro-1', autor: 'Chico Buarque' });
    return opciones.fila ?? undefined;
  });
}

describe('autoría de un libro (T-0051b)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env['TABLA_USUARIOS'] = 'usuarios-t';
    process.env['TABLA_LIBROS'] = 'libros-t';
    process.env['TABLA_AUTORES'] = 'autores-t';
    verificarMock.mockResolvedValue({ email: 'ana@letiende.co', uid: 'u1' });
  });

  it.each([
    ['GET', handlerObtener],
    ['PUT', handlerGuardar],
    ['DELETE', handlerQuitar],
  ])('%s responde 401 sin token válido', async (_m, handler) => {
    verificarMock.mockRejectedValue(new TokenInvalidoError('Falta el header.'));
    expect(await llamar(handler, evento({ generos: ['hombre'] }))).toMatchObject({ statusCode: 401 });
    expect(obtenerMock).not.toHaveBeenCalled();
  });

  it.each([
    ['GET', handlerObtener],
    ['PUT', handlerGuardar],
    ['DELETE', handlerQuitar],
  ])('%s responde 403 si el correo no tiene rol del personal', async (_m, handler) => {
    datos({ rol: null });
    expect(await llamar(handler, evento({ generos: ['hombre'] }))).toMatchObject({ statusCode: 403 });
    expect(guardarMock).not.toHaveBeenCalled();
    expect(eliminarMock).not.toHaveBeenCalled();
  });

  it('responde 404 si el libro no existe', async () => {
    datos({ libro: null });
    expect(await llamar(handlerObtener, evento())).toMatchObject({ statusCode: 404 });
  });

  it('GET devuelve la fila de su autor, con su autoría', async () => {
    datos({ fila: filaWikidata });
    const r = (await llamar(handlerObtener, evento())) as { statusCode: number; body: string };
    expect(r.statusCode).toBe(200);
    expect(JSON.parse(r.body)).toMatchObject({ autor: 'Chico Buarque', nombres: ['Chico Buarque'], autoria: 'hombre', fila: { fuente: 'wikidata' } });
    expect(obtenerMock).toHaveBeenCalledWith('autores-t', { autorClave: 'chico buarque' });
  });

  it('GET sin fila devuelve fila null y autoría null (sin dato, no se presume)', async () => {
    datos({});
    const r = (await llamar(handlerObtener, evento())) as { body: string };
    expect(JSON.parse(r.body)).toMatchObject({ fila: null, autoria: null });
  });

  it('PUT guarda una fila manual firmada por quien la carga', async () => {
    datos({ libro: { bookId: 'libro-1', autor: 'Juana Pérez' } });
    const r = (await llamar(handlerGuardar, evento({ generos: ['mujer'] }))) as { statusCode: number; body: string };
    expect(r.statusCode).toBe(200);
    expect(guardarMock).toHaveBeenCalledWith('autores-t', expect.objectContaining({ autorClave: 'juana perez', fuente: 'manual', revisadoPor: 'ana@letiende.co' }));
    expect(JSON.parse(r.body)).toMatchObject({ autoria: 'mujer' });
  });

  it('PUT usa el nombre del libro del servidor, no uno enviado por el cliente', async () => {
    datos({ libro: { bookId: 'libro-1', autor: 'Juana Pérez' } });
    await llamar(handlerGuardar, evento({ generos: ['mujer'], autor: 'Otro Autor', personas: [{ nombre: 'X' }] }));
    expect(guardarMock).toHaveBeenCalledWith('autores-t', expect.objectContaining({ autor: 'Juana Pérez' }));
  });

  it('PUT con el mismo género no escribe nada', async () => {
    datos({ fila: filaWikidata });
    expect(await llamar(handlerGuardar, evento({ generos: ['hombre'] }))).toMatchObject({ statusCode: 200 });
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it('PUT rechaza géneros inválidos y cuerpos que no son JSON', async () => {
    datos({});
    expect(await llamar(handlerGuardar, evento({ generos: ['femenino'] }))).toMatchObject({ statusCode: 400 });
    const malo = { ...evento(), body: '{no es json' } as unknown as APIGatewayProxyEventV2;
    expect(await llamar(handlerGuardar, malo)).toMatchObject({ statusCode: 400 });
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it('DELETE borra la fila de su autor y responde sin datos', async () => {
    datos({ fila: filaWikidata });
    const r = (await llamar(handlerQuitar, evento())) as { statusCode: number; body: string };
    expect(r.statusCode).toBe(200);
    expect(eliminarMock).toHaveBeenCalledWith('autores-t', { autorClave: 'chico buarque' });
    expect(JSON.parse(r.body)).toMatchObject({ fila: null, autoria: null });
  });
});
