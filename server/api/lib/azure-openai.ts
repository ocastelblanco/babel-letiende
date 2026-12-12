import {
  ErrorProveedorLlm,
  type DocumentoParaIncrustar,
  type LlamadaHerramienta,
  type PeticionGeneracion,
  type ProveedorLlm,
  type ResultadoGeneracion,
  type ResultadoIncrustacion,
} from './proveedor-llm';

/**
 * Implementación de `ProveedorLlm` sobre Azure (Foundry Models) con la ruta `/openai/v1/`.
 *
 * Sirve para comparar modelos (ADR-015, Fase 9): producción sigue en Gemini. La ruta `/openai/v1/`
 * es compatible con Chat Completions de OpenAI, usa versionado implícito (no lleva `api-version`) y el
 * campo `model` recibe el NOMBRE DEL DESPLIEGUE que se eligió en el portal, no el del modelo.
 *
 * Lo que NO se verificó contra la API real todavía (se comprueba al tener un despliegue con cuota):
 * - qué modelos aceptan `response_format: json_schema` (si no, usar `formatoSalida`);
 * - qué modelos aceptan `max_completion_tokens` en lugar de `max_tokens` (`parametroMaximoTokens`);
 * - qué modelos aceptan `reasoning_effort` (`enviarRazonamiento`).
 * Cada una de esas diferencias es una opción explícita, no un secreto del código.
 *
 * Los embeddings NO se implementan aquí: el índice de libros está hecho con Gemini y mezclar espacios
 * vectoriales falsearía la búsqueda. Se delega en el proveedor de embeddings que se pase.
 * La clave viaja solo en la cabecera `api-key`; nunca en la URL ni en logs.
 */

const TIMEOUT_MS = 30_000;
const REINTENTOS_MAXIMOS = 2;
const PAUSA_BASE_MS = 500;
/** Por debajo de esto, un intento más no alcanza a recibir una respuesta. */
export const MINIMO_MS_POR_INTENTO_AZURE = 4_000;
/** La clave solo se envía a hosts de Azure: un endpoint mal escrito no puede sacarla a otro servidor. */
const SUFIJOS_HOST_PERMITIDOS = ['.openai.azure.com', '.cognitiveservices.azure.com', '.services.ai.azure.com'];

export type FormatoSalida = 'json_schema' | 'json_object' | 'ninguno';

export interface OpcionesAzure {
  claveApi: string;
  /** `https://<recurso>.openai.azure.com/openai/v1`. */
  endpoint: string;
  /** Nombre del despliegue (el que se eligió al implementar el modelo). */
  despliegue: string;
  /** Proveedor al que se delegan los embeddings (el índice está hecho con Gemini). */
  proveedorEmbeddings: ProveedorLlm;
  /**
   * Cómo pedir JSON: `json_schema` (con el esquema), `json_object` (solo «es JSON») o `ninguno`.
   * En las dos últimas el esquema se agrega a las instrucciones, para que el modelo lo conozca.
   */
  formatoSalida?: FormatoSalida;
  parametroMaximoTokens?: 'max_completion_tokens' | 'max_tokens';
  /** Envía `reasoning_effort` según `nivelPensamiento`. Solo para modelos de razonamiento que lo admitan. */
  enviarRazonamiento?: boolean;
  /**
   * Quita la cerca de Markdown (```json … ```) que algunos modelos ponen alrededor del JSON. Solo cambia el
   * envoltorio: lo de adentro lo valida igual quien llama.
   */
  quitarCercasMarkdown?: boolean;
  timeoutMs?: number;
  reintentosMaximos?: number;
  fechaLimiteMs?: number;
  /** Para pruebas. */
  fetchImpl?: typeof fetch;
  esperar?: (ms: number) => Promise<void>;
  ahora?: () => number;
}

interface LlamadaDeHerramientaApi {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: string };
}

interface MensajeAsistenteApi {
  role?: string;
  content?: string | null;
  tool_calls?: LlamadaDeHerramientaApi[];
}

interface RespuestaChat {
  choices?: { message?: MensajeAsistenteApi; finish_reason?: string | null }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    completion_tokens_details?: { reasoning_tokens?: number };
  };
}

const esperarReal = (ms: number): Promise<void> =>
  new Promise((resolver) => setTimeout(resolver, ms));

/** Valida que el endpoint sea HTTPS y de Azure, y le quita la barra final. */
function normalizarEndpoint(endpoint: string): string {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new ErrorProveedorLlm('El endpoint de Azure no es una URL válida.', null, null, false);
  }
  const hostPermitido = SUFIJOS_HOST_PERMITIDOS.some((sufijo) => url.hostname.endsWith(sufijo));
  if (url.protocol !== 'https:' || !hostPermitido) {
    throw new ErrorProveedorLlm(
      'El endpoint de Azure debe ser HTTPS y de un dominio de Azure.',
      null,
      null,
      false,
    );
  }
  return endpoint.replace(/\/+$/, '');
}

export class ProveedorAzure implements ProveedorLlm {
  readonly nombre = 'azure';
  readonly modeloTexto: string;
  private readonly endpoint: string;
  private readonly claveApi: string;
  private readonly embeddings: ProveedorLlm;
  private readonly formatoSalida: FormatoSalida;
  private readonly parametroMaximoTokens: 'max_completion_tokens' | 'max_tokens';
  private readonly enviarRazonamiento: boolean;
  private readonly quitarCercasMarkdown: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly esperar: (ms: number) => Promise<void>;
  private readonly timeoutMs: number;
  private readonly reintentosMaximos: number;
  private readonly fechaLimiteMs: number | null;
  private readonly ahora: () => number;

  constructor(opciones: OpcionesAzure) {
    if (!opciones.claveApi) {
      throw new ErrorProveedorLlm('Falta la clave de la API de Azure.', null, null, false);
    }
    if (!opciones.despliegue) {
      throw new ErrorProveedorLlm('Falta el nombre del despliegue de Azure.', null, null, false);
    }
    this.endpoint = normalizarEndpoint(opciones.endpoint);
    this.claveApi = opciones.claveApi;
    this.modeloTexto = opciones.despliegue;
    this.embeddings = opciones.proveedorEmbeddings;
    this.formatoSalida = opciones.formatoSalida ?? 'json_schema';
    this.parametroMaximoTokens = opciones.parametroMaximoTokens ?? 'max_completion_tokens';
    this.enviarRazonamiento = opciones.enviarRazonamiento ?? false;
    this.quitarCercasMarkdown = opciones.quitarCercasMarkdown ?? false;
    this.fetchImpl = opciones.fetchImpl ?? fetch;
    this.esperar = opciones.esperar ?? esperarReal;
    this.timeoutMs = opciones.timeoutMs ?? TIMEOUT_MS;
    this.reintentosMaximos = opciones.reintentosMaximos ?? REINTENTOS_MAXIMOS;
    this.fechaLimiteMs = opciones.fechaLimiteMs ?? null;
    this.ahora = opciones.ahora ?? Date.now;
  }

  get modeloEmbeddings(): string {
    return this.embeddings.modeloEmbeddings;
  }

  incrustarDocumentos(documentos: DocumentoParaIncrustar[]): Promise<ResultadoIncrustacion> {
    return this.embeddings.incrustarDocumentos(documentos);
  }

  incrustarConsulta(consulta: string): Promise<ResultadoIncrustacion> {
    return this.embeddings.incrustarConsulta(consulta);
  }

  private tiempoParaIntento(pausaMs: number): number | null {
    if (this.fechaLimiteMs === null) {
      return this.timeoutMs;
    }
    const restante = this.fechaLimiteMs - this.ahora() - pausaMs;
    return restante < MINIMO_MS_POR_INTENTO_AZURE ? null : Math.min(this.timeoutMs, restante);
  }

  async generarJson(peticion: PeticionGeneracion): Promise<ResultadoGeneracion> {
    const forzadas = peticion.forzarHerramientas ?? [];
    const forzando = forzadas.length > 0;
    // Con el formato sin esquema, el modelo solo conoce la forma de la respuesta por las instrucciones.
    const instrucciones =
      this.formatoSalida === 'json_schema'
        ? peticion.instrucciones
        : `${peticion.instrucciones}\n\nResponde SOLO con un objeto JSON que cumpla este esquema:\n${JSON.stringify(
            peticion.esquemaSalida,
          )}`;
    // Forzar una herramienta: se dejan disponibles solo las permitidas y se exige llamar a alguna.
    const herramientas = (peticion.herramientas ?? []).filter(
      (herramienta) => !forzando || forzadas.includes(herramienta.nombre),
    );

    const cuerpo: Record<string, unknown> = {
      model: this.modeloTexto,
      messages: [
        { role: 'system', content: instrucciones },
        ...peticion.mensajes.map((mensaje) => ({
          role: mensaje.rol === 'usuario' ? 'user' : 'assistant',
          content: mensaje.texto,
        })),
        // Cada vuelta: el mensaje del modelo (con sus `tool_calls`) se reenvía TAL CUAL y le siguen los resultados.
        ...(peticion.rondas ?? []).flatMap((ronda) => [
          ...ronda.pasosDelModelo,
          ...ronda.resultados.map((resultado) => ({
            role: 'tool',
            tool_call_id: resultado.llamadaId,
            content: resultado.contenido,
          })),
        ]),
      ],
      [this.parametroMaximoTokens]: peticion.maximoTokensSalida,
    };
    if (herramientas.length > 0) {
      cuerpo['tools'] = herramientas.map((herramienta) => ({
        type: 'function',
        function: {
          name: herramienta.nombre,
          description: herramienta.descripcion,
          parameters: herramienta.parametros,
        },
      }));
      if (forzando) {
        cuerpo['tool_choice'] = 'required';
      }
    }
    // Con una herramienta forzada la respuesta es una llamada, no JSON: ese formato va en la vuelta siguiente.
    if (!forzando && this.formatoSalida === 'json_schema') {
      cuerpo['response_format'] = {
        type: 'json_schema',
        json_schema: { name: 'respuesta', strict: false, schema: peticion.esquemaSalida },
      };
    } else if (!forzando && this.formatoSalida === 'json_object') {
      cuerpo['response_format'] = { type: 'json_object' };
    }
    if (this.enviarRazonamiento) {
      cuerpo['reasoning_effort'] = peticion.nivelPensamiento ?? 'low';
    }

    let respuesta: RespuestaChat;
    try {
      respuesta = await this.llamar<RespuestaChat>('/chat/completions', cuerpo);
    } catch (error) {
      // El filtro de contenido de Azure rechaza la entrada con HTTP 400 `content_filter`: es un bloqueo, no un fallo.
      if (error instanceof ErrorProveedorLlm && error.codigo === 'content_filter') {
        return {
          texto: '',
          tokensEntrada: 0,
          tokensSalida: 0,
          tokensPensamiento: 0,
          bloqueado: true,
          truncado: false,
          modelo: this.modeloTexto,
          llamadas: [],
          pasosDelModelo: [],
        };
      }
      throw error;
    }

    const eleccion = respuesta.choices?.[0];
    const mensaje: MensajeAsistenteApi = eleccion?.message ?? {};
    const llamadas: LlamadaHerramienta[] = (mensaje.tool_calls ?? []).flatMap((llamada) =>
      typeof llamada.id === 'string' && typeof llamada.function?.name === 'string'
        ? [
            {
              id: llamada.id,
              nombre: llamada.function.name,
              argumentos: analizarArgumentos(llamada.function.arguments),
            },
          ]
        : [],
    );
    const textoCrudo = typeof mensaje.content === 'string' ? mensaje.content : '';
    const texto = this.quitarCercasMarkdown ? quitarCercas(textoCrudo) : textoCrudo;
    const uso = respuesta.usage ?? {};
    const finalizacion = eleccion?.finish_reason ?? null;
    return {
      texto,
      tokensEntrada: uso.prompt_tokens ?? 0,
      // `completion_tokens` ya incluye el razonamiento (se factura como salida).
      tokensSalida: uso.completion_tokens ?? 0,
      tokensPensamiento: uso.completion_tokens_details?.reasoning_tokens ?? 0,
      bloqueado: finalizacion === 'content_filter',
      truncado: finalizacion === 'length',
      modelo: this.modeloTexto,
      llamadas,
      // Solo hay paso del modelo si pidió herramientas: es lo que hay que reenviar en la ronda siguiente.
      pasosDelModelo: llamadas.length > 0 ? [{ ...mensaje, role: 'assistant' }] : [],
    };
  }

  private async llamar<T>(ruta: string, cuerpo: unknown): Promise<T> {
    let ultimo: ErrorProveedorLlm | null = null;
    for (let intento = 0; intento <= this.reintentosMaximos; intento += 1) {
      const pausa = intento > 0 ? PAUSA_BASE_MS * 2 ** (intento - 1) : 0;
      const tiempo = this.tiempoParaIntento(pausa);
      if (tiempo === null) {
        ultimo ??= new ErrorProveedorLlm('No quedó tiempo para llamar a Azure.', null, null, true);
        break;
      }
      if (pausa > 0) {
        await this.esperar(pausa);
      }
      try {
        const respuesta = await this.fetchImpl(`${this.endpoint}${ruta}`, {
          method: 'POST',
          headers: { 'api-key': this.claveApi, 'Content-Type': 'application/json' },
          body: JSON.stringify(cuerpo),
          signal: AbortSignal.timeout(tiempo),
        });
        if (respuesta.ok) {
          return (await respuesta.json()) as T;
        }
        ultimo = await this.errorDeRespuesta(respuesta);
      } catch (error) {
        ultimo =
          error instanceof ErrorProveedorLlm
            ? error
            : new ErrorProveedorLlm('No se pudo conectar con Azure.', null, null, true);
      }
      if (!ultimo.reintentable) {
        break;
      }
    }
    throw ultimo ?? new ErrorProveedorLlm('Fallo desconocido de Azure.', null, null, false);
  }

  private async errorDeRespuesta(respuesta: Response): Promise<ErrorProveedorLlm> {
    let codigo: string | null = null;
    try {
      const cuerpo = (await respuesta.json()) as {
        error?: { code?: unknown };
        choices?: { finish_reason?: unknown }[];
      };
      codigo = typeof cuerpo.error?.code === 'string' ? cuerpo.error.code : null;
      // Verificado (11/12/2026): el filtro «Jailbreak» de Azure rechaza la entrada con HTTP 400 y el aviso NO va en
      // `error.code`, sino en `choices[0].finish_reason: content_filter` dentro de un cuerpo de respuesta normal.
      if (codigo === null && cuerpo.choices?.[0]?.finish_reason === 'content_filter') {
        codigo = 'content_filter';
      }
    } catch {
      // cuerpo no JSON: basta con el estado HTTP
    }
    // Solo se conserva el estado y el código: el texto del error no se reenvía a quien llama ni a los logs.
    const reintentable = respuesta.status === 429 || respuesta.status >= 500;
    return new ErrorProveedorLlm(
      `Azure respondió HTTP ${respuesta.status}${codigo ? ` (${codigo})` : ''}.`,
      respuesta.status,
      codigo,
      reintentable,
    );
  }
}

/** Devuelve el contenido de una cerca ```json … ``` que envuelve TODO el texto; si no hay cerca, el texto igual. */
function quitarCercas(texto: string): string {
  const cerca = /^\s*```(?:json)?[ \t]*\r?\n?([\s\S]*?)\r?\n?```\s*$/i.exec(texto);
  return cerca ? cerca[1].trim() : texto;
}

/** Lo que escribe el modelo no es de fiar: un texto que no sea JSON de objeto se trata como «sin argumentos». */
function analizarArgumentos(texto: string | undefined): Record<string, unknown> {
  if (typeof texto !== 'string') {
    return {};
  }
  try {
    const valor: unknown = JSON.parse(texto);
    return valor && typeof valor === 'object' && !Array.isArray(valor)
      ? (valor as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * Construye el proveedor desde el entorno: `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT` y
 * `AZURE_OPENAI_DEPLOYMENT` (o `despliegue`). Los embeddings se delegan al proveedor que se pase.
 */
export function crearProveedorAzure(
  proveedorEmbeddings: ProveedorLlm,
  entorno: NodeJS.ProcessEnv = process.env,
  opciones: Partial<Omit<OpcionesAzure, 'claveApi' | 'endpoint' | 'proveedorEmbeddings'>> = {},
): ProveedorAzure {
  return new ProveedorAzure({
    ...opciones,
    claveApi: entorno['AZURE_OPENAI_API_KEY'] ?? '',
    endpoint: entorno['AZURE_OPENAI_ENDPOINT'] ?? '',
    despliegue: opciones.despliegue ?? entorno['AZURE_OPENAI_DEPLOYMENT'] ?? '',
    proveedorEmbeddings,
  });
}
