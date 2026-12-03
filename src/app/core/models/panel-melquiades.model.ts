/** Contrato de `GET /api/asistente/panel` (Fase 8, T-0080a). Copia local de `server/api/lib/panel-asistente.ts`. */
export interface ResumenDiaPanel {
  dia: string;
  respuestas: number;
  visitantes: number;
  costoMicroUsd: number;
  gastoControlMicroUsd: number | null;
  positivas: number;
  negativas: number;
}

export interface TotalesPanel {
  respuestas: number;
  visitantesDia: number;
  costoMicroUsd: number;
  costoPorRespuestaMicroUsd: number | null;
  latenciaP50Ms: number | null;
  latenciaP95Ms: number | null;
  tokensEntrada: number;
  tokensSalida: number;
  tokensEmbeddings: number;
  positivas: number;
  negativas: number;
  sinValorar: number;
  porcentajePositivas: number | null;
  sinResultados: number;
  bloqueadas: number;
  sospechaInyeccion: number;
  busquedaForzada: number;
  fallosHerramientas: number;
  tiempoAgotado: number;
}

export interface ResumenVersionPanel {
  versionPrompt: string;
  respuestas: number;
  positivas: number;
  negativas: number;
  latenciaP50Ms: number | null;
  costoPorRespuestaMicroUsd: number | null;
}

export interface ResumenRevisionPanel {
  revisadas: number;
  bien: number;
  mal: number;
  inventado: number;
  inventadosPor100: number | null;
  rechazoPor100: number | null;
}

export interface PanelMelquiades {
  revision: ResumenRevisionPanel;
  dias: number;
  desde: string;
  hasta: string;
  porDia: ResumenDiaPanel[];
  totales: TotalesPanel;
  porVersion: ResumenVersionPanel[];
  estado: {
    activoEnEntorno: boolean;
    acceso: 'personal' | 'publico';
    interruptorEncendido: boolean;
    interruptorCambiadoPor: string | null;
    interruptorCambiadoEn: string | null;
    topeDiarioMicroUsd: number;
    mensajesPorVisitanteDia: number;
  };
}
