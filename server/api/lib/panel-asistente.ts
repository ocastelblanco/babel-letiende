import { diaDeBogota } from './control-asistente';
import type { RegistroAsistente } from './registro-asistente';

/**
 * Cálculo del panel «Melquíades» (Fase 8, T-0080a). Funciones puras: reciben los registros ya leídos y devuelven
 * cifras; no tocan DynamoDB. Un registro es una respuesta del asistente (no una conversación completa), así que el
 * panel habla de «respuestas». Nunca recibe ni devuelve el texto de las consultas.
 */

/** Atributos que el panel lee de cada registro; `consulta` queda fuera a propósito. */
export const ATRIBUTOS_PANEL = [
  'dia',
  'visitante',
  'versionPrompt',
  'latenciaMs',
  'tokensEntrada',
  'tokensSalida',
  'tokensEmbeddings',
  'costoMicroUsd',
  'banderas',
  'valoracion',
] as const satisfies readonly (keyof RegistroAsistente)[];

export type RegistroParaPanel = Pick<RegistroAsistente, (typeof ATRIBUTOS_PANEL)[number]>;

export const RANGOS_DE_DIAS = [7, 30] as const;
export const RANGO_POR_DEFECTO = 7;

export interface ResumenDia {
  dia: string;
  respuestas: number;
  visitantes: number;
  costoMicroUsd: number;
  /** Gasto que lleva el contador del tope (`gasto#<día>`); `null` si ese día no hay contador. */
  gastoControlMicroUsd: number | null;
  positivas: number;
  negativas: number;
}

export interface TotalesPanel {
  respuestas: number;
  /** Suma de visitantes distintos por día: el identificador cambia cada día, así que no se pueden unir entre días. */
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
  /** Positivas sobre las valoradas (0 a 100); `null` si nadie valoró. */
  porcentajePositivas: number | null;
  sinResultados: number;
  bloqueadas: number;
  sospechaInyeccion: number;
  busquedaForzada: number;
  fallosHerramientas: number;
  tiempoAgotado: number;
}

export interface ResumenVersion {
  versionPrompt: string;
  respuestas: number;
  positivas: number;
  negativas: number;
  latenciaP50Ms: number | null;
  costoPorRespuestaMicroUsd: number | null;
}

export interface Panel {
  dias: number;
  desde: string;
  hasta: string;
  porDia: ResumenDia[];
  totales: TotalesPanel;
  porVersion: ResumenVersion[];
}

/** Percentil por rango más cercano; `null` si no hay datos. */
export function percentil(valores: number[], p: number): number | null {
  if (valores.length === 0) {
    return null;
  }
  const ordenados = [...valores].sort((a, b) => a - b);
  const posicion = Math.max(1, Math.ceil((p / 100) * ordenados.length));
  return ordenados[Math.min(posicion, ordenados.length) - 1];
}

/** `dias` días de Bogotá terminando hoy, del más antiguo al más reciente. */
export function diasDelRango(ahoraMs: number, dias: number): string[] {
  const lista: string[] = [];
  for (let atras = dias - 1; atras >= 0; atras--) {
    lista.push(diaDeBogota(ahoraMs - atras * 86_400_000));
  }
  return lista;
}

/** Lee `?dias=` y devuelve 7 o 30; cualquier otro valor cae en el rango por defecto. */
export function leerRango(valor: string | undefined): number {
  const numero = Number(valor);
  return (RANGOS_DE_DIAS as readonly number[]).includes(numero) ? numero : RANGO_POR_DEFECTO;
}

function promedioEntero(total: number, cantidad: number): number | null {
  return cantidad === 0 ? null : Math.round(total / cantidad);
}

function suma(registros: RegistroParaPanel[], campo: 'tokensEntrada' | 'tokensSalida' | 'tokensEmbeddings' | 'costoMicroUsd'): number {
  return registros.reduce((acumulado, r) => acumulado + (r[campo] ?? 0), 0);
}

export function calcularPanel(
  registros: RegistroParaPanel[],
  gastoControlPorDia: Record<string, number | null>,
  ahoraMs: number,
  dias: number,
): Panel {
  const lista = diasDelRango(ahoraMs, dias);
  const enRango = registros.filter((r) => lista.includes(r.dia));

  const porDia = lista.map((dia): ResumenDia => {
    const delDia = enRango.filter((r) => r.dia === dia);
    return {
      dia,
      respuestas: delDia.length,
      visitantes: new Set(delDia.map((r) => r.visitante)).size,
      costoMicroUsd: suma(delDia, 'costoMicroUsd'),
      gastoControlMicroUsd: gastoControlPorDia[dia] ?? null,
      positivas: delDia.filter((r) => r.valoracion === 'positiva').length,
      negativas: delDia.filter((r) => r.valoracion === 'negativa').length,
    };
  });

  const positivas = enRango.filter((r) => r.valoracion === 'positiva').length;
  const negativas = enRango.filter((r) => r.valoracion === 'negativa').length;
  const latencias = enRango.map((r) => r.latenciaMs).filter((l) => typeof l === 'number');
  const costoTotal = suma(enRango, 'costoMicroUsd');
  const contar = (acierta: (r: RegistroParaPanel) => boolean): number => enRango.filter(acierta).length;

  const totales: TotalesPanel = {
    respuestas: enRango.length,
    visitantesDia: porDia.reduce((acumulado, d) => acumulado + d.visitantes, 0),
    costoMicroUsd: costoTotal,
    costoPorRespuestaMicroUsd: promedioEntero(costoTotal, enRango.length),
    latenciaP50Ms: percentil(latencias, 50),
    latenciaP95Ms: percentil(latencias, 95),
    tokensEntrada: suma(enRango, 'tokensEntrada'),
    tokensSalida: suma(enRango, 'tokensSalida'),
    tokensEmbeddings: suma(enRango, 'tokensEmbeddings'),
    positivas,
    negativas,
    sinValorar: enRango.length - positivas - negativas,
    porcentajePositivas: positivas + negativas === 0 ? null : Math.round((positivas / (positivas + negativas)) * 1000) / 10,
    sinResultados: contar((r) => r.banderas?.sinResultados === true),
    bloqueadas: contar((r) => r.banderas?.bloqueado === true),
    sospechaInyeccion: contar((r) => r.banderas?.sospechaInyeccion === true),
    busquedaForzada: contar((r) => r.banderas?.busquedaForzada != null),
    fallosHerramientas: contar((r) => (r.banderas?.fallosHerramientas ?? 0) > 0),
    tiempoAgotado: contar((r) => r.banderas?.tiempoAgotado === true),
  };

  const versiones = [...new Set(enRango.map((r) => r.versionPrompt))].sort();
  const porVersion = versiones.map((versionPrompt): ResumenVersion => {
    const deVersion = enRango.filter((r) => r.versionPrompt === versionPrompt);
    return {
      versionPrompt,
      respuestas: deVersion.length,
      positivas: deVersion.filter((r) => r.valoracion === 'positiva').length,
      negativas: deVersion.filter((r) => r.valoracion === 'negativa').length,
      latenciaP50Ms: percentil(
        deVersion.map((r) => r.latenciaMs).filter((l) => typeof l === 'number'),
        50,
      ),
      costoPorRespuestaMicroUsd: promedioEntero(suma(deVersion, 'costoMicroUsd'), deVersion.length),
    };
  });

  return { dias, desde: lista[0], hasta: lista[lista.length - 1], porDia, totales, porVersion };
}
