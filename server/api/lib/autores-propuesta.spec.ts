import { describe, expect, it } from 'vitest';
import type { PersonaAutor } from './autores';
import { aplicarDecision, confianzaDe, evaluarParte, type CandidatoAutor, type PropuestaAutor } from './autores-propuesta';

const candidato = (qid: string, extra: Partial<CandidatoAutor> = {}): CandidatoAutor => ({
  qid,
  nombre: `Persona ${qid}`,
  genero: 'mujer',
  nacionalidades: [{ qid: 'Q17', nombre: 'Japón', iso3: 'JPN' }],
  paisNacimiento: { qid: 'Q17', nombre: 'Japón', iso3: 'JPN' },
  nacimiento: 1958,
  muerte: null,
  lenguas: [{ qid: 'Q5287', nombre: 'japonés' }],
  escritor: true,
  ...extra,
});

const propuesta = (partes: PropuestaAutor['partes'], autor = 'Hiromi Kawakami'): PropuestaAutor => ({
  autorClave: 'hiromi kawakami',
  autor,
  libros: 2,
  partes,
  consultadoEn: '2026-11-30T14:00:00.000Z',
});

const unica = propuesta([{ nombreBuscado: 'Hiromi Kawakami', candidatos: [candidato('Q1')] }]);
const O = { aprobarAlta: false, revisadoPor: 'oliver@letiende.co', ahora: '2026-11-30T15:00:00.000Z' };

describe('evaluarParte y confianzaDe', () => {
  it('un solo escritor: confianza alta y es el candidato', () => {
    expect(evaluarParte(unica.partes[0])).toMatchObject({ confianza: 'alta', porDefecto: { qid: 'Q1' } });
    expect(confianzaDe(unica)).toBe('alta');
  });

  it('sin candidatos: ninguna', () => {
    expect(confianzaDe(propuesta([{ nombreBuscado: 'X', candidatos: [] }]))).toBe('ninguna');
  });

  it('un solo candidato sin ocupación de escritor: media (posible homónimo)', () => {
    expect(evaluarParte({ nombreBuscado: 'X', candidatos: [candidato('Q2', { escritor: false })] }).confianza).toBe('media');
  });

  it('homónimos escritores: nunca hay candidato por defecto (media si coincide el género, baja si no)', () => {
    const mismo = evaluarParte({ nombreBuscado: 'X', candidatos: [candidato('Q1'), candidato('Q2')] });
    expect(mismo).toEqual({ confianza: 'media', porDefecto: null });
    const distinto = evaluarParte({ nombreBuscado: 'X', candidatos: [candidato('Q1'), candidato('Q2', { genero: 'hombre' })] });
    expect(distinto).toEqual({ confianza: 'baja', porDefecto: null });
  });

  it('un campo con varios nombres siempre es «varios»', () => {
    const dos = propuesta([
      { nombreBuscado: 'A', candidatos: [candidato('Q1')] },
      { nombreBuscado: 'B', candidatos: [candidato('Q2')] },
    ]);
    expect(confianzaDe(dos)).toBe('varios');
  });
});

describe('aplicarDecision', () => {
  it('sin decisión se omite; con «aprobar alta» solo pasa la confianza alta', () => {
    expect(aplicarDecision(unica, '', O)).toEqual({ tipo: 'omitir', motivo: 'sin decisión' });
    const aprobada = aplicarDecision(unica, '', { ...O, aprobarAlta: true });
    expect(aprobada.tipo).toBe('fila');
    const media = propuesta([{ nombreBuscado: 'X', candidatos: [candidato('Q2', { escritor: false })] }]);
    expect(aplicarDecision(media, '', { ...O, aprobarAlta: true }).tipo).toBe('omitir');
    const varios = propuesta([
      { nombreBuscado: 'A', candidatos: [candidato('Q1')] },
      { nombreBuscado: 'B', candidatos: [candidato('Q2')] },
    ]);
    expect(aplicarDecision(varios, '', { ...O, aprobarAlta: true }).tipo).toBe('omitir');
  });

  it('«ok» guarda lo propuesto, con quién revisó y cuándo, y sin el campo auxiliar «escritor»', () => {
    const r = aplicarDecision(unica, 'ok', O);
    expect(r.tipo).toBe('fila');
    if (r.tipo !== 'fila') return;
    expect(r.fila).toMatchObject({
      autorClave: 'hiromi kawakami',
      autor: 'Hiromi Kawakami',
      fuente: 'wikidata',
      revisadoPor: 'oliver@letiende.co',
      revisadoEn: '2026-11-30T15:00:00.000Z',
      consultadoEn: '2026-11-30T14:00:00.000Z',
    });
    expect(r.fila.personas[0]).toMatchObject({ qid: 'Q1', genero: 'mujer', nacimiento: 1958 });
    expect(r.fila.personas[0]).not.toHaveProperty('escritor');
  });

  it('«ok» con homónimos del mismo género tampoco se acepta a ciegas: hay que elegir un QID', () => {
    const homonimos = propuesta([{ nombreBuscado: 'X', candidatos: [candidato('Q1'), candidato('Q2')] }]);
    expect(aplicarDecision(homonimos, 'ok', O).tipo).toBe('error');
    expect(aplicarDecision(homonimos, '', { ...O, aprobarAlta: true }).tipo).toBe('omitir');
    expect(aplicarDecision(homonimos, 'qid:Q2', O).tipo).toBe('fila');
  });

  it('«ok» sin candidato propuesto es un error, no un guardado a ciegas', () => {
    const ambigua = propuesta([{ nombreBuscado: 'X', candidatos: [candidato('Q1'), candidato('Q2', { genero: 'hombre' })] }]);
    expect(aplicarDecision(ambigua, 'ok', O).tipo).toBe('error');
    expect(aplicarDecision(propuesta([{ nombreBuscado: 'X', candidatos: [] }]), 'ok', O).tipo).toBe('error');
  });

  it('«no» descarta', () => {
    expect(aplicarDecision(unica, 'no', O)).toEqual({ tipo: 'omitir', motivo: 'descartado en la revisión' });
  });

  it('«qid:» elige entre los candidatos, y rechaza un QID que no lo es', () => {
    const ambigua = propuesta([{ nombreBuscado: 'X', candidatos: [candidato('Q1'), candidato('Q2', { genero: 'hombre' })] }]);
    const r = aplicarDecision(ambigua, 'qid:Q2', O);
    expect(r.tipo === 'fila' && r.fila.personas[0].genero).toBe('hombre');
    expect(aplicarDecision(ambigua, 'qid:Q99', O).tipo).toBe('error');
  });

  it('«qid:» exige un QID por nombre', () => {
    const dos = propuesta([
      { nombreBuscado: 'A', candidatos: [candidato('Q1')] },
      { nombreBuscado: 'B', candidatos: [candidato('Q2', { genero: 'hombre' })] },
    ]);
    expect(aplicarDecision(dos, 'qid:Q1', O).tipo).toBe('error');
    const r = aplicarDecision(dos, 'qid:Q1+Q2', O);
    expect(r.tipo === 'fila' && r.fila.personas.map((p: PersonaAutor) => p.qid)).toEqual(['Q1', 'Q2']);
  });

  it('«qid:» admite un género donde no hay entidad: esa persona se carga a mano y la fila entera queda manual', () => {
    const dos = propuesta([
      { nombreBuscado: 'A', candidatos: [candidato('Q1')] },
      { nombreBuscado: 'B', candidatos: [] },
    ], 'A y B');
    const r = aplicarDecision(dos, 'qid:Q1+hombre', O);
    expect(r.tipo).toBe('fila');
    if (r.tipo !== 'fila') return;
    expect(r.fila).toMatchObject({ fuente: 'manual', consultadoEn: null });
    expect(r.fila.personas.map((p: PersonaAutor) => [p.qid, p.genero])).toEqual([['Q1', 'mujer'], [null, 'hombre']]);
    expect(aplicarDecision(dos, 'qid:Q1+robot', O).tipo).toBe('error');
  });

  it('la descripción de Wikidata ayuda a revisar pero no llega a la fila', () => {
    const con = propuesta([{ nombreBuscado: 'A', candidatos: [{ ...candidato('Q1'), descripcion: 'escritora colombiana', coincidencia: 'sin-tildes' }] }], 'A');
    const r = aplicarDecision(con, 'ok', O);
    expect(r.tipo === 'fila' && ('descripcion' in r.fila.personas[0] || 'coincidencia' in r.fila.personas[0])).toBe(false);
  });

  it('«manual:» crea una carga manual sin QID ni datos inventados, y no marca fecha de consulta', () => {
    const sin = propuesta([{ nombreBuscado: 'Autora Local', candidatos: [] }], 'Autora Local');
    const r = aplicarDecision(sin, 'manual:mujer', O);
    expect(r.tipo).toBe('fila');
    if (r.tipo !== 'fila') return;
    expect(r.fila).toMatchObject({ fuente: 'manual', consultadoEn: null });
    expect(r.fila.personas[0]).toEqual({ qid: null, nombre: 'Autora Local', genero: 'mujer', nacionalidades: [], paisNacimiento: null, nacimiento: null, muerte: null, lenguas: [] });
  });

  it('«manual:» acepta un género por nombre y rechaza uno que no existe', () => {
    const dos = propuesta([
      { nombreBuscado: 'A', candidatos: [] },
      { nombreBuscado: 'B', candidatos: [] },
    ]);
    const r = aplicarDecision(dos, 'manual:mujer+hombre', O);
    expect(r.tipo === 'fila' && r.fila.personas.map((p: PersonaAutor) => p.genero)).toEqual(['mujer', 'hombre']);
    expect(aplicarDecision(dos, 'manual:mujer', O).tipo).toBe('error');
    expect(aplicarDecision(unica, 'manual:otro', O).tipo).toBe('error');
  });

  it('una decisión que no se entiende es un error', () => {
    expect(aplicarDecision(unica, 'sí', O).tipo).toBe('error');
  });
});
