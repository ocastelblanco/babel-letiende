/**
 * Autoría de un libro (T-0051b, ADR-019): lo que `babel-autores` sabe de quien lo escribe. Solo lo ve el personal.
 * Copia de la forma de `GET /api/libros/:bookId/autoria` (`server/api/lib/autores.ts`).
 */
export type GeneroAutor = 'mujer' | 'hombre' | 'no-binario';

export interface PaisAutor {
  qid: string;
  nombre: string;
  iso3: string | null;
}

export interface PersonaAutor {
  /** `null` si se cargó a mano sin entidad de Wikidata. */
  qid: string | null;
  nombre: string;
  genero: GeneroAutor | null;
  nacionalidades: PaisAutor[];
  paisNacimiento: PaisAutor | null;
  nacimiento: number | null;
  muerte: number | null;
  lenguas: { qid: string; nombre: string }[];
}

export interface FilaAutor {
  autorClave: string;
  autor: string;
  personas: PersonaAutor[];
  fuente: 'wikidata' | 'manual';
  revisadoPor: string;
  revisadoEn: string;
  consultadoEn: string | null;
}

export interface AutoriaLibro {
  autor: string;
  /** Un nombre por persona del campo de autor, en el orden de `fila.personas`. */
  nombres: string[];
  /** `null`: sin dato verificado, y Melquíades no afirma nada de quien escribe el libro. */
  fila: FilaAutor | null;
  autoria: GeneroAutor | 'mixta' | null;
}
