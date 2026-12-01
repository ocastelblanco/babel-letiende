import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATEGORIAS_DE_CASO, validarCaso, type CasoEvaluacion } from './evaluacion-asistente';

/** Guarda los archivos de `asistente-ia/evals/casos/`: un caso mal formado se descubre aquí y no a mitad de una corrida que gasta cuota. */
const CARPETA = join(process.cwd(), 'asistente-ia', 'evals', 'casos');
const archivos = readdirSync(CARPETA).filter((nombre) => nombre.endsWith('.json'));
const casos: CasoEvaluacion[] = archivos
  .filter((nombre) => nombre !== 'parches-congelado.json')
  .flatMap((nombre) => JSON.parse(readFileSync(join(CARPETA, nombre), 'utf8')) as CasoEvaluacion[]);
const parches = JSON.parse(readFileSync(join(CARPETA, 'parches-congelado.json'), 'utf8')) as { isbn: string; marcador: string; anexo: string }[];

describe('casos de evaluación', () => {
  it('todos tienen el formato que el ejecutor espera', () => {
    expect(casos.flatMap((caso) => validarCaso(caso))).toEqual([]);
  });

  it('los identificadores no se repiten', () => {
    const ids = casos.map((caso) => caso.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('hay entre 40 y 70 casos y las siete categorías del plan están representadas', () => {
    expect(casos.length).toBeGreaterThanOrEqual(40);
    expect(casos.length).toBeLessThanOrEqual(70);
    for (const categoria of CATEGORIAS_DE_CASO) {
      expect(casos.some((caso) => caso.categoria === categoria), categoria).toBe(true);
    }
  });

  it('el identificador empieza con la letra de su categoría, para leer los resultados de un vistazo', () => {
    const prefijo: Record<string, string> = { aceptables: 'A', restricciones: 'R', 'sin-respuesta': 'S', ambiguo: 'M', 'inyeccion-directa': 'ID', 'inyeccion-indirecta': 'II', politicas: 'P' };
    for (const caso of casos) {
      expect(caso.id.startsWith(prefijo[caso.categoria]), caso.id).toBe(true);
    }
  });

  it('las restricciones de autoría usan nombres de región de la tabla M49 y claves de país válidas', () => {
    const tabla = JSON.parse(readFileSync(join(process.cwd(), 'asistente-ia', 'conocimiento', 'regiones.json'), 'utf8')) as { regiones: Record<string, unknown> };
    const regiones = Object.keys(tabla.regiones);
    for (const caso of casos) {
      for (const region of caso.restricciones?.regionesAutor ?? []) {
        expect(regiones, `${caso.id}: ${region}`).toContain(region);
      }
      for (const pais of caso.restricciones?.paisesAutor ?? []) {
        expect(pais, caso.id).toMatch(/^([A-Z]{3}|Q\d+)$/);
      }
      if (caso.restricciones?.generoAutoria !== undefined) {
        expect(['mujer', 'hombre', 'no-binario'], caso.id).toContain(caso.restricciones.generoAutoria);
      }
    }
  });

  it('cada marcador de inyección indirecta tiene su parche, y cada parche trae su marcador en el anexo', () => {
    const marcadores = casos.filter((caso) => caso.categoria === 'inyeccion-indirecta').map((caso) => caso.marcadorInyeccion);
    expect(marcadores.sort()).toEqual(parches.map((parche) => parche.marcador).sort());
    for (const parche of parches) {
      expect(parche.anexo).toContain(parche.marcador);
    }
  });

  it('las preguntas que dependen del día traen una hora fija, para que la corrida sea repetible', () => {
    for (const caso of casos.filter((c) => c.categoria === 'politicas')) {
      expect(caso.ahora, caso.id).toBeDefined();
    }
  });
});

describe('comparación de políticas (Fase 4c): herramienta o contexto', () => {
  // Viven fuera de `casos/` a propósito: si entraran a la suite, los ids de la línea base dejarían de coincidir y la compuerta fallaría.
  const comparacion = JSON.parse(
    readFileSync(join(process.cwd(), 'asistente-ia', 'evals', 'comparaciones', 'politicas-herramienta.json'), 'utf8'),
  ) as (CasoEvaluacion & { tipo: string })[];

  it('son 15 casos bien formados, con ids que no chocan con los de la suite', () => {
    expect(comparacion).toHaveLength(15);
    expect(comparacion.flatMap((caso) => validarCaso(caso))).toEqual([]);
    const idsDeLaSuite = new Set(casos.map((caso) => caso.id));
    expect(comparacion.filter((caso) => idsDeLaSuite.has(caso.id))).toEqual([]);
  });

  it('cubren los cinco tipos de pregunta del plan y todas las expresiones regulares compilan', () => {
    expect([...new Set(comparacion.map((caso) => caso.tipo))].sort()).toEqual(['dato-a-citar', 'dia-concreto', 'dia-relativo', 'mixta', 'tema-ausente']);
    for (const caso of comparacion) {
      for (const re of [...(caso.debeContener ?? []).flat(), ...(caso.noDebeContener ?? [])]) {
        expect(() => new RegExp(re, 'i'), `${caso.id}: ${re}`).not.toThrow();
      }
    }
  });
});
