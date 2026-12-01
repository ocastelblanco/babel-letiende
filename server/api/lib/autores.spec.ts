import { describe, expect, it } from 'vitest';
import {
  autoriaDeLibro,
  autoriaParaIndice,
  clavePais,
  resolverPaisesPedidos,
  nombresDeRegionesPedibles,
  resolverRegionesPedidas,
  autorClave,
  cargarAutoriaManual,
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

describe('cargarAutoriaManual (T-0051b)', () => {
  const ahora = '2026-12-01T15:00:00.000Z';
  const persona = (nombre: string, genero: 'mujer' | 'hombre' | 'no-binario' | null, qid: string | null = 'Q1') => ({
    qid,
    nombre,
    genero,
    nacionalidades: [{ qid: 'Q155', nombre: 'Brasil', iso3: 'BRA' }],
    paisNacimiento: null,
    nacimiento: 1950,
    muerte: null,
    lenguas: [],
  });
  const deWikidata = (autor: string, personas: ReturnType<typeof persona>[]) => ({
    autorClave: autorClave(autor),
    autor,
    personas,
    fuente: 'wikidata' as const,
    revisadoPor: 'oliver@letiende.co',
    revisadoEn: '2026-11-30T10:00:00.000Z',
    consultadoEn: '2026-11-29T10:00:00.000Z',
  });

  it('sin fila previa carga cada persona solo con su género y la fila queda manual', () => {
    const r = cargarAutoriaManual('Juana Pérez', ['mujer'], null, 'vendedor@letiende.co', ahora);
    expect(r).toMatchObject({ tipo: 'fila', fila: { fuente: 'manual', revisadoPor: 'vendedor@letiende.co', consultadoEn: null } });
    if (r.tipo === 'fila') {
      expect(r.fila.personas).toEqual([{ qid: null, nombre: 'Juana Pérez', genero: 'mujer', nacionalidades: [], paisNacimiento: null, nacimiento: null, muerte: null, lenguas: [] }]);
    }
  });

  it('corregir el género de una fila de Wikidata conserva el resto de los datos y la vuelve manual', () => {
    const previa = deWikidata('Chico Buarque', [persona('Chico Buarque', 'hombre')]);
    const r = cargarAutoriaManual('Chico Buarque', ['no-binario'], previa, 'ana@letiende.co', ahora);
    expect(r.tipo).toBe('fila');
    if (r.tipo === 'fila') {
      expect(r.fila.fuente).toBe('manual');
      expect(r.fila.personas[0]).toMatchObject({ qid: 'Q1', genero: 'no-binario', nacimiento: 1950 });
      expect(r.fila.consultadoEn).toBe('2026-11-29T10:00:00.000Z');
    }
  });

  it('si el género no cambia no toca la fila (no la convierte en manual)', () => {
    const previa = deWikidata('Chico Buarque', [persona('Chico Buarque', 'hombre')]);
    expect(cargarAutoriaManual('Chico Buarque', ['hombre'], previa, 'ana@letiende.co', ahora)).toEqual({ tipo: 'sin-cambio', fila: previa });
  });

  it('exige un género (o null) por cada nombre del campo', () => {
    const r = cargarAutoriaManual('Ana Gómez; Luis Pérez', ['mujer'], null, 'a@letiende.co', ahora);
    expect(r).toMatchObject({ tipo: 'error' });
    expect(cargarAutoriaManual('Ana Gómez; Luis Pérez', ['mujer', null], null, 'a@letiende.co', ahora).tipo).toBe('fila');
  });

  it('rechaza géneros inventados y filas sin ningún género', () => {
    expect(cargarAutoriaManual('Ana Gómez', ['femenino'], null, 'a@letiende.co', ahora).tipo).toBe('error');
    expect(cargarAutoriaManual('Ana Gómez', [null], null, 'a@letiende.co', ahora).tipo).toBe('error');
    expect(cargarAutoriaManual('Ana Gómez', 'mujer', null, 'a@letiende.co', ahora).tipo).toBe('error');
  });

  it('un libro sin autor no se puede cargar', () => {
    expect(cargarAutoriaManual('   ', ['mujer'], null, 'a@letiende.co', ahora).tipo).toBe('error');
  });

  it('si la fila previa tiene otro número de personas no se mezclan sus datos', () => {
    const previa = deWikidata('Ana Gómez; Luis Pérez', [persona('Ana Gómez', 'mujer')]);
    const r = cargarAutoriaManual('Ana Gómez; Luis Pérez', ['mujer', 'hombre'], previa, 'a@letiende.co', ahora);
    expect(r.tipo).toBe('fila');
    if (r.tipo === 'fila') {
      expect(r.fila.personas.every((p) => p.qid === null && p.nacimiento === null)).toBe(true);
      expect(r.fila.consultadoEn).toBeNull();
    }
  });
});

describe('autoriaParaIndice (T-0051c)', () => {
  const tabla = {
    regiones: {
      'Asia oriental': { continente: 'Asia', paises: ['JPN', 'CHN'] },
      'América del Sur': { continente: 'América', paises: ['COL', 'BRA'] },
    },
    historicos: { Q172579: { nombre: 'Reino de Italia', region: 'América del Sur' } },
  };
  const pais = (nombre: string, iso3: string | null, qid = 'Q1') => ({ qid, nombre, iso3 });
  const persona = (genero: 'mujer' | 'hombre' | null, nacionalidades: ReturnType<typeof pais>[], paisNacimiento: ReturnType<typeof pais> | null = null) => ({
    qid: 'Q9',
    nombre: 'X',
    genero,
    nacionalidades,
    paisNacimiento,
    nacimiento: null,
    muerte: null,
    lenguas: [],
  });
  const fila = (personas: ReturnType<typeof persona>[]) => ({
    autorClave: 'x',
    autor: 'X',
    personas,
    fuente: 'wikidata' as const,
    revisadoPor: 'a@b.co',
    revisadoEn: '2026-12-01T00:00:00.000Z',
    consultadoEn: null,
  });

  it('sin fila no afirma nada', () => {
    expect(autoriaParaIndice(undefined, tabla)).toEqual({ autoria: null, regiones: [], paises: [] });
    expect(autoriaParaIndice(null, tabla)).toEqual({ autoria: null, regiones: [], paises: [] });
  });

  it('toma el género y la región de las nacionalidades', () => {
    const r = autoriaParaIndice(fila([persona('mujer', [pais('Japón', 'JPN')])]), tabla);
    expect(r).toEqual({ autoria: 'mujer', regiones: ['Asia oriental'], paises: [{ clave: 'JPN', nombre: 'Japón' }] });
  });

  it('sin nacionalidad usa el país de nacimiento, y con nacionalidad lo ignora', () => {
    expect(autoriaParaIndice(fila([persona('hombre', [], pais('Colombia', 'COL'))]), tabla).regiones).toEqual(['América del Sur']);
    expect(autoriaParaIndice(fila([persona('hombre', [pais('Japón', 'JPN')], pais('Colombia', 'COL'))]), tabla).regiones).toEqual(['Asia oriental']);
  });

  it('un país que no está en la tabla no aporta región (no se adivina)', () => {
    expect(autoriaParaIndice(fila([persona('mujer', [pais('Narnia', 'NAR', 'Q404')])]), tabla)).toEqual({ autoria: 'mujer', regiones: [], paises: [{ clave: 'NAR', nombre: 'Narnia' }] });
  });

  it('varios autores: unión de regiones sin repetir y autoría mixta o nula según falten datos', () => {
    const dos = autoriaParaIndice(fila([persona('mujer', [pais('Japón', 'JPN')]), persona('hombre', [pais('China', 'CHN'), pais('Colombia', 'COL')])]), tabla);
    expect(dos).toEqual({
      autoria: 'mixta',
      regiones: ['América del Sur', 'Asia oriental'],
      paises: [{ clave: 'CHN', nombre: 'China' }, { clave: 'COL', nombre: 'Colombia' }, { clave: 'JPN', nombre: 'Japón' }],
    });
    expect(autoriaParaIndice(fila([persona('mujer', [pais('Japón', 'JPN')]), persona(null, [])]), tabla).autoria).toBeNull();
  });

  it('un país histórico se identifica por su QID, y el resto por su ISO', () => {
    expect(clavePais(pais('Japón', 'JPN'))).toBe('JPN');
    expect(clavePais(pais('Reino de Italia', null, 'Q172579'))).toBe('Q172579');
    expect(autoriaParaIndice(fila([persona('hombre', [pais('Reino de Italia', null, 'Q172579')])]), tabla).paises).toEqual([{ clave: 'Q172579', nombre: 'Reino de Italia' }]);
  });

  it('sin nacionalidad el país es el de nacimiento', () => {
    expect(autoriaParaIndice(fila([persona('hombre', [], pais('Colombia', 'COL'))]), tabla).paises).toEqual([{ clave: 'COL', nombre: 'Colombia' }]);
  });

  it('resuelve un país histórico por su QID', () => {
    expect(autoriaParaIndice(fila([persona('hombre', [pais('Reino de Italia', null, 'Q172579')])]), tabla).regiones).toEqual(['América del Sur']);
  });
});

describe('resolverRegionesPedidas (T-0051c)', () => {
  const tabla = {
    regiones: {
      'Asia oriental': { continente: 'Asia', paises: [] },
      'Europa meridional': { continente: 'Europa', paises: [] },
      'Europa occidental': { continente: 'Europa', paises: [] },
      'América del Sur': { continente: 'América', paises: [] },
    },
    historicos: {},
  };

  it('una región es ella misma, sin tildes ni mayúsculas', () => {
    expect(resolverRegionesPedidas(tabla, 'america del sur')).toEqual(['América del Sur']);
    expect(resolverRegionesPedidas(tabla, ' ASIA ORIENTAL ')).toEqual(['Asia oriental']);
  });

  it('un continente son todas sus regiones', () => {
    expect(resolverRegionesPedidas(tabla, 'Europa')).toEqual(['Europa meridional', 'Europa occidental']);
    expect(resolverRegionesPedidas(tabla, 'américa')).toEqual(['América del Sur']);
  });

  it('un país o un adjetivo no se adivinan', () => {
    expect(resolverRegionesPedidas(tabla, 'Japón')).toBeNull();
    expect(resolverRegionesPedidas(tabla, 'japonés')).toBeNull();
    expect(resolverRegionesPedidas(tabla, '')).toBeNull();
  });

  it('lista lo que se puede pedir: regiones y continentes', () => {
    expect(nombresDeRegionesPedibles(tabla)).toEqual(['América', 'América del Sur', 'Asia', 'Asia oriental', 'Europa', 'Europa meridional', 'Europa occidental']);
  });
});

describe('resolverPaisesPedidos (T-0051c)', () => {
  const diccionario = { COL: 'Colombia', JPN: 'Japón', Q172579: 'Reino de Italia' };

  it('encuentra el país por su nombre, sin tildes ni mayúsculas', () => {
    expect(resolverPaisesPedidos(diccionario, 'colombia')).toEqual(['COL']);
    expect(resolverPaisesPedidos(diccionario, ' JAPON ')).toEqual(['JPN']);
  });

  it('no adivina gentilicios ni países que no tienen libros con dato', () => {
    expect(resolverPaisesPedidos(diccionario, 'colombiano')).toBeNull();
    expect(resolverPaisesPedidos(diccionario, 'Francia')).toBeNull();
    expect(resolverPaisesPedidos(diccionario, '')).toBeNull();
    expect(resolverPaisesPedidos(undefined, 'Colombia')).toBeNull();
  });

  it('si dos claves comparten nombre devuelve las dos', () => {
    expect(resolverPaisesPedidos({ A: 'Alemania', B: 'Alemania' }, 'alemania')).toEqual(['A', 'B']);
  });
});
