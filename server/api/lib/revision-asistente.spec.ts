import { describe, expect, it } from 'vitest';
import {
  MAXIMO_CARACTERES_NOTA,
  esVeredicto,
  normalizarNota,
  ordenarPendientes,
  resumirRevisiones,
  type RegistroCandidato,
} from './revision-asistente';

const banderas = { sinResultados: false, bloqueado: false, sospechaInyeccion: false, tiempoAgotado: false, reintentoFinal: false, busquedaForzada: null, disponibilidadForzada: false, descartados: 0, fallosHerramientas: 0, datosNoVerificados: 0 };
const registro = (id: string, creadoEn: string, extra: Partial<RegistroCandidato> = {}): RegistroCandidato => ({
  registroId: id, creadoEn, dia: '2026-12-02', consulta: 'una novela', turnos: 1, bookIdsPropuestos: ['b1'], banderas, ...extra,
});

describe('revisión manual', () => {
  it('solo acepta los tres veredictos', () => {
    expect(['bien', 'mal', 'inventado'].every(esVeredicto)).toBe(true);
    expect([esVeredicto('regular'), esVeredicto(1), esVeredicto(undefined)]).toEqual([false, false, false]);
  });

  it('la nota se limpia, se recorta y vacía es null', () => {
    expect(normalizarNota('  hola \n  mundo ')).toBe('hola mundo');
    expect(normalizarNota('   ')).toBeNull();
    expect(normalizarNota(5)).toBeNull();
    expect(normalizarNota('x'.repeat(1000))).toHaveLength(MAXIMO_CARACTERES_NOTA);
  });

  it('los pendientes excluyen lo revisado y lo bloqueado, y ponen primero lo valorado en negativo', () => {
    const lista = [
      registro('nuevo', '2026-12-02T10:00:00Z'),
      registro('viejo', '2026-12-01T10:00:00Z'),
      registro('negativo', '2026-12-01T09:00:00Z', { valoracion: 'negativa' }),
      registro('hecho', '2026-12-02T11:00:00Z'),
      registro('bloqueado', '2026-12-02T12:00:00Z', { banderas: { ...banderas, bloqueado: true } }),
    ];
    expect(ordenarPendientes(lista, new Set(['hecho'])).map((r) => r.registroId)).toEqual(['negativo', 'nuevo', 'viejo']);
  });

  it('un registro con libros descartados o datos no verificados pasa antes que uno limpio', () => {
    const lista = [registro('limpio', '2026-12-02T10:00:00Z'), registro('dudoso', '2026-12-01T10:00:00Z', { banderas: { ...banderas, descartados: 1 } })];
    expect(ordenarPendientes(lista, new Set())[0].registroId).toBe('dudoso');
  });

  it('el resumen cuenta por rango y calcula inventados y rechazo por cada 100 revisadas', () => {
    const revs = [
      { registroId: '1', dia: '2026-12-02', veredicto: 'bien' as const },
      { registroId: '2', dia: '2026-12-02', veredicto: 'bien' as const },
      { registroId: '3', dia: '2026-12-02', veredicto: 'mal' as const },
      { registroId: '4', dia: '2026-12-02', veredicto: 'inventado' as const },
      { registroId: '5', dia: '2026-11-01', veredicto: 'inventado' as const },
    ];
    expect(resumirRevisiones(revs, ['2026-12-02'])).toEqual({ revisadas: 4, bien: 2, mal: 1, inventado: 1, inventadosPor100: 25, rechazoPor100: 50 });
  });

  it('sin revisiones, los porcentajes son null (no cero)', () => {
    expect(resumirRevisiones([], ['2026-12-02'])).toMatchObject({ revisadas: 0, inventadosPor100: null, rechazoPor100: null });
  });
});
