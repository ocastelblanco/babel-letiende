import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenInvalidoError } from '../lib/verificar-token';

const { verificarTokenMock, obtenerPorClaveMock, guardarMock } = vi.hoisted(() => ({
  verificarTokenMock: vi.fn(),
  obtenerPorClaveMock: vi.fn(),
  guardarMock: vi.fn(),
}));

vi.mock('../lib/verificar-token', async () => {
  const real = await vi.importActual<typeof import('../lib/verificar-token')>('../lib/verificar-token');
  return { ...real, verificarTokenDesdeHeader: verificarTokenMock };
});
vi.mock('../services/dynamodb', () => ({ obtenerPorClave: obtenerPorClaveMock, guardar: guardarMock }));

const { handler } = await import('./asistente-interruptor');

const evento = (body?: string) => ({ headers: { authorization: 'Bearer x' }, body }) as unknown as APIGatewayProxyEventV2;
const llamar = async (body?: string) => (await handler(evento(body), {} as never, () => undefined)) as { statusCode: number; body: string };

beforeEach(() => {
  vi.clearAllMocks();
  process.env['TABLA_USUARIOS'] = 'usuarios';
  process.env['TABLA_CONTROL'] = 'control';
  verificarTokenMock.mockResolvedValue({ email: 'admin@letiende.co' });
  obtenerPorClaveMock.mockResolvedValue({ rol: 'administrador' });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('PUT /api/asistente/interruptor', () => {
  it('401 con token inválido y no escribe', async () => {
    verificarTokenMock.mockRejectedValue(new TokenInvalidoError('x'));
    expect((await llamar('{"activo":false}')).statusCode).toBe(401);
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it('403 a un vendedor y no escribe', async () => {
    obtenerPorClaveMock.mockResolvedValue({ rol: 'vendedor' });
    expect((await llamar('{"activo":false}')).statusCode).toBe(403);
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it.each([undefined, 'no es json', '{}', '{"activo":"false"}', '{"activo":1}', 'null'])('400 con cuerpo inválido (%s)', async (cuerpo) => {
    expect((await llamar(cuerpo)).statusCode).toBe(400);
    expect(guardarMock).not.toHaveBeenCalled();
  });

  it('apaga: guarda el interruptor con quién y cuándo, más un ítem de historial con TTL', async () => {
    const r = await llamar('{"activo":false}');
    expect(r.statusCode).toBe(200);
    const cuerpo = JSON.parse(r.body);
    expect(cuerpo).toMatchObject({ activo: false, cambiadoPor: 'admin@letiende.co' });
    expect(guardarMock).toHaveBeenCalledTimes(2);
    const [tabla, item] = guardarMock.mock.calls[0];
    expect(tabla).toBe('control');
    expect(item).toMatchObject({ clave: 'interruptor', activo: false, cambiadoPor: 'admin@letiende.co', cambiadoEn: cuerpo.cambiadoEn });
    const historial = guardarMock.mock.calls[1][1];
    expect(historial.clave).toMatch(/^interruptor-evento#/);
    expect(historial.expiraEn).toBeGreaterThan(Date.now() / 1000);
  });

  it('enciende', async () => {
    expect(JSON.parse((await llamar('{"activo":true}')).body).activo).toBe(true);
    expect(guardarMock.mock.calls[0][1]).toMatchObject({ clave: 'interruptor', activo: true });
  });

  it('500 genérico si DynamoDB falla, sin detalles internos', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    guardarMock.mockRejectedValue(new Error('detalle interno'));
    const r = await llamar('{"activo":false}');
    expect(r.statusCode).toBe(500);
    expect(r.body).not.toContain('detalle interno');
  });
});
