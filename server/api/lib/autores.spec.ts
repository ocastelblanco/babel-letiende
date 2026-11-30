import { describe, expect, it } from 'vitest';
import {
  autoriaDeLibro,
  autorClave,
  cargarRegiones,
  escribirCsv,
  leerCsv,
  motivoDeFilaInvalida,
  nombreBuscable,
  problemasDeRegiones,
  regionDePais,
  separarAutores,
  type FilaAutor,
  type PersonaAutor,
} from './autores';

const persona = (extra: Partial<PersonaAutor> = {}): PersonaAutor => ({
  qid: 'Q1',
  nombre: 'Alguien',
  genero: 'mujer',
  nacionalidades: [],
  paisNacimiento: null,
  nacimiento: 1950,
  muerte: null,
  lenguas: [],
  ...extra,
});

describe('autorClave', () => {
  it('ignora mayúsculas, tildes, puntuación y espacios repetidos', () => {
    expect(autorClave('OLIVEIRA, RODRIGO DE')).toBe('oliveira rodrigo de');
    expect(autorClave('  Oliveira,  Rodrigo de ')).toBe('oliveira rodrigo de');
    expect(autorClave('Gabriel García Márquez')).toBe('gabriel garcia marquez');
    expect(autorClave('Vicenç.̦ Fisas Armengol')).toBe('vicenc fisas armengol');
  });

  it('«Apellido, Nombre» y «Nombre Apellido» son claves distintas a propósito', () => {
    expect(autorClave('Camus, Albert')).not.toBe(autorClave('Albert Camus'));
  });

  it('no pasa de 200 caracteres', () => {
    expect(autorClave('a'.repeat(500))).toHaveLength(200);
  });
});

describe('separarAutores', () => {
  it.each([
    ['Albert Camus', ['Albert Camus']],
    ['CAMUS, ALBERT', ['CAMUS, ALBERT']],
    ['PINKOLA ESTES, CLARISSA', ['PINKOLA ESTES, CLARISSA']],
    ['VIEIRA MENDES, JOSE MARIA', ['VIEIRA MENDES, JOSE MARIA']],
    ['Emily Wilde ; Heather Fawcett', ['Emily Wilde', 'Heather Fawcett']],
    ['DORANGE, SYLVAIN/ BRESSON, PASCAL', ['DORANGE, SYLVAIN', 'BRESSON, PASCAL']],
    ['Luis Albornoz, María Trinidad García Leiva', ['Luis Albornoz', 'María Trinidad García Leiva']],
    ['Mauricio García Villegas y Paloma Cobo Díaz', ['Mauricio García Villegas', 'Paloma Cobo Díaz']],
    ['Vásquez, Juan Gabriel', ['Vásquez, Juan Gabriel']],
    ['Miguel de Cervantes Y Saavedra', ['Miguel de Cervantes Y Saavedra']],
    ['LLOVET, JORDI DIRECTOR', ['LLOVET, JORDI']],
    ['CASINI, SILVIA Y OTROS', ['CASINI, SILVIA']],
    ['SARMIENTO JARAMILLO, CAMILO Y RUIZ REYES, JUAN SEBASTIAN EDITORES ACADEMICOS', ['SARMIENTO JARAMILLO, CAMILO', 'RUIZ REYES, JUAN SEBASTIAN']],
    ['TIRADO, MIRIAM Y TURU, JOAN', ['TIRADO, MIRIAM', 'TURU, JOAN']],
    ['Ana Pérez (ed.)', ['Ana Pérez']],
    ['Jos&Eacute; Homero', ['JosÉ Homero']],
    ['Carlos Claver&Iacute;A Laguarda', ['Carlos ClaverÍA Laguarda']],
    ['Ana &amp; Luis', ['Ana', 'Luis']],
    ['Mu&ntilde;oz, Ana &#233;', ['Muñoz, Ana é']],
  ])('%s', (entrada, esperado) => {
    expect(separarAutores(entrada)).toEqual(esperado);
  });
});

describe('nombreBuscable', () => {
  it.each([
    ['KLEON, AUSTIN', 'Austin Kleon'],
    ['Camus, Albert', 'Albert Camus'],
    ['ARISTOFANES', 'Aristofanes'],
    ['OLIVEIRA, RODRIGO DE', 'Rodrigo de Oliveira'],
    ['Gabriel García Márquez', 'Gabriel García Márquez'],
    ['Annie  Ernaux', 'Annie Ernaux'],
  ])('%s → %s', (entrada, esperado) => {
    expect(nombreBuscable(entrada)).toBe(esperado);
  });
});

describe('autoriaDeLibro', () => {
  it('un autor: su género', () => {
    expect(autoriaDeLibro([persona({ genero: 'mujer' })])).toBe('mujer');
    expect(autoriaDeLibro([persona({ genero: 'no-binario' })])).toBe('no-binario');
  });

  it('varios autores del mismo género: ese género; de géneros distintos: mixta', () => {
    expect(autoriaDeLibro([persona({ genero: 'hombre' }), persona({ genero: 'hombre' })])).toBe('hombre');
    expect(autoriaDeLibro([persona({ genero: 'hombre' }), persona({ genero: 'mujer' })])).toBe('mixta');
  });

  it('si a cualquiera le falta el género, no se presume nada', () => {
    expect(autoriaDeLibro([persona({ genero: 'mujer' }), persona({ genero: null })])).toBeNull();
    expect(autoriaDeLibro([])).toBeNull();
  });
});

describe('regiones.json', () => {
  const tabla = cargarRegiones(process.cwd());

  it('no tiene problemas: ningún país repetido, códigos bien escritos', () => {
    expect(problemasDeRegiones(tabla)).toEqual([]);
  });

  it('cubre los países de la clasificación M49 (alrededor de 250)', () => {
    const total = Object.values(tabla.regiones).reduce((s, r) => s + r.paises.length, 0);
    expect(total).toBeGreaterThan(240);
    expect(total).toBeLessThan(260);
  });

  it.each([
    ['JPN', 'Asia oriental', 'Asia'],
    ['CHN', 'Asia oriental', 'Asia'],
    ['KOR', 'Asia oriental', 'Asia'],
    ['COL', 'América del Sur', 'América'],
    ['MEX', 'América Central', 'América'],
    ['ESP', 'Europa meridional', 'Europa'],
    ['NGA', 'África occidental', 'África'],
    ['AUS', 'Australia y Nueva Zelanda', 'Oceanía'],
  ])('%s está en %s', (iso3, region, continente) => {
    expect(regionDePais(tabla, { iso3, qid: 'Q0' })).toEqual({ region, continente });
  });

  it('un país que no está en la tabla no tiene región (no se adivina)', () => {
    expect(regionDePais(tabla, { iso3: null, qid: 'Q15180' })).toBeNull();
    expect(regionDePais(tabla, { iso3: 'ZZZ', qid: 'Q0' })).toBeNull();
  });

  it('un país histórico anotado a mano sí tiene región', () => {
    const conHistorico = { ...tabla, historicos: { Q15180: { nombre: 'Unión Soviética', region: 'Europa oriental' } } };
    expect(regionDePais(conHistorico, { iso3: null, qid: 'Q15180' })).toEqual({ region: 'Europa oriental', continente: 'Europa' });
  });

  it('detecta un país en dos regiones, un código roto y un histórico con región inexistente', () => {
    const rota = {
      regiones: { A: { continente: 'X', paises: ['JPN', 'jp'] }, B: { continente: 'X', paises: ['JPN'] } },
      historicos: { Q1: { nombre: 'n', region: 'No existe' }, abc: { nombre: 'n', region: 'A' } },
    };
    const problemas = problemasDeRegiones(rota).join(' | ');
    expect(problemas).toContain('JPN está en «A» y en «B»');
    expect(problemas).toContain('«jp» no es un código');
    expect(problemas).toContain('la región «No existe» no existe');
    expect(problemas).toContain('«abc»: no es un QID');
  });
});

describe('motivoDeFilaInvalida', () => {
  const buena: FilaAutor = {
    autorClave: 'albert camus',
    autor: 'Albert Camus',
    personas: [persona({ qid: 'Q34670' })],
    fuente: 'wikidata',
    revisadoPor: 'oliver',
    revisadoEn: '2026-11-30T15:00:00.000Z',
    consultadoEn: '2026-11-30T14:00:00.000Z',
  };

  it('una fila bien formada no tiene motivo', () => {
    expect(motivoDeFilaInvalida(buena)).toBeNull();
  });

  it.each([
    ['una clave que no corresponde', { autorClave: 'otro' }],
    ['sin personas', { personas: [] }],
    ['sin revisor', { revisadoPor: ' ' }],
    ['sin fecha de revisión', { revisadoEn: 'ayer' }],
    ['una persona de Wikidata sin QID', { personas: [persona({ qid: null })] }],
    ['un género inventado', { personas: [persona({ genero: 'otro' as never })] }],
    ['un año con decimales', { personas: [persona({ nacimiento: 1950.5 })] }],
  ] as const)('rechaza %s', (_nombre, cambio) => {
    expect(motivoDeFilaInvalida({ ...buena, ...cambio })).not.toBeNull();
  });

  it('una carga manual no necesita QID', () => {
    expect(motivoDeFilaInvalida({ ...buena, fuente: 'manual', consultadoEn: null, personas: [persona({ qid: null })] })).toBeNull();
  });
});

describe('CSV', () => {
  it('ida y vuelta con comas, comillas y saltos de línea', () => {
    const filas = [
      { a: 'simple', b: 'con, coma', c: 'dice "hola"' },
      { a: 'dos\nlíneas', b: '', c: '3' },
    ];
    expect(leerCsv(escribirCsv(['a', 'b', 'c'], filas))).toEqual(filas);
  });

  it('lee archivos de hoja de cálculo: BOM, CRLF y filas vacías', () => {
    expect(leerCsv('﻿autor,decision\r\nCamus,ok\r\n\r\nErnaux,no\r\n')).toEqual([
      { autor: 'Camus', decision: 'ok' },
      { autor: 'Ernaux', decision: 'no' },
    ]);
  });

  it('una fila corta se completa con vacíos', () => {
    expect(leerCsv('a,b,c\n1,2\n')).toEqual([{ a: '1', b: '2', c: '' }]);
  });
});
