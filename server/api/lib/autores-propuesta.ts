import { autorClave, type FilaAutor, type Genero, type PersonaAutor } from './autores';

/**
 * De la propuesta a la fila (Fase 4c/T-0051, ADR-019). `proponer-autores.mjs` deja, por cada autor, los candidatos que
 * encontró en Wikidata; una persona revisa; `importar-autores.mjs` convierte lo aprobado en filas. Esta es la parte
 * que decide qué se aprueba y qué no, y por eso es pura y está probada: **un candidato nunca se guarda sin una
 * decisión**, salvo el bloque de confianza alta cuando se pide aprobarlo de una vez.
 */

export type Confianza = 'alta' | 'media' | 'baja' | 'varios' | 'ninguna';

/** Un candidato de Wikidata: una persona con sus datos, y si figura con una ocupación de escritor. */
export interface CandidatoAutor extends PersonaAutor {
  qid: string;
  escritor: boolean;
  /** Lo que Wikidata dice de la entidad («escritor colombiano»): solo ayuda a quien revisa, nunca se guarda en la tabla. */
  descripcion?: string | null;
  /** Cómo se encontró: `exacta` (el nombre del inventario es la etiqueta) o `sin-tildes` (solo coincide sin tildes ni letras especiales). Solo orienta la revisión. */
  coincidencia?: 'exacta' | 'sin-tildes';
}

export interface ParteDePropuesta {
  /** El nombre tal como se buscó en Wikidata. */
  nombreBuscado: string;
  candidatos: CandidatoAutor[];
}

export interface PropuestaAutor {
  autorClave: string;
  /** La cadena de autor del inventario. */
  autor: string;
  /** En cuántos libros aparece. */
  libros: number;
  partes: ParteDePropuesta[];
  /** Cuándo se consultó Wikidata (ISO UTC). */
  consultadoEn: string;
  /** Algunos títulos de sus libros en el inventario: sirven para distinguir homónimos al revisar. */
  titulos?: string[];
}

/** Quién es el candidato por defecto de una parte y qué tan seguro es. */
export function evaluarParte(parte: ParteDePropuesta): { confianza: Exclude<Confianza, 'varios'>; porDefecto: CandidatoAutor | null } {
  const escritores = parte.candidatos.filter((c) => c.escritor);
  if (parte.candidatos.length === 0) {
    return { confianza: 'ninguna', porDefecto: null };
  }
  if (escritores.length === 1) {
    return { confianza: 'alta', porDefecto: escritores[0] };
  }
  if (escritores.length === 0) {
    // Una persona sin ocupación de escritor puede ser un homónimo: va a revisión.
    return parte.candidatos.length === 1 ? { confianza: 'media', porDefecto: parte.candidatos[0] } : { confianza: 'baja', porDefecto: null };
  }
  // Varios escritores con el mismo nombre: el género puede coincidir, pero la identidad no, y los demás datos
  // (nacionalidad, época) sí difieren. Nunca hay candidato por defecto: la persona que revisa elige el QID.
  const mismoGenero = new Set(escritores.map((c) => c.genero)).size === 1;
  return { confianza: mismoGenero ? 'media' : 'baja', porDefecto: null };
}

/** Confianza de la fila: un campo con más de un nombre siempre es `varios` y se revisa a mano. */
export function confianzaDe(propuesta: PropuestaAutor): Confianza {
  if (propuesta.partes.length !== 1) {
    return propuesta.partes.length === 0 ? 'ninguna' : 'varios';
  }
  return evaluarParte(propuesta.partes[0]).confianza;
}

export interface OpcionesDeDecision {
  /** Aprueba sin decisión explícita las propuestas de confianza alta (después de revisar una muestra). */
  aprobarAlta: boolean;
  revisadoPor: string;
  /** ISO UTC. */
  ahora: string;
}

export type Resultado = { tipo: 'fila'; fila: FilaAutor } | { tipo: 'omitir'; motivo: string } | { tipo: 'error'; motivo: string };

const GENEROS: Genero[] = ['mujer', 'hombre', 'no-binario'];

const aPersona = ({ escritor: _escritor, descripcion: _descripcion, coincidencia: _coincidencia, ...persona }: CandidatoAutor): PersonaAutor => persona;

const personaManual = (nombre: string, genero: Genero): PersonaAutor => ({
  qid: null,
  nombre,
  genero,
  nacionalidades: [],
  paisNacimiento: null,
  nacimiento: null,
  muerte: null,
  lenguas: [],
});

function fila(propuesta: PropuestaAutor, personas: PersonaAutor[], fuente: FilaAutor['fuente'], o: OpcionesDeDecision): Resultado {
  return {
    tipo: 'fila',
    fila: {
      autorClave: autorClave(propuesta.autor),
      autor: propuesta.autor,
      personas,
      fuente,
      revisadoPor: o.revisadoPor,
      revisadoEn: o.ahora,
      consultadoEn: fuente === 'wikidata' ? propuesta.consultadoEn : null,
    },
  };
}

/**
 * Convierte la decisión de la persona que revisa en una fila (o en la razón de no escribir nada):
 * - vacía: se omite, salvo confianza alta con `aprobarAlta`;
 * - `ok`: acepta lo propuesto (todas las partes deben tener un candidato por defecto);
 * - `no`: se omite a propósito;
 * - `qid:Q1` o `qid:Q1+Q2`: un QID por parte, y cada uno tiene que ser un candidato de esa parte. En lugar de un QID puede ir
 *   un género (`qid:Q905+mujer+hombre`) para quien no tiene entidad: esa persona se carga a mano y la fila queda `manual`;
 * - `manual:mujer` o `manual:mujer+hombre`: un género por parte, sin entidad de Wikidata (`fuente: manual`).
 */
export function aplicarDecision(propuesta: PropuestaAutor, decision: string, o: OpcionesDeDecision): Resultado {
  const texto = decision.trim();
  const evaluadas = propuesta.partes.map(evaluarParte);

  if (texto === '') {
    return o.aprobarAlta && propuesta.partes.length === 1 && evaluadas[0].confianza === 'alta'
      ? fila(propuesta, [aPersona(evaluadas[0].porDefecto as CandidatoAutor)], 'wikidata', o)
      : { tipo: 'omitir', motivo: 'sin decisión' };
  }
  if (texto === 'no') {
    return { tipo: 'omitir', motivo: 'descartado en la revisión' };
  }
  if (texto === 'ok') {
    if (evaluadas.length === 0 || evaluadas.some((e) => e.porDefecto === null)) {
      return { tipo: 'error', motivo: '«ok» exige un candidato propuesto en cada nombre; usa «qid:» o «manual:»' };
    }
    return fila(propuesta, evaluadas.map((e) => aPersona(e.porDefecto as CandidatoAutor)), 'wikidata', o);
  }
  const ficha = '(?:Q\\d+|mujer|hombre|no-binario)';
  const fichas = new RegExp(`^qid:(${ficha}(?:\\+${ficha})*)$`).exec(texto)?.[1].split('+');
  if (fichas) {
    if (fichas.length !== propuesta.partes.length) {
      return { tipo: 'error', motivo: `hay ${propuesta.partes.length} nombre(s) y diste ${fichas.length}: un QID (o un género, si lo cargas a mano) por nombre` };
    }
    const personas: PersonaAutor[] = [];
    for (const [i, ficha] of fichas.entries()) {
      if ((GENEROS as string[]).includes(ficha)) {
        personas.push(personaManual(propuesta.partes[i].nombreBuscado, ficha as Genero));
        continue;
      }
      const candidato = propuesta.partes[i].candidatos.find((c) => c.qid === ficha);
      if (!candidato) {
        return { tipo: 'error', motivo: `${ficha} no es un candidato de «${propuesta.partes[i].nombreBuscado}»` };
      }
      personas.push(aPersona(candidato));
    }
    // Una sola persona cargada a mano hace que la fila entera sea manual: ninguna corrida del script la pisa.
    return fila(propuesta, personas, personas.some((p) => p.qid === null) ? 'manual' : 'wikidata', o);
  }
  const generos = /^manual:([a-z-]+(?:\+[a-z-]+)*)$/.exec(texto)?.[1].split('+');
  if (generos) {
    if (generos.length !== Math.max(1, propuesta.partes.length)) {
      return { tipo: 'error', motivo: `hay ${Math.max(1, propuesta.partes.length)} nombre(s) y diste ${generos.length} género(s)` };
    }
    if (!generos.every((g): g is Genero => (GENEROS as string[]).includes(g))) {
      return { tipo: 'error', motivo: `los géneros válidos son ${GENEROS.join(', ')}` };
    }
    const nombres = propuesta.partes.length > 0 ? propuesta.partes.map((p) => p.nombreBuscado) : [propuesta.autor];
    const personas: PersonaAutor[] = generos.map((genero, i) => personaManual(nombres[i], genero));
    return fila(propuesta, personas, 'manual', o);
  }
  return { tipo: 'error', motivo: `decisión no reconocida: «${texto}» (usa ok, no, qid:Q… o manual:género)` };
}
