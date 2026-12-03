import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenInvalidoError } from '../lib/verificar-token';

const { verificarTokenMock, obtenerPorClaveMock, escanearProyeccionMock, guardarMock } = vi.hoisted(() => ({
  verificarTokenMock: vi.fn(),
  obtenerPorClaveMock: vi.fn(),
  escanearProyeccionMock: vi.fn(),
  guardarMock: vi.fn(),
}));

vi.mock('../lib/verificar-token', async () => {
  const real = await vi.importActual<typeof import('../lib/verificar-token')>('../lib/verificar-token');
  return { ...real, verificarTokenDesdeHeader: verificarTokenMock };
});
vi.mock('../services/dynamodb', () => ({
  obtenerPorClave: obtenerPorClaveMock,
  escanearProyeccion: escanearProyeccionMock,
  guardar: guardarMock,
}));

const { handler } = await import('./asistente-revision');

const banderas = { sinResultados: false, bloqueado: false, sospechaInyeccion: false, tiempoAgotado: false, reintentoFinal: false, busquedaForzada: null, disponibilidadForzada: false, descartados: 0, fallosHerramientas: 0, datosNoVerificados: 0 };

function evento(metodo: 'GET' | 'PUT', body?: string, registroId?: string): APIGatewayProxyEventV2 {
  return {
    headers: { authorization: 'Bearer x' },
    requestContext: { http: { method: metodo } },
    pathParameters: registroId ? { registroId } : undefined,
    body,
  } as unknown as APIGatewayProxyEventV2;
}
const llamar = async (e: APIGatewayProxyEventV2) => (await handler(e, {} as never, () => undefined)) as { statusCode: number; body: string };

beforeEach(() => {
  vi.clearAllMocks();
  process.env['TABLA_USUARIOS'] = 'usuarios';
  process.env['TABLA_REGISTROS'] = 'registros';
  process.env['TABLA_REVISIONES'] = 'revisiones';
  process.env['TABLA_LIBROS'] = 'libros';
  verificarTokenMock.mockResolvedValue({ email: 'admin@letiende.co' });
  obtenerPorClaveMock.mockImplementation(async (tabla: string, clave: Record<string, string>) => {
    if (tabla === 'usuarios') return { rol: 'administrador' };
    if (tabla === 'libros') return { titulo: `Título ${clave['bookId']}`, autor: 'Autora' };
    if (tabla === 'registros') return { dia: '2026-12-02' };
    return undefined;
  });
  escanearProyeccionMock.mockImplementation(async (tabla: string) =>
    tabla === 'registros'
      ? [{ registroId: 'r1', creadoEn: '2026-12-02T10:00:00Z', dia: '2026-12-02', consulta: 'una novela', turnos: 1, bookIdsPropuestos: ['b1'], banderas }]
      : [],
  );
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('/api/asistente/revision', () => {
  it('401 con token inválido', async () => {
    verificarTokenMock.mockRejectedValue(new TokenInvalidoError('x'));
    expect((await llamar(evento('GET'))).statusCode).toBe(401);
  });

  it('403 a un vendedor, tanto para leer como para guardar, sin tocar registros ni escribir', async () => {
    obtenerPorClaveMock.mockResolvedValue({ rol: 'vendedor' });
    expect((await llamar(evento('GET'))).statusCode).toBe(403);
    expect((await llamar(evento('PUT', '{"veredicto":"bien"}', 'r1'))).statusCode).toBe(403);
    expect(escanearProyeccionMock).not.toHaveBeenCalled();
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it('GET devuelve la siguiente respuesta con la pregunta y los libros con título y autor', async () => {
    const cuerpo = JSON.parse((await llamar(evento('GET'))).body);
    expect(cuerpo.pendientes).toBe(1);
    expect(cuerpo.registro).toMatchObject({ registroId: 'r1', consulta: 'una novela', libros: [{ bookId: 'b1', titulo: 'Título b1', autor: 'Autora' }] });
  });

  it('GET sin pendientes devuelve registro null', async () => {
    escanearProyeccionMock.mockImplementation(async (tabla: string) =>
      tabla === 'revisiones' ? [{ registroId: 'r1', dia: '2026-12-02', veredicto: 'bien' }] : [{ registroId: 'r1', creadoEn: 'x', dia: '2026-12-02', consulta: 'q', turnos: 1, bookIdsPropuestos: [], banderas }],
    );
    expect(JSON.parse((await llamar(evento('GET'))).body)).toEqual({ pendientes: 0, revisadas: 1, registro: null });
  });

  it('PUT guarda el veredicto sin el texto de la consulta', async () => {
    const r = await llamar(evento('PUT', '{"veredicto":"inventado","nota":"  el libro no existe  "}', 'r1'));
    expect(r.statusCode).toBe(200);
    const [tabla, item] = guardarMock.mock.calls[0];
    expect(tabla).toBe('revisiones');
    expect(item).toMatchObject({ registroId: 'r1', dia: '2026-12-02', veredicto: 'inventado', nota: 'el libro no existe', revisadoPor: 'admin@letiende.co' });
    expect(JSON.stringify(item)).not.toContain('una novela');
    expect(Object.keys(item)).not.toContain('consulta');
  });

  it.each([undefined, 'no es json', '{}', '{"veredicto":"regular"}'])('PUT 400 con veredicto inválido (%s)', async (cuerpo) => {
    expect((await llamar(evento('PUT', cuerpo, 'r1'))).statusCode).toBe(400);
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it('PUT 404 si el registro ya caducó', async () => {
    obtenerPorClaveMock.mockImplementation(async (tabla: string) => (tabla === 'usuarios' ? { rol: 'administrador' } : undefined));
    expect((await llamar(evento('PUT', '{"veredicto":"bien"}', 'r9'))).statusCode).toBe(404);
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it('500 genérico sin detalles internos', async () => {
    escanearProyeccionMock.mockRejectedValue(new Error('detalle interno'));
    const r = await llamar(evento('GET'));
    expect(r.statusCode).toBe(500);
    expect(r.body).not.toContain('detalle interno');
  });
});
