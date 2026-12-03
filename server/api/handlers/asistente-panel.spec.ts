import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenInvalidoError } from '../lib/verificar-token';

const { verificarTokenMock, obtenerPorClaveMock, escanearProyeccionMock } = vi.hoisted(() => ({
  verificarTokenMock: vi.fn(),
  obtenerPorClaveMock: vi.fn(),
  escanearProyeccionMock: vi.fn(),
}));

vi.mock('../lib/verificar-token', async () => {
  const real = await vi.importActual<typeof import('../lib/verificar-token')>('../lib/verificar-token');
  return { ...real, verificarTokenDesdeHeader: verificarTokenMock };
});
vi.mock('../services/dynamodb', () => ({
  obtenerPorClave: obtenerPorClaveMock,
  escanearProyeccion: escanearProyeccionMock,
}));

const { handler } = await import('./asistente-panel');

function evento(consulta?: Record<string, string>): APIGatewayProxyEventV2 {
  return { headers: { authorization: 'Bearer x' }, queryStringParameters: consulta } as unknown as APIGatewayProxyEventV2;
}

const respuesta = (r: unknown) => r as { statusCode: number; body: string };

beforeEach(() => {
  vi.clearAllMocks();
  process.env['TABLA_USUARIOS'] = 'usuarios';
  process.env['TABLA_CONTROL'] = 'control';
  process.env['TABLA_REGISTROS'] = 'registros';
  process.env['TABLA_REVISIONES'] = 'revisiones';
  process.env['ASISTENTE_ACTIVO'] = 'true';
  process.env['ASISTENTE_ACCESO'] = 'publico';
  process.env['ASISTENTE_TOPE_DIARIO_USD'] = '3';
  verificarTokenMock.mockResolvedValue({ email: 'admin@letiende.co' });
  escanearProyeccionMock.mockResolvedValue([]);
  obtenerPorClaveMock.mockImplementation(async (tabla: string) =>
    tabla === 'usuarios' ? { rol: 'administrador' } : undefined,
  );
});

describe('GET /api/asistente/panel', () => {
  it('responde 401 con token inválido', async () => {
    verificarTokenMock.mockRejectedValue(new TokenInvalidoError('x'));
    expect(respuesta(await handler(evento(), {} as never, () => undefined)).statusCode).toBe(401);
  });

  it('responde 403 a un vendedor y no lee registros', async () => {
    obtenerPorClaveMock.mockResolvedValue({ rol: 'vendedor' });
    expect(respuesta(await handler(evento(), {} as never, () => undefined)).statusCode).toBe(403);
    expect(escanearProyeccionMock).not.toHaveBeenCalled();
  });

  it('responde 403 si el correo no existe en babel-usuarios', async () => {
    obtenerPorClaveMock.mockResolvedValue(undefined);
    expect(respuesta(await handler(evento(), {} as never, () => undefined)).statusCode).toBe(403);
  });

  it('al administrador le devuelve el panel, el estado y pide los registros sin la consulta', async () => {
    const r = respuesta(await handler(evento({ dias: '30' }), {} as never, () => undefined));
    expect(r.statusCode).toBe(200);
    const cuerpo = JSON.parse(r.body);
    expect(cuerpo.dias).toBe(30);
    expect(cuerpo.porDia).toHaveLength(30);
    expect(cuerpo.estado).toMatchObject({
      activoEnEntorno: true,
      acceso: 'publico',
      interruptorEncendido: true,
      topeDiarioMicroUsd: 3_000_000,
    });
    const atributos = escanearProyeccionMock.mock.calls[0][1] as string[];
    expect(atributos).not.toContain('consulta');
    expect(atributos).not.toContain('registroId');
  });

  it('refleja el interruptor apagado y el gasto del día', async () => {
    obtenerPorClaveMock.mockImplementation(async (tabla: string, clave: { email?: string; clave?: string }) => {
      if (tabla === 'usuarios') return { rol: 'administrador' };
      if (clave.clave === 'interruptor') return { activo: false, cambiadoPor: 'admin@letiende.co', cambiadoEn: '2026-12-02T20:00:00.000Z' };
      if (clave.clave?.startsWith('gasto#')) return { microUsd: 1234 };
      return undefined;
    });
    const cuerpo = JSON.parse(respuesta(await handler(evento(), {} as never, () => undefined)).body);
    expect(cuerpo.estado.interruptorEncendido).toBe(false);
    expect(cuerpo.estado.interruptorCambiadoPor).toBe('admin@letiende.co');
    expect(cuerpo.estado.interruptorCambiadoEn).toBe('2026-12-02T20:00:00.000Z');
    expect(cuerpo.porDia[cuerpo.porDia.length - 1].gastoControlMicroUsd).toBe(1234);
  });

  it('un fallo interno responde 500 genérico, sin detalles', async () => {
    escanearProyeccionMock.mockRejectedValue(new Error('detalle interno secreto'));
    const r = respuesta(await handler(evento(), {} as never, () => undefined));
    expect(r.statusCode).toBe(500);
    expect(r.body).not.toContain('secreto');
  });

  it('incluye el resumen de la revisión manual del rango, leyendo solo día y veredicto', async () => {
    const hoy = new Date().toISOString().slice(0, 10);
    escanearProyeccionMock.mockImplementation(async (tabla: string) =>
      tabla === 'revisiones'
        ? [
            { registroId: 'a', dia: hoy, veredicto: 'bien' },
            { registroId: 'b', dia: hoy, veredicto: 'inventado' },
          ]
        : [],
    );
    const cuerpo = JSON.parse(respuesta(await handler(evento(), {} as never, () => undefined)).body);
    expect(cuerpo.revision.revisadas).toBeGreaterThanOrEqual(0);
    const llamadaRevisiones = escanearProyeccionMock.mock.calls.find((c) => c[0] === 'revisiones');
    expect(llamadaRevisiones?.[1]).toEqual(['registroId', 'dia', 'veredicto']);
    expect(cuerpo.revision).toHaveProperty('inventadosPor100');
  });
});
