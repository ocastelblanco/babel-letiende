import { describe, expect, it } from 'vitest';
import {
  HERRAMIENTAS,
  HERRAMIENTAS_CON_AUTORIA,
  herramientasDe,
  MAXIMO_LIBROS_POR_CONSULTA_DE_DISPONIBILIDAD,
  NOMBRES_HERRAMIENTAS,
  cargarPoliticas,
  interpretarPoliticas,
  buscarPolitica,
  politicasParaModelo,
  validarLlamada,
} from './herramientas-asistente';

describe('declaraciones', () => {
  it('hay una declaración por herramienta, con descripción y parámetros', () => {
    expect(HERRAMIENTAS.map((h) => h.nombre)).toEqual([...NOMBRES_HERRAMIENTAS]);
    for (const herramienta of HERRAMIENTAS) {
      expect(herramienta.descripcion.length).toBeGreaterThan(20);
      expect(herramienta.parametros['type']).toBe('object');
      expect(Array.isArray(herramienta.parametros['required'])).toBe(true);
    }
  });

  it('ninguna herramienta ofrece parámetros para campos internos', () => {
    expect(JSON.stringify(HERRAMIENTAS)).not.toMatch(/costo|utilidad|descuento|ventas/i);
  });
});

describe('validarLlamada — buscar_libros', () => {
  it('acepta una consulta con filtros y los normaliza', () => {
    expect(
      validarLlamada('buscar_libros', { consulta: '  fantasía épica ', idioma: 'EN', precio_maximo: 50000, excluir_contenido_adulto: true }),
    ).toEqual({
      ok: true,
      nombre: 'buscar_libros',
      consulta: 'fantasía épica',
      filtros: { idioma: 'en', precioMaximo: 50000, excluirContenidoAdulto: true },
    });
  });

  it('solo la consulta es obligatoria; los filtros nulos se ignoran', () => {
    expect(validarLlamada('buscar_libros', { consulta: 'misterio', idioma: null, precio_maximo: null })).toEqual({
      ok: true,
      nombre: 'buscar_libros',
      consulta: 'misterio',
      filtros: {},
    });
  });

  it.each([
    ['sin consulta (lo que hizo el modelo real en la verificación F)', { idioma: 'fr', precio_maximo: 12000 }],
    ['consulta vacía', { consulta: '   ' }],
    ['consulta que no es texto', { consulta: 5 }],
    ['consulta enorme', { consulta: 'x'.repeat(301) }],
    ['idioma inválido', { consulta: 'a', idioma: 'francés' }],
    ['precio como texto', { consulta: 'a', precio_maximo: 'doce mil' }],
    ['precio negativo', { consulta: 'a', precio_maximo: -5 }],
    ['precio absurdo', { consulta: 'a', precio_maximo: 1e12 }],
    ['adulto como texto', { consulta: 'a', excluir_contenido_adulto: 'si' }],
  ])('rechaza: %s', (_nombre, argumentos) => {
    const resultado = validarLlamada('buscar_libros', argumentos);
    expect(resultado.ok).toBe(false);
  });
});

describe('validarLlamada — consultar_disponibilidad', () => {
  it('acepta de 1 a 5 identificadores y quita los repetidos', () => {
    expect(validarLlamada('consultar_disponibilidad', { book_ids: ['a', ' b ', 'a'] })).toEqual({
      ok: true,
      nombre: 'consultar_disponibilidad',
      bookIds: ['a', 'b'],
    });
  });

  it.each([
    ['sin lista', {}],
    ['lista vacía', { book_ids: [] }],
    ['no es lista', { book_ids: 'a' }],
    ['demasiados', { book_ids: Array.from({ length: MAXIMO_LIBROS_POR_CONSULTA_DE_DISPONIBILIDAD + 1 }, (_, i) => `l${i}`) }],
    ['elemento que no es texto', { book_ids: ['a', 5] }],
    ['elemento vacío', { book_ids: ['a', ' '] }],
    ['identificador enorme', { book_ids: ['x'.repeat(65)] }],
  ])('rechaza: %s', (_nombre, argumentos) => {
    expect(validarLlamada('consultar_disponibilidad', argumentos).ok).toBe(false);
  });
});

describe('validarLlamada — herramientas desconocidas', () => {
  it('consultar_politicas ya no es una herramienta: las políticas viajan siempre en el contexto', () => {
    expect(NOMBRES_HERRAMIENTAS).not.toContain('consultar_politicas');
    expect(validarLlamada('consultar_politicas', { tema: 'horarios' }).ok).toBe(false);
  });

  it('consultar_politicas solo existe si el prompt la pide (`politicas: herramienta`), y valida su argumento', () => {
    const activa = { politicasComoHerramienta: true };
    expect(validarLlamada('consultar_politicas', { tema: ' horarios ' }, activa)).toEqual({ ok: true, nombre: 'consultar_politicas', tema: 'horarios' });
    expect(validarLlamada('consultar_politicas', {}, activa).ok).toBe(false);
    expect(validarLlamada('consultar_politicas', { tema: 'x'.repeat(81) }, activa).ok).toBe(false);
  });

  it('rechaza una herramienta que no existe y no refleja el nombre completo', () => {
    const resultado = validarLlamada('borrar_inventario', {});
    expect(resultado.ok).toBe(false);
    const largo = validarLlamada('x'.repeat(500), {});
    expect(largo.ok === false && largo.error.length).toBeLessThan(120);
  });
});

describe('interpretarPoliticas', () => {
  const documento = `# Políticas

Notas para quien edita.

## Horarios

Lunes a sábado de 10 a. m. a 6 p. m.

## Formas de pago

<!-- por completar -->

## Cambios y devoluciones
Se aceptan cambios dentro de los 8 días con la factura.
<!-- nota interna -->
`;

  it('toma cada «##» como un tema y descarta los que solo tienen comentarios', () => {
    expect(interpretarPoliticas(documento)).toEqual([
      { titulo: 'Horarios', contenido: 'Lunes a sábado de 10 a. m. a 6 p. m.' },
      { titulo: 'Cambios y devoluciones', contenido: 'Se aceptan cambios dentro de los 8 días con la factura.' },
    ]);
  });

  it('tolera finales de línea de Windows y un archivo sin temas', () => {
    expect(interpretarPoliticas('## Horarios\r\nTodos los días.\r\n')).toEqual([{ titulo: 'Horarios', contenido: 'Todos los días.' }]);
    expect(interpretarPoliticas('# Solo título\n\ntexto')).toEqual([]);
    expect(interpretarPoliticas('')).toEqual([]);
  });

  it('un comentario que abarca varias líneas no deja contenido', () => {
    expect(interpretarPoliticas('## Envíos\n<!--\nvarias\nlíneas\n-->\n')).toEqual([]);
  });
});

describe('politicasParaModelo', () => {
  it('entrega cada tema con su texto tal cual, sin perder ni inventar nada', () => {
    const temas = [
      { titulo: 'Horarios', contenido: 'Lunes a sábado.' },
      { titulo: 'Formas de pago', contenido: 'Efectivo y tarjeta.' },
    ];
    expect(politicasParaModelo(temas)).toEqual([
      { tema: 'Horarios', texto: 'Lunes a sábado.' },
      { tema: 'Formas de pago', texto: 'Efectivo y tarjeta.' },
    ]);
    expect(politicasParaModelo([])).toEqual([]);
  });
});

describe('cargarPoliticas', () => {
  it('lee el archivo real del repositorio sin lanzar', () => {
    const temas = cargarPoliticas();
    expect(Array.isArray(temas)).toBe(true);
    for (const tema of temas) {
      expect(tema.titulo).not.toBe('');
      expect(tema.contenido).not.toBe('');
    }
  });

  it('sin archivo devuelve una lista vacía', () => {
    expect(cargarPoliticas('/ruta/que/no/existe')).toEqual([]);
  });
});

describe('buscarPolitica', () => {
  const temas = [
    { titulo: 'Horarios', contenido: 'Lunes a sábado.' },
    { titulo: 'Formas de pago', contenido: 'Tarjetas.' },
  ];

  it('encuentra por título, con o sin tildes y mayúsculas', () => {
    expect(buscarPolitica(temas, 'HORARIOS')).toEqual({ encontrado: true, tema: 'Horarios', contenido: 'Lunes a sábado.' });
  });

  it('encuentra por una palabra significativa en común', () => {
    expect(buscarPolitica(temas, 'cómo puedo hacer el pago').encontrado).toBe(true);
  });

  it('un tema ausente devuelve los disponibles y no inventa contenido', () => {
    expect(buscarPolitica(temas, 'wifi')).toEqual({ encontrado: false, temasDisponibles: ['Horarios', 'Formas de pago'] });
  });
});

describe('filtros de autoría (T-0051c)', () => {
  it('solo los prompts con autoría ven los filtros; los demás ven la declaración de siempre', () => {
    expect(herramientasDe(false)).toBe(HERRAMIENTAS);
    expect(herramientasDe(true)).toBe(HERRAMIENTAS_CON_AUTORIA);
    expect(JSON.stringify(HERRAMIENTAS)).not.toContain('genero_autoria');
    expect(JSON.stringify(HERRAMIENTAS_CON_AUTORIA)).toContain('genero_autoria');
    expect(HERRAMIENTAS_CON_AUTORIA.map((h) => h.nombre)).toEqual(HERRAMIENTAS.map((h) => h.nombre));
  });

  it('valida el género y la región solo con autoría', () => {
    const llamada = { consulta: 'novelas', genero_autoria: 'mujer', region_autor: ' Asia oriental ' };
    expect(validarLlamada('buscar_libros', llamada, { autoria: true })).toMatchObject({ ok: true, filtros: { generoAutoria: 'mujer', regionAutor: 'Asia oriental' } });
    // Sin autoría se ignoran: no hay filtro oculto para un prompt que no los declara.
    expect(validarLlamada('buscar_libros', llamada)).toMatchObject({ ok: true, filtros: {} });
  });

  it('rechaza un género inventado y una región vacía o larguísima', () => {
    expect(validarLlamada('buscar_libros', { consulta: 'x', genero_autoria: 'femenino' }, { autoria: true }).ok).toBe(false);
    expect(validarLlamada('buscar_libros', { consulta: 'x', genero_autoria: 'mixta' }, { autoria: true }).ok).toBe(false);
    expect(validarLlamada('buscar_libros', { consulta: 'x', region_autor: '  ' }, { autoria: true }).ok).toBe(false);
    expect(validarLlamada('buscar_libros', { consulta: 'x', region_autor: 'a'.repeat(61) }, { autoria: true }).ok).toBe(false);
    expect(validarLlamada('buscar_libros', { consulta: 'x', region_autor: 5 }, { autoria: true }).ok).toBe(false);
  });

  it('valida pais_autor: texto corto, y solo con autoría', () => {
    expect(validarLlamada('buscar_libros', { consulta: 'x', pais_autor: ' Colombia ' }, { autoria: true })).toMatchObject({ ok: true, filtros: { paisAutor: 'Colombia' } });
    expect(validarLlamada('buscar_libros', { consulta: 'x', pais_autor: 'Colombia' })).toMatchObject({ ok: true, filtros: {} });
    expect(validarLlamada('buscar_libros', { consulta: 'x', pais_autor: '' }, { autoria: true }).ok).toBe(false);
    expect(validarLlamada('buscar_libros', { consulta: 'x', pais_autor: 7 }, { autoria: true }).ok).toBe(false);
    expect(JSON.stringify(HERRAMIENTAS_CON_AUTORIA)).toContain('pais_autor');
    expect(JSON.stringify(HERRAMIENTAS)).not.toContain('pais_autor');
  });
});
