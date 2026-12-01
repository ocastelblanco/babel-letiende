import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Datos de los autores (Fase 4c/T-0051, ADR-019). Todo lo de este módulo es puro salvo `cargarRegiones`: lo usan los
 * scripts que proponen, importan y miden los datos (`asistente-ia/scripts/*-autores.mjs`) y, más adelante, el
 * asistente. La regla que lo organiza: **nada se infiere del nombre**. El género, la procedencia y la época de un
 * autor salen de una entidad verificada (Wikidata, aprobada por una persona) o de una carga manual del personal.
 */

export type Genero = 'mujer' | 'hombre' | 'no-binario';
/** Género de un libro: el de su autor, `mixta` si sus autores son de géneros distintos, `null` si falta algún dato. */
export type Autoria = Genero | 'mixta' | null;

export interface PaisRef {
  qid: string;
  nombre: string;
  /** ISO 3166-1 alfa-3; `null` en países históricos (URSS, Prusia…), que no tienen región hasta que se anotan. */
  iso3: string | null;
}

export interface RefNombrada {
  qid: string;
  nombre: string;
}

export interface PersonaAutor {
  /** `null` si se cargó a mano sin entidad de Wikidata. */
  qid: string | null;
  nombre: string;
  genero: Genero | null;
  nacionalidades: PaisRef[];
  paisNacimiento: PaisRef | null;
  nacimiento: number | null;
  muerte: number | null;
  lenguas: RefNombrada[];
}

/** Una fila de `babel-autores`: la clave es la cadena de autor de `babel-libros`, normalizada. */
export interface FilaAutor {
  autorClave: string;
  /** La cadena de autor como figura en el inventario (la más frecuente). */
  autor: string;
  personas: PersonaAutor[];
  /** Una carga manual no la pisa ninguna corrida del script. */
  fuente: 'wikidata' | 'manual';
  revisadoPor: string;
  revisadoEn: string;
  consultadoEn: string | null;
}

// ---------------------------------------------------------------------------
// Nombres
// ---------------------------------------------------------------------------

const MAXIMO_CLAVE = 200;

/**
 * Clave de la tabla: la cadena de autor sin tildes, sin mayúsculas y con la puntuación reducida a un espacio.
 * «OLIVEIRA, RODRIGO DE» y «Oliveira, Rodrigo de» son la misma clave; «Rodrigo de Oliveira» es otra a propósito:
 * si alguien reescribe el autor de un libro, el libro queda sin dato, que es lo seguro.
 */
export function autorClave(autor: string): string {
  return autor
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, MAXIMO_CLAVE);
}

const MINUSCULAS_EN_NOMBRES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'van', 'von', 'da', 'do', 'dos', 'du', 'le', 'di']);

const esTodoMayusculas = (texto: string): boolean => /[A-ZÁÉÍÓÚÑ]/.test(texto) && texto === texto.toUpperCase();

/** «ARISTOFANES» → «Aristofanes»; un nombre que ya trae minúsculas queda como está. */
function aTipoTitulo(texto: string): string {
  if (!esTodoMayusculas(texto) && texto !== texto.toLowerCase()) {
    return texto;
  }
  return texto
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((trozo, i) => (i > 0 && MINUSCULAS_EN_NOMBRES.has(trozo) ? trozo : trozo.charAt(0).toUpperCase() + trozo.slice(1)))
    .join('');
}

const palabras = (texto: string): number => texto.split(/\s+/).filter(Boolean).length;

const ACENTOS: Record<string, string> = { acute: '\u0301', grave: '\u0300', uml: '\u0308', circ: '\u0302', tilde: '\u0303', cedil: '\u0327' };
const ENTIDADES_SIMPLES: Record<string, string> = { amp: '&', quot: '"', apos: "'", nbsp: ' ' };

/**
 * Algunos autores del inventario llegaron con entidades HTML («Jos&Eacute; Homero»). El «;» de la entidad se leería
 * como separador de autores, así que se decodifican antes de separar. Solo se cubren las que aparecen en nombres.
 */
export function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&([A-Za-z])(acute|grave|uml|circ|tilde|cedil);/g, (_, letra: string, acento: string) => (letra + ACENTOS[acento]).normalize('NFC'))
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(amp|quot|apos|nbsp);/g, (_, nombre: string) => ENTIDADES_SIMPLES[nombre]);
}

/** Cargos y marcas que acompañan al nombre en el inventario («… DIRECTOR», «… Y OTROS», «(ed.)») y no forman parte de él. */
const MARCAS_FINALES = [
  /\s*[([]\s*(?:dir|ed|eds|coord|comp|trad|ilus)\.?\s*[)\]]\s*$/i,
  /\s+(?:y|e)\s+otr[oa]s?\s*$/i,
  /[\s,]+(?:directora?|directores|editor(?:es|a|as)?(?:\s+acad[eé]micos?)?|coordinador(?:es|a|as)?|compilador(?:es|a|as)?|traductor(?:es|a|as)?|ilustrador(?:es|a|as)?|prologuista)\s*$/i,
];

/** Quita del final de un nombre sus cargos y marcas («Jordi Llovet director» → «Jordi Llovet»). */
export function quitarMarcas(texto: string): string {
  let actual = texto.trim();
  for (let cambio = true; cambio; ) {
    cambio = false;
    for (const marca of MARCAS_FINALES) {
      const sin = actual.replace(marca, '').trim();
      if (sin !== actual && sin !== '') {
        actual = sin;
        cambio = true;
      }
    }
  }
  return actual;
}

/**
 * Parte la cadena de autor en los nombres que contiene. Los separadores claros (`;`, `/`, `&`) siempre separan. « y » y
 * « and » separan solo si cada lado tiene nombre y apellido («Miguel de Cervantes Y Saavedra» es una persona). Una coma
 * separa solo si el campo está en minúsculas y mayúsculas («Luis Albornoz, María García» son dos personas) y ambos lados
 * tienen nombre y apellido; en el formato bibliográfico «APELLIDO, NOMBRE» es una sola persona. Los cargos y marcas
 * («director», «y otros») se quitan antes de buscar. **Es una heurística**: cualquier campo con más de un nombre se
 * revisa a mano.
 */
export function separarAutores(autor: string): string[] {
  const limpio = decodificarEntidades(autor).replace(/\s+/g, ' ').trim();
  const bloques = limpio.split(/\s*[;/&]\s*/).map(quitarMarcas).filter(Boolean);
  return bloques.flatMap((bloque) => {
    const porY = bloque.split(/\s+(?:y|and)\s+/i).map(quitarMarcas).filter(Boolean);
    const trozos = porY.length > 1 && porY.every((p) => palabras(p) >= 2) ? porY : [bloque];
    return trozos.flatMap((parte) => {
      const comas = parte.split(',').map((p) => p.trim()).filter(Boolean);
      if (comas.length < 2 || esTodoMayusculas(parte)) {
        return [parte];
      }
      if (comas.length === 2 && (palabras(comas[0]) < 2 || palabras(comas[1]) < 2)) {
        return [parte];
      }
      return comas;
    });
  });
}

/**
 * El nombre tal como lo escribiría una persona: «APELLIDO, NOMBRE» pasa a «Nombre Apellido» y las mayúsculas
 * sostenidas a tipo título. Es lo que se busca en Wikidata.
 */
export function nombreBuscable(parte: string): string {
  const limpio = parte.replace(/\s+/g, ' ').trim();
  const coma = /^([^,]+),\s*([^,]+)$/.exec(limpio);
  return aTipoTitulo(coma ? `${coma[2]} ${coma[1]}` : limpio);
}

// ---------------------------------------------------------------------------
// Género del libro
// ---------------------------------------------------------------------------

/**
 * `autoria` de un libro a partir de las personas de su autor. Si a cualquiera le falta el género, el libro queda en
 * `null`: no se presume. Todos del mismo género → ese género; géneros distintos → `mixta`.
 */
export function autoriaDeLibro(personas: PersonaAutor[]): Autoria {
  if (personas.length === 0 || personas.some((p) => p.genero === null)) {
    return null;
  }
  const generos = new Set(personas.map((p) => p.genero));
  return generos.size === 1 ? (personas[0].genero as Genero) : 'mixta';
}

// ---------------------------------------------------------------------------
// Regiones (tabla propia, `asistente-ia/conocimiento/regiones.json`)
// ---------------------------------------------------------------------------

export interface TablaDeRegiones {
  /** Región (subregión M49) → continente y países (ISO 3166-1 alfa-3). */
  regiones: Record<string, { continente: string; paises: string[] }>;
  /** Países sin ISO 3166-1 vigente (históricos): QID → región, anotados a medida que aparecen en los datos. */
  historicos: Record<string, { nombre: string; region: string }>;
}

export interface RegionDePais {
  region: string;
  continente: string;
}

export function cargarRegiones(raiz: string = process.env['LAMBDA_TASK_ROOT'] ?? process.cwd()): TablaDeRegiones {
  return JSON.parse(readFileSync(join(raiz, 'asistente-ia', 'conocimiento', 'regiones.json'), 'utf8')) as TablaDeRegiones;
}

/** Región de un país por su ISO 3166-1 alfa-3 o, si es histórico, por su QID. Un país que no está en la tabla no tiene región. */
export function regionDePais(tabla: TablaDeRegiones, pais: { iso3: string | null; qid: string }): RegionDePais | null {
  if (pais.iso3) {
    for (const [region, { continente, paises }] of Object.entries(tabla.regiones)) {
      if (paises.includes(pais.iso3)) {
        return { region, continente };
      }
    }
  }
  const historico = tabla.historicos[pais.qid];
  if (historico) {
    const continente = tabla.regiones[historico.region]?.continente;
    return continente ? { region: historico.region, continente } : null;
  }
  return null;
}

const sinTildes = (texto: string): string => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Lo que el modelo puede pedir en `region_autor`: las regiones M49 y sus continentes, tal como están en la tabla. */
export function nombresDeRegionesPedibles(tabla: TablaDeRegiones): string[] {
  const continentes = new Set(Object.values(tabla.regiones).map((r) => r.continente));
  return [...Object.keys(tabla.regiones), ...continentes].sort((a, b) => a.localeCompare(b));
}

/**
 * Las regiones M49 a las que se refiere un texto: una región («Asia oriental») es ella misma, un continente
 * («Europa») son todas las suyas. Sin tildes ni mayúsculas. `null` si el texto no es ninguna: un país o un adjetivo
 * («japonés») no se adivina, el modelo debe pedir una región o un continente de la lista.
 */
export function resolverRegionesPedidas(tabla: TablaDeRegiones, texto: string): string[] | null {
  const buscado = sinTildes(texto);
  const porRegion = Object.keys(tabla.regiones).find((r) => sinTildes(r) === buscado);
  if (porRegion) {
    return [porRegion];
  }
  const delContinente = Object.entries(tabla.regiones)
    .filter(([, { continente }]) => sinTildes(continente) === buscado)
    .map(([region]) => region);
  return delContinente.length > 0 ? delContinente : null;
}

/**
 * Las claves de país (`clavePais`) que corresponden a un nombre, sin tildes ni mayúsculas, según el diccionario del
 * índice (clave → nombre en español). Solo hay países que tienen al menos un libro con dato: pedir otro no es un error de
 * ortografía, es un país del que no hay nada verificado. `null` si el nombre no está: no se adivinan gentilicios.
 */
export function resolverPaisesPedidos(diccionario: Record<string, string> | undefined, texto: string): string[] | null {
  const buscado = sinTildes(texto);
  if (!diccionario || buscado === '') {
    return null;
  }
  const claves = Object.entries(diccionario)
    .filter(([, nombre]) => sinTildes(nombre) === buscado)
    .map(([clave]) => clave);
  return claves.length > 0 ? claves : null;
}

/** Problemas de la tabla de regiones (vacío si está bien): un país en dos regiones, un código mal escrito, un histórico con región que no existe. */
export function problemasDeRegiones(tabla: TablaDeRegiones): string[] {
  const problemas: string[] = [];
  const vistos = new Map<string, string>();
  for (const [region, { continente, paises }] of Object.entries(tabla.regiones)) {
    if (!continente) {
      problemas.push(`${region}: falta el continente`);
    }
    for (const iso3 of paises) {
      if (!/^[A-Z]{3}$/.test(iso3)) {
        problemas.push(`${region}: «${iso3}» no es un código ISO alfa-3`);
      } else if (vistos.has(iso3)) {
        problemas.push(`${iso3} está en «${vistos.get(iso3)}» y en «${region}»`);
      } else {
        vistos.set(iso3, region);
      }
    }
  }
  for (const [qid, { region }] of Object.entries(tabla.historicos)) {
    if (!/^Q\d+$/.test(qid)) {
      problemas.push(`histórico «${qid}»: no es un QID`);
    }
    if (!tabla.regiones[region]) {
      problemas.push(`histórico ${qid}: la región «${region}» no existe`);
    }
  }
  return problemas;
}

// ---------------------------------------------------------------------------
// Autoría de un libro para el índice del asistente (T-0051c)
// ---------------------------------------------------------------------------

/** Identidad de un país en el índice: su código ISO 3166-1 alfa-3 o, si ya no existe (URSS, Prusia…), su QID. */
export const clavePais = (pais: PaisRef): string => pais.iso3 ?? pais.qid;

export interface AutoriaParaIndice {
  autoria: Autoria;
  /** Regiones M49 de las personas del libro, sin repetir y en orden alfabético; vacío si no hay dato. */
  regiones: string[];
  /** Países de las personas del libro (`clavePais`), con su nombre en español, sin repetir y por clave; vacío si no hay dato. */
  paises: { clave: string; nombre: string }[];
}

/**
 * Lo que el índice guarda de la autoría de un libro para filtrar ANTES de la similitud. Sin fila, no se presume nada:
 * `autoria: null` y sin regiones. La región sale de las nacionalidades de cada persona y, si una no tiene, de su país de
 * nacimiento; un país que no está en la tabla de regiones no aporta ninguna. Con varios autores el libro lleva la unión
 * de sus regiones: «de una región» significa que al menos uno de sus autores lo es.
 */
export function autoriaParaIndice(fila: FilaAutor | null | undefined, tabla: TablaDeRegiones): AutoriaParaIndice {
  if (!fila) {
    return { autoria: null, regiones: [], paises: [] };
  }
  const regiones = new Set<string>();
  const paisesDelLibro = new Map<string, string>();
  for (const persona of fila.personas) {
    const paises = persona.nacionalidades.length > 0 ? persona.nacionalidades : persona.paisNacimiento ? [persona.paisNacimiento] : [];
    for (const pais of paises) {
      paisesDelLibro.set(clavePais(pais), pais.nombre);
      const region = regionDePais(tabla, pais);
      if (region) {
        regiones.add(region.region);
      }
    }
  }
  return {
    autoria: autoriaDeLibro(fila.personas),
    regiones: [...regiones].sort((a, b) => a.localeCompare(b)),
    paises: [...paisesDelLibro.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([clave, nombre]) => ({ clave, nombre })),
  };
}

// ---------------------------------------------------------------------------
// Fila de la tabla
// ---------------------------------------------------------------------------

/** Motivo por el que una fila no se debe escribir (null si está bien). Es la última barrera antes de DynamoDB. */
export function motivoDeFilaInvalida(fila: FilaAutor): string | null {
  if (fila.autorClave === '' || fila.autorClave !== autorClave(fila.autor)) {
    return 'la clave no corresponde al autor';
  }
  if (fila.personas.length === 0) {
    return 'no tiene personas';
  }
  if (fila.fuente !== 'wikidata' && fila.fuente !== 'manual') {
    return 'fuente desconocida';
  }
  if (!fila.revisadoPor.trim() || !/^\d{4}-\d{2}-\d{2}T/.test(fila.revisadoEn)) {
    return 'una fila sin revisión no se guarda';
  }
  for (const p of fila.personas) {
    if (fila.fuente === 'wikidata' && !(p.qid && /^Q\d+$/.test(p.qid))) {
      return 'una persona de Wikidata necesita su QID';
    }
    if (p.genero !== null && !['mujer', 'hombre', 'no-binario'].includes(p.genero)) {
      return `género inválido: ${String(p.genero)}`;
    }
    for (const año of [p.nacimiento, p.muerte]) {
      if (año !== null && !Number.isInteger(año)) {
        return 'los años son enteros';
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Carga manual desde Editar (T-0051b)
// ---------------------------------------------------------------------------

const GENEROS_VALIDOS: Genero[] = ['mujer', 'hombre', 'no-binario'];

/** Los nombres que contiene la cadena de autor de un libro, en el orden de `personas` de su fila. */
export function nombresDeAutoria(autor: string): string[] {
  const limpio = autor.trim();
  const partes = separarAutores(limpio);
  return partes.length > 0 ? partes.map(nombreBuscable) : [limpio];
}

export type ResultadoAutoriaManual =
  | { tipo: 'fila'; fila: FilaAutor }
  | { tipo: 'sin-cambio'; fila: FilaAutor }
  | { tipo: 'error'; motivo: string };

/**
 * Fila que resulta de que el personal fije a mano el género de cada persona de un autor. **Lo manual gana**: la fila
 * pasa a `manual` y ninguna corrida del script la pisa. Si ya había datos de Wikidata para las mismas personas se
 * conserva todo lo demás (QID, nacionalidades, años, lenguas): corregir un género no borra lo que sí estaba bien. Si no
 * había fila, cada persona se carga solo con su género y nada más. Un género que no cambia no convierte la fila en manual.
 */
export function cargarAutoriaManual(
  autor: string,
  generos: unknown,
  existente: FilaAutor | null,
  revisadoPor: string,
  ahora: string,
): ResultadoAutoriaManual {
  const clave = autorClave(autor);
  if (clave === '') {
    return { tipo: 'error', motivo: 'El libro no tiene autor.' };
  }
  const nombres = nombresDeAutoria(autor);
  if (!Array.isArray(generos) || generos.length !== nombres.length) {
    return { tipo: 'error', motivo: `Este autor tiene ${nombres.length} nombre(s): indica un género (o ninguno) por cada uno.` };
  }
  if (!generos.every((g) => g === null || (GENEROS_VALIDOS as unknown[]).includes(g))) {
    return { tipo: 'error', motivo: `Los géneros válidos son ${GENEROS_VALIDOS.join(', ')}.` };
  }
  const elegidos = generos as (Genero | null)[];
  if (elegidos.every((g) => g === null)) {
    return { tipo: 'error', motivo: 'No hay nada que guardar: para dejar al autor sin datos usa «Quitar datos».' };
  }
  const mismasPersonas = existente !== null && existente.personas.length === nombres.length;
  if (mismasPersonas && existente.personas.every((p, i) => p.genero === elegidos[i])) {
    return { tipo: 'sin-cambio', fila: existente };
  }
  const personas: PersonaAutor[] = nombres.map((nombre, i) =>
    mismasPersonas
      ? { ...existente.personas[i], genero: elegidos[i] }
      : { qid: null, nombre, genero: elegidos[i], nacionalidades: [], paisNacimiento: null, nacimiento: null, muerte: null, lenguas: [] },
  );
  const fila: FilaAutor = {
    autorClave: clave,
    autor: autor.trim(),
    personas,
    fuente: 'manual',
    revisadoPor,
    revisadoEn: ahora,
    consultadoEn: mismasPersonas ? existente.consultadoEn : null,
  };
  const invalida = motivoDeFilaInvalida(fila);
  return invalida ? { tipo: 'error', motivo: invalida } : { tipo: 'fila', fila };
}

// ---------------------------------------------------------------------------
// CSV de revisión (se abre en una hoja de cálculo)
// ---------------------------------------------------------------------------

const campoCsv = (valor: string | number | null | undefined): string => {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  return /[",\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

export function escribirCsv(columnas: string[], filas: Record<string, string | number | null | undefined>[]): string {
  return [columnas.join(','), ...filas.map((fila) => columnas.map((c) => campoCsv(fila[c])).join(','))].join('\n') + '\n';
}

/** Lee un CSV con comillas dobles (campos con comas, saltos de línea y `""`). Devuelve una fila por registro, con los nombres de la cabecera. */
export function leerCsv(texto: string): Record<string, string>[] {
  const registros: string[][] = [];
  let campo = '';
  let registro: string[] = [];
  let entreComillas = false;
  const limpio = texto.replace(/^﻿/, '');
  for (let i = 0; i < limpio.length; i += 1) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        campo += '"';
        i += 1;
      } else if (c === '"') {
        entreComillas = false;
      } else {
        campo += c;
      }
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === ',') {
      registro.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') {
        i += 1;
      }
      registro.push(campo);
      campo = '';
      if (registro.some((x) => x !== '')) {
        registros.push(registro);
      }
      registro = [];
    } else {
      campo += c;
    }
  }
  if (campo !== '' || registro.length > 0) {
    registro.push(campo);
    registros.push(registro);
  }
  const [cabecera, ...resto] = registros;
  return (resto ?? []).map((r) => Object.fromEntries((cabecera ?? []).map((nombre, i) => [nombre.trim(), r[i] ?? ''])));
}
