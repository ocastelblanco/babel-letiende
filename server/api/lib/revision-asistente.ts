import type { RegistroAsistente } from './registro-asistente';

/**
 * Revisión manual de respuestas de Melquíades (Fase 8, T-0080c). El administrador mira una pregunta y los libros
 * que el asistente propuso y da un veredicto. Los veredictos viven en `babel-asistente-revisiones`, tabla aparte:
 * `babel-asistente-registros` es solo de agregar. El veredicto NO guarda el texto de la consulta: solo el
 * `registroId`, el día, el veredicto, una nota corta y quién revisó.
 */

export const VEREDICTOS = ['bien', 'mal', 'inventado'] as const;
export type Veredicto = (typeof VEREDICTOS)[number];
export const MAXIMO_CARACTERES_NOTA = 300;

export interface Revision {
  registroId: string;
  /** Día de Bogotá del registro revisado, para medir por rango sin volver a leer el registro. */
  dia: string;
  veredicto: Veredicto;
  nota: string | null;
  revisadoPor: string;
  revisadoEn: string;
}

export const ATRIBUTOS_REVISION = ['registroId', 'dia', 'veredicto'] as const satisfies readonly (keyof Revision)[];
export type RevisionResumida = Pick<Revision, (typeof ATRIBUTOS_REVISION)[number]>;

/** Atributos del registro que hacen falta para elegir qué revisar y mostrarlo (incluye `consulta`: solo admin). */
export const ATRIBUTOS_CANDIDATO = [
  'registroId',
  'creadoEn',
  'dia',
  'consulta',
  'turnos',
  'bookIdsPropuestos',
  'banderas',
  'valoracion',
] as const satisfies readonly (keyof RegistroAsistente)[];
export type RegistroCandidato = Pick<RegistroAsistente, (typeof ATRIBUTOS_CANDIDATO)[number]>;

export function esVeredicto(valor: unknown): valor is Veredicto {
  return typeof valor === 'string' && (VEREDICTOS as readonly string[]).includes(valor);
}

/** Recorta y limpia la nota; vacía = sin nota. */
export function normalizarNota(valor: unknown): string | null {
  if (typeof valor !== 'string') {
    return null;
  }
  const nota = valor.replace(/\s+/g, ' ').trim().slice(0, MAXIMO_CARACTERES_NOTA);
  return nota === '' ? null : nota;
}

/** Cuanto más alto, antes se revisa: lo valorado en negativo y lo que dejó señales de riesgo. */
function prioridad(r: RegistroCandidato): number {
  const b = r.banderas;
  return (
    (r.valoracion === 'negativa' ? 100 : 0) +
    (b?.descartados > 0 ? 10 : 0) +
    (b?.datosNoVerificados > 0 ? 10 : 0) +
    (b?.fallosHerramientas > 0 ? 5 : 0) +
    (b?.sospechaInyeccion ? 5 : 0) +
    (r.bookIdsPropuestos?.length > 0 ? 1 : 0)
  );
}

/** Registros sin revisar que valen la pena mirar (no los bloqueados), de mayor a menor prioridad y, a igual prioridad, los más nuevos. */
export function ordenarPendientes(registros: RegistroCandidato[], revisados: ReadonlySet<string>): RegistroCandidato[] {
  return registros
    .filter((r) => !revisados.has(r.registroId) && r.banderas?.bloqueado !== true)
    .sort((a, b) => prioridad(b) - prioridad(a) || b.creadoEn.localeCompare(a.creadoEn));
}

export interface ResumenRevision {
  revisadas: number;
  bien: number;
  mal: number;
  inventado: number;
  /** Inventados por cada 100 respuestas revisadas; `null` si aún no hay revisiones. */
  inventadosPor100: number | null;
  /** Mal recomendados (incluye inventados) por cada 100 revisadas. */
  rechazoPor100: number | null;
}

const porCien = (parte: number, total: number): number | null => (total === 0 ? null : Math.round((parte / total) * 1000) / 10);

export function resumirRevisiones(revisiones: RevisionResumida[], dias: readonly string[]): ResumenRevision {
  const enRango = revisiones.filter((r) => dias.includes(r.dia));
  const cuenta = (v: Veredicto) => enRango.filter((r) => r.veredicto === v).length;
  const bien = cuenta('bien');
  const mal = cuenta('mal');
  const inventado = cuenta('inventado');
  return {
    revisadas: enRango.length,
    bien,
    mal,
    inventado,
    inventadosPor100: porCien(inventado, enRango.length),
    rechazoPor100: porCien(mal + inventado, enRango.length),
  };
}
