export type Veredicto = 'bien' | 'mal' | 'inventado';

export interface LibroPropuesto {
  bookId: string;
  titulo: string | null;
  autor: string | null;
}

/** Respuesta por revisar: la pregunta (enmascarada) solo la ve el administrador. */
export interface RespuestaPorRevisar {
  registroId: string;
  dia: string;
  consulta: string;
  turnos: number;
  valoracion: 'positiva' | 'negativa' | null;
  banderas: {
    sinResultados: boolean;
    sospechaInyeccion: boolean;
    tiempoAgotado: boolean;
    descartados: number;
    fallosHerramientas: number;
    datosNoVerificados: number;
  };
  libros: LibroPropuesto[];
}

export interface ColaRevision {
  pendientes: number;
  revisadas: number;
  registro: RespuestaPorRevisar | null;
}
