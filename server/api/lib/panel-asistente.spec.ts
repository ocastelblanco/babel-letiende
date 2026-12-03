import { describe, expect, it } from 'vitest';
import { calcularPanel, diasDelRango, leerRango, percentil, type RegistroParaPanel } from './panel-asistente';

const AHORA = Date.parse('2026-12-02T20:00:00Z'); // 15:00 en Bogotá, 02/12

const banderas = {
  sinResultados: false,
  bloqueado: false,
  sospechaInyeccion: false,
  tiempoAgotado: false,
  reintentoFinal: false,
  busquedaForzada: null,
  disponibilidadForzada: false,
  descartados: 0,
  fallosHerramientas: 0,
  datosNoVerificados: 0,
};

function registro(cambios: Partial<RegistroParaPanel> = {}): RegistroParaPanel {
  return {
    dia: '2026-12-02',
    visitante: 'a',
    versionPrompt: 'v8',
    latenciaMs: 3000,
    tokensEntrada: 1000,
    tokensSalida: 200,
    tokensEmbeddings: 10,
    costoMicroUsd: 3000,
    banderas,
    ...cambios,
  };
}

describe('percentil', () => {
  it('devuelve null sin datos y usa el rango más cercano', () => {
    expect(percentil([], 50)).toBeNull();
    expect(percentil([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
  });
});

describe('diasDelRango / leerRango', () => {
  it('lista los días de Bogotá del más antiguo al de hoy', () => {
    expect(diasDelRango(AHORA, 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('acepta solo 7 o 30 y usa 7 en cualquier otro caso', () => {
    expect(leerRango('30')).toBe(30);
    expect(leerRango('7')).toBe(7);
    expect(leerRango('90')).toBe(7);
    expect(leerRango(undefined)).toBe(7);
    expect(leerRango('abc')).toBe(7);
  });
});

describe('calcularPanel', () => {
  it('con cero registros devuelve ceros y null, sin dividir por cero', () => {
    const panel = calcularPanel([], {}, AHORA, 7);
    expect(panel.porDia).toHaveLength(7);
    expect(panel.totales.respuestas).toBe(0);
    expect(panel.totales.costoPorRespuestaMicroUsd).toBeNull();
    expect(panel.totales.latenciaP50Ms).toBeNull();
    expect(panel.totales.porcentajePositivas).toBeNull();
    expect(panel.porVersion).toEqual([]);
  });

  it('agrega por día, cuenta visitantes distintos y deja fuera lo que está fuera del rango', () => {
    const panel = calcularPanel(
      [
        registro({ visitante: 'a' }),
        registro({ visitante: 'a' }),
        registro({ visitante: 'b' }),
        registro({ dia: '2026-12-01', visitante: 'c' }),
        registro({ dia: '2026-11-01', visitante: 'viejo' }),
      ],
      { '2026-12-02': 9000, '2026-12-01': null },
      AHORA,
      7,
    );
    const hoy = panel.porDia.find((d) => d.dia === '2026-12-02');
    expect(hoy).toMatchObject({ respuestas: 3, visitantes: 2, costoMicroUsd: 9000, gastoControlMicroUsd: 9000 });
    expect(panel.totales.respuestas).toBe(4);
    expect(panel.totales.visitantesDia).toBe(3);
    expect(panel.porDia.find((d) => d.dia === '2026-12-01')?.gastoControlMicroUsd).toBeNull();
    expect(panel.desde).toBe('2026-11-26');
    expect(panel.hasta).toBe('2026-12-02');
  });

  it('calcula valoraciones, costo por respuesta y percentiles', () => {
    const panel = calcularPanel(
      [
        registro({ valoracion: 'positiva', latenciaMs: 1000, costoMicroUsd: 1000 }),
        registro({ valoracion: 'positiva', latenciaMs: 2000, costoMicroUsd: 2000 }),
        registro({ valoracion: 'negativa', latenciaMs: 3000, costoMicroUsd: 3000 }),
        registro({ latenciaMs: 10000, costoMicroUsd: 4000 }),
      ],
      {},
      AHORA,
      7,
    );
    expect(panel.totales).toMatchObject({
      positivas: 2,
      negativas: 1,
      sinValorar: 1,
      porcentajePositivas: 66.7,
      costoMicroUsd: 10000,
      costoPorRespuestaMicroUsd: 2500,
      latenciaP50Ms: 2000,
      latenciaP95Ms: 10000,
      tokensEntrada: 4000,
    });
  });

  it('cuenta las banderas y tolera registros viejos sin ellas', () => {
    const sinBanderas = { ...registro(), banderas: undefined } as unknown as RegistroParaPanel;
    const panel = calcularPanel(
      [
        registro({ banderas: { ...banderas, sinResultados: true } }),
        registro({ banderas: { ...banderas, bloqueado: true, sospechaInyeccion: true } }),
        registro({ banderas: { ...banderas, busquedaForzada: 'anuncio', fallosHerramientas: 2, tiempoAgotado: true } }),
        sinBanderas,
      ],
      {},
      AHORA,
      7,
    );
    expect(panel.totales).toMatchObject({
      sinResultados: 1,
      bloqueadas: 1,
      sospechaInyeccion: 1,
      busquedaForzada: 1,
      fallosHerramientas: 1,
      tiempoAgotado: 1,
    });
  });

  it('separa las cifras por versión del prompt', () => {
    const panel = calcularPanel(
      [
        registro({ versionPrompt: 'v7', valoracion: 'positiva', costoMicroUsd: 4000 }),
        registro({ versionPrompt: 'v8', valoracion: 'negativa' }),
        registro({ versionPrompt: 'v8' }),
      ],
      {},
      AHORA,
      7,
    );
    expect(panel.porVersion.map((v) => [v.versionPrompt, v.respuestas, v.positivas, v.negativas])).toEqual([
      ['v7', 1, 1, 0],
      ['v8', 2, 0, 1],
    ]);
    expect(panel.porVersion[0].costoPorRespuestaMicroUsd).toBe(4000);
  });

  it('el resultado nunca incluye el texto de una consulta', () => {
    const conConsulta = { ...registro(), consulta: 'quiero un libro de Pérez' } as unknown as RegistroParaPanel;
    expect(JSON.stringify(calcularPanel([conConsulta], {}, AHORA, 7))).not.toContain('Pérez');
  });
});
