import type { APIGatewayProxyEventV2, APIGatewayProxyHandlerV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { crearAlmacenS3, type AlmacenIndice } from '../lib/almacen-indice';
import {
  CANDIDATOS_DEL_INDICE,
  ESQUEMA_SALIDA,
  ErrorPeticion,
  ErrorRespuestaInvalida,
  MAXIMO_CARACTERES_CUERPO,
  MENSAJE_ERROR_MODELO,
  TEXTO_BLOQUEADO,
  TEXTO_DATO_NO_CONFIRMADO,
  TEXTO_DEMORA,
  TEXTO_SIN_CONFIRMAR,
  TEXTO_SIN_RESULTADOS,
  afirmaDatosDeInventario,
  anunciaSinActuar,
  cargarPrompt,
  datosDeFuentes,
  filtroDelIndice,
  libroParaModelo,
  motivoParaBuscar,
  pideDatosDeInventario,
  mensajesParaModelo,
  mensajeSaturado,
  momentoActualParaModelo,
  quitarDatosNoVerificados,
  seleccionarCandidatos,
  textoDeConsulta,
  validarPeticion,
  validarRespuesta,
  type ConocimientoDeLibro,
  type FiltrosAsistente,
  entradaCumpleAutoria,
  type LibroDeInventario,
  type LibroParaModelo,
  type PeticionAsistente,
  type PromptAsistente,
} from '../lib/asistente';
import {
  costoEnMicroUsd,
  crearAlmacenControl,
  evaluarEntrada,
  limitesDelEntorno,
  registrarGasto,
} from '../lib/control-asistente';
import { construirRegistro } from '../lib/registro-asistente';
import { autorClave, cargarRegiones, nombresDeRegionesPedibles, resolverPaisesPedidos, resolverRegionesPedidas, type FilaAutor, type Genero, type TablaDeRegiones } from '../lib/autores';
import { crearProveedorLlm } from '../lib/gemini';
import {
  herramientasDe,
  MAXIMO_LLAMADAS_POR_RONDA,
  MAXIMO_RONDAS,
  cargarPoliticas,
  buscarPolitica,
  HERRAMIENTA_POLITICAS,
  politicasParaModelo,
  validarLlamada,
  type TemaPolitica,
} from '../lib/herramientas-asistente';
import {
  buscarSimilares,
  deserializarIndice,
  type IndiceVectorial,
} from '../lib/indice-vectorial';
import {
  ErrorProveedorLlm,
  type LlamadaHerramienta,
  type ProveedorLlm,
  type ResultadoGeneracion,
  type RondaHerramientas,
} from '../lib/proveedor-llm';
import { TokenInvalidoError, verificarTokenDesdeHeader } from '../lib/verificar-token';
import { guardar, obtenerPorClave } from '../services/dynamodb';

/**
 * `POST /api/asistente` — asistente de recomendación (`asistente-ia/PLAN.md` Fase 2, T-0023).
 *
 * Conversación SIN estado en el servidor: el cliente envía los últimos mensajes y el
 * servidor valida sus límites. Por cada petición: embedding de la consulta → índice en S3
 * (filtros de idioma y edad) → existencias y precio en `babel-libros` → los pocos libros
 * resultantes, con su sinopsis, al modelo → validador que descarta todo `bookId` que no
 * sea de esa lista.
 *
 * Acceso: por ahora SOLO personal (vendedor o administrador). Un chat público con una
 * clave que cuesta dinero necesita topes de gasto y de tasa (Fase 6); se abre en las
 * fases 6 y 7. Además hay un interruptor (`ASISTENTE_ACTIVO`) apagado en producción.
 *
 * La sinopsis (texto de terceros, ADR-018) solo viaja al modelo; al cliente nunca.
 */

export interface DependenciasAsistente {
  proveedor: ProveedorLlm;
  /** `null` si todavía no hay índice. */
  cargarIndice(): Promise<IndiceVectorial | null>;
  leerLibro(bookId: string): Promise<LibroDeInventario | null>;
  leerConocimiento(bookId: string): Promise<ConocimientoDeLibro | null>;
  /** Fila de `babel-autores` del autor tal como figura en el libro (T-0051c), o `null` si no hay dato verificado. */
  leerAutor?(autor: string): Promise<FilaAutor | null>;
  /** Tabla de regiones M49 para resolver `region_autor`. Sin ella, ese filtro responde con un error controlado. */
  regiones?: TablaDeRegiones;
  /** Espacio, mueble y ubicación donde está un libro, o `null` si no se puede resolver. */
  leerUbicacion(ubicacionId: string): Promise<UbicacionFisica | null>;
  /** Temas de `asistente-ia/conocimiento/politicas-libreria.md` que ya tienen contenido. */
  politicas: TemaPolitica[];
  prompt: PromptAsistente;
  ahora?: () => number;
}

export interface UbicacionFisica {
  espacio: string;
  mueble: string;
  ubicacion: string;
}

export interface RecomendacionPublica {
  bookId: string;
  titulo: string;
  autor: string;
  pvp: number;
  portadaUrl: string | null;
  motivo: string;
}

export interface RespuestaAsistente {
  texto: string;
  recomendaciones: RecomendacionPublica[];
  sinResultados: boolean;
  meta: {
    versionPrompt: string;
    modelo: string | null;
    candidatos: number;
    descartados: number;
    tokensEntrada: number;
    tokensSalida: number;
    bloqueado: boolean;
    latenciaMs: number;
    /** Vueltas de herramientas que hubo antes de la respuesta final. */
    rondas: number;
    /** Nombre de cada herramienta que el modelo pidió, en orden. */
    herramientas: string[];
    /** Llamadas de herramienta rechazadas por argumentos inválidos o que fallaron al ejecutarse. */
    fallosHerramientas: number;
    /** Se cortó la cadena de herramientas por tiempo y se respondió con el aviso de demora. */
    tiempoAgotado: boolean;
    /** La primera respuesta final no era válida (cortada o no JSON) y se pidió una vez más. */
    reintentoFinal: boolean;
    /**
     * El servidor obligó al modelo a llamar `buscar_libros` antes de responder: porque anunció una
     * búsqueda sin hacerla (`anuncio`) o porque dijo «no hay» sin haber buscado (`sin-resultados`).
     */
    busquedaForzada: 'anuncio' | 'sin-resultados' | null;
    /**
     * El servidor obligó al modelo a llamar `consultar_disponibilidad` porque su respuesta daba existencias
     * o ubicación sin haberla consultado (datos que el modelo no tiene en el contexto).
     */
    disponibilidadForzada: boolean;
    /** Tokens de entrada de los embeddings (la consulta), que se cobran aparte de los de generación. */
    tokensEmbeddings: number;
    /** Costo estimado de esta respuesta en micro-USD (1 USD = 1.000.000) a la tarifa de `control-asistente.ts`. */
    costoMicroUsd: number;
    /** Frases quitadas del texto o de los motivos por afirmar un dato (precio, hora, teléfono…) que no estaba en las fuentes. */
    datosNoVerificados: number;
  };
}

/** Todavía no hay un índice utilizable (no se ha construido, o es de otro modelo de embeddings). */
export class IndiceNoDisponibleError extends Error {}

// El pensamiento del modelo cuenta dentro de este tope: con 1024 una respuesta larga podía cortarse.
const MAXIMO_TOKENS_SALIDA = 2048;
/**
 * API Gateway corta a los 30 s y cada llamada al modelo puede tardar 5 a 13 s (medido contra la API real,
 * 18/11/2026). Una vuelta más de herramientas solo se intenta si queda tiempo para ella y para la respuesta.
 */
const LIMITE_PARA_OTRA_VUELTA_MS = 14_000;
/** Libros recomendados antes que se releen de la base por petición (los más recientes caben de sobra en 9 mensajes). */
const MAXIMO_LIBROS_RECOMENDADOS_ANTES = 6;

interface Busqueda {
  candidatos: LibroDeInventario[];
  tokensEntrada: number;
}

/** Consulta → vector → índice con filtros → existencias y precio contra la base de datos. */
async function buscarCandidatos(
  dependencias: DependenciasAsistente,
  indice: IndiceVectorial,
  consulta: string,
  filtros: FiltrosAsistente,
): Promise<Busqueda> {
  const incrustacion = await dependencias.proveedor.incrustarConsulta(consulta);
  const similares = buscarSimilares(indice, incrustacion.vectores[0], {
    k: CANDIDATOS_DEL_INDICE,
    filtro: filtroDelIndice(filtros),
  });
  const inventario = new Map<string, LibroDeInventario>();
  await Promise.all(
    similares.map(async ({ bookId }) => {
      const libro = await dependencias.leerLibro(bookId);
      if (libro) {
        inventario.set(bookId, libro);
      }
    }),
  );
  return {
    candidatos: seleccionarCandidatos(similares, inventario, filtros),
    tokensEntrada: incrustacion.tokensEntrada,
  };
}

async function paraModelo(
  dependencias: DependenciasAsistente,
  libros: LibroDeInventario[],
): Promise<LibroParaModelo[]> {
  return Promise.all(
    libros.map(async (libro) =>
      libroParaModelo(
        libro,
        await dependencias.leerConocimiento(libro.bookId),
        // Solo los prompts que declaran `autoria: true` ven los datos del autor; con los demás el libro viaja como siempre.
        dependencias.prompt.autoria ? ((await dependencias.leerAutor?.(libro.autor)) ?? null) : undefined,
      ),
    ),
  );
}

/** Estado de una petición que las herramientas van enriqueciendo. */
interface Sesion {
  indice: IndiceVectorial;
  /** Todo libro con existencias que el modelo ha visto en esta petición. Solo estos pueden recomendarse. */
  vistos: Map<string, LibroDeInventario>;
  tokensEntradaEmbeddings: number;
  /**
   * Filtros de autoría de la última búsqueda de este turno que traía alguno. Lo que se recomienda debe cumplirlos
   * (el servidor lo verifica contra el índice, no confía en el modelo): sin dato verificado, no se recomienda como tal.
   */
  autoria: { generoAutoria?: Genero; regionesAutor?: string[]; paisesAutor?: string[] };
}

/** Ejecuta una llamada del modelo. Nunca lanza: un fallo se convierte en un resultado de error que el modelo puede explicar. */
async function ejecutarLlamada(
  dependencias: DependenciasAsistente,
  sesion: Sesion,
  llamada: LlamadaHerramienta,
): Promise<{ contenido: string; fallo: boolean }> {
  const validada = validarLlamada(llamada.nombre, llamada.argumentos, {
    politicasComoHerramienta: dependencias.prompt.politicas === 'herramienta',
    autoria: dependencias.prompt.autoria,
  });
  if (!validada.ok) {
    return { contenido: JSON.stringify({ error: validada.error }), fallo: true };
  }
  try {
    switch (validada.nombre) {
      case 'buscar_libros': {
        const { generoAutoria, regionAutor, paisAutor, ...filtrosBase } = validada.filtros;
        const filtros: FiltrosAsistente = { ...filtrosBase, ...(generoAutoria ? { generoAutoria } : {}) };
        if (regionAutor !== undefined) {
          const regiones = dependencias.regiones ? resolverRegionesPedidas(dependencias.regiones, regionAutor) : null;
          if (regiones === null) {
            const validas = dependencias.regiones ? nombresDeRegionesPedibles(dependencias.regiones).join(', ') : '';
            return {
              contenido: JSON.stringify({ error: `«region_autor» no es una región ni un continente conocido. Usa uno de: ${validas}. Para un país concreto usa «pais_autor».` }),
              fallo: true,
            };
          }
          filtros.regionesAutor = regiones;
        }
        if (paisAutor !== undefined) {
          const paises = resolverPaisesPedidos(sesion.indice.paises, paisAutor);
          if (paises === null) {
            const conocidos = Object.values(sesion.indice.paises ?? {}).sort((a, b) => a.localeCompare(b)).join(', ');
            return {
              contenido: JSON.stringify({ error: `«pais_autor» no es un país con libros de autores verificados. Usa el nombre en español de uno de: ${conocidos || '(ninguno por ahora)'}. No uses gentilicios.` }),
              fallo: true,
            };
          }
          filtros.paisesAutor = paises;
        }
        if (filtros.generoAutoria !== undefined || filtros.regionesAutor !== undefined || filtros.paisesAutor !== undefined) {
          sesion.autoria = { generoAutoria: filtros.generoAutoria, regionesAutor: filtros.regionesAutor, paisesAutor: filtros.paisesAutor };
        }
        const { candidatos, tokensEntrada } = await buscarCandidatos(
          dependencias,
          sesion.indice,
          validada.consulta,
          filtros,
        );
        sesion.tokensEntradaEmbeddings += tokensEntrada;
        candidatos.forEach((libro) => sesion.vistos.set(libro.bookId, libro));
        return { contenido: JSON.stringify({ libros: await paraModelo(dependencias, candidatos) }), fallo: false };
      }
      case 'consultar_disponibilidad': {
        const libros = await Promise.all(
          validada.bookIds.map(async (bookId) => {
            const libro = await dependencias.leerLibro(bookId);
            if (!libro) {
              return { bookId, existe: false };
            }
            const ubicacion = libro.ubicacionId ? await dependencias.leerUbicacion(libro.ubicacionId) : null;
            // Lista blanca: lo mismo que ya muestra la ficha pública del libro.
            return {
              bookId: libro.bookId,
              existe: true,
              titulo: libro.titulo,
              precio: libro.pvp,
              existencias: Math.max(0, libro.cantidadDisponible),
              ubicacion,
            };
          }),
        );
        return { contenido: JSON.stringify({ libros }), fallo: false };
      }
      case 'consultar_politicas':
        return { contenido: JSON.stringify(buscarPolitica(dependencias.politicas, validada.tema)), fallo: false };
    }
  } catch (error) {
    // El detalle va al registro (sin contenido de la persona); al modelo solo un mensaje genérico.
    console.error('asistente: falló una herramienta', validada.nombre, error instanceof Error ? error.name : 'desconocido');
    return {
      contenido: JSON.stringify({ error: 'La herramienta no está disponible por ahora. Responde con lo que ya sabes y dilo con honestidad.' }),
      fallo: true,
    };
  }
}

/**
 * El historial trae solo texto. De los mensajes del asistente se recogen los libros que recomendó (los `bookId`
 * que el cliente reenvía), se LEEN DE LA BASE (nunca se confía en lo que diga el cliente: título y autor salen de
 * ahí) y viajan como bloque de datos del último turno, para que «el libro que me recomendaste» se pueda
 * resolver y consultar con `consultar_disponibilidad`.
 */
async function librosRecomendadosAntes(
  dependencias: DependenciasAsistente,
  peticion: PeticionAsistente,
): Promise<{ bookId: string; titulo: string; autor: string }[]> {
  const ids = [...new Set((peticion.librosPorMensaje ?? []).flat())].slice(0, MAXIMO_LIBROS_RECOMENDADOS_ANTES);
  const libros = await Promise.all(ids.map((id) => dependencias.leerLibro(id)));
  return libros
    .filter((libro): libro is LibroDeInventario => libro !== null)
    .map(({ bookId, titulo, autor }) => ({ bookId, titulo, autor }));
}

export async function responder(
  dependencias: DependenciasAsistente,
  peticion: PeticionAsistente,
): Promise<RespuestaAsistente> {
  const ahora = dependencias.ahora ?? Date.now;
  const inicio = ahora();
  const { proveedor, prompt } = dependencias;

  const indice = await dependencias.cargarIndice();
  if (!indice || indice.modelo !== proveedor.modeloEmbeddings) {
    // Un índice de otro modelo no es comparable: mejor no responder que recomendar al azar.
    throw new IndiceNoDisponibleError('No hay un índice utilizable.');
  }

  const inicial = await buscarCandidatos(
    dependencias,
    indice,
    textoDeConsulta(peticion.mensajes),
    peticion.filtros,
  );
  const sesion: Sesion = {
    indice,
    vistos: new Map(inicial.candidatos.map((libro) => [libro.bookId, libro])),
    tokensEntradaEmbeddings: inicial.tokensEntrada,
    autoria: {},
  };
  const herramientasLlamadas: string[] = [];
  const rondasHechas: RondaHerramientas[] = [];
  let fallosHerramientas = 0;
  let tokensGeneracionEntrada = 0;
  let tokensSalida = 0;
  let modelo: string | null = null;
  let reintentoFinal = false;
  let busquedaForzada: 'anuncio' | 'sin-resultados' | null = null;
  let forzarBusqueda = false;
  let disponibilidadForzada = false;
  let forzarDisponibilidad = false;
  let vecesForzadaDisponibilidad = 0;
  const ultimoDeLaPersona = peticion.mensajes[peticion.mensajes.length - 1].texto;
  const preguntaPorInventario = pideDatosDeInventario(ultimoDeLaPersona);

  const meta = (extra: Partial<RespuestaAsistente['meta']>): RespuestaAsistente['meta'] => ({
    versionPrompt: prompt.version,
    modelo,
    candidatos: inicial.candidatos.length,
    descartados: 0,
    tokensEntrada: sesion.tokensEntradaEmbeddings + tokensGeneracionEntrada,
    tokensSalida,
    bloqueado: false,
    latenciaMs: ahora() - inicio,
    rondas: rondasHechas.length,
    herramientas: herramientasLlamadas,
    fallosHerramientas,
    tiempoAgotado: false,
    reintentoFinal,
    busquedaForzada,
    disponibilidadForzada,
    tokensEmbeddings: sesion.tokensEntradaEmbeddings,
    costoMicroUsd: costoEnMicroUsd({
      tokensEntradaGeneracion: tokensGeneracionEntrada,
      tokensSalida,
      tokensEmbeddings: sesion.tokensEntradaEmbeddings,
    }),
    datosNoVerificados: 0,
    ...extra,
  });

  if (inicial.candidatos.length === 0 && !prompt.herramientas) {
    // Sin libros que ofrecer y sin herramientas que consultar, no tiene sentido pagar una generación.
    return { texto: TEXTO_SIN_RESULTADOS, recomendaciones: [], sinResultados: true, meta: meta({}) };
  }

  const librosIniciales = await paraModelo(dependencias, inicial.candidatos);
  const recomendadosAntes = await librosRecomendadosAntes(dependencias, peticion);
  const politicasEnContexto = prompt.politicas !== 'herramienta';
  const generar = async (conHerramientas: boolean, forzar: string[] | null = null): Promise<ResultadoGeneracion> => {
    const resultado = await proveedor.generarJson({
      instrucciones: prompt.instrucciones,
      mensajes: mensajesParaModelo(peticion.mensajes, librosIniciales, ahora(), politicasEnContexto ? politicasParaModelo(dependencias.politicas) : null, recomendadosAntes),
      esquemaSalida: ESQUEMA_SALIDA,
      maximoTokensSalida: MAXIMO_TOKENS_SALIDA,
      nivelPensamiento: 'low',
      ...(conHerramientas ? { herramientas: politicasEnContexto ? herramientasDe(prompt.autoria) : [...herramientasDe(prompt.autoria), HERRAMIENTA_POLITICAS] } : {}),
      ...(conHerramientas && forzar !== null ? { forzarHerramientas: forzar } : {}),
      ...(rondasHechas.length > 0 ? { rondas: rondasHechas } : {}),
    });
    tokensGeneracionEntrada += resultado.tokensEntrada;
    tokensSalida += resultado.tokensSalida;
    modelo = resultado.modelo;
    return resultado;
  };
  let generacion: ResultadoGeneracion;
  for (;;) {
    const quedaTiempo = ahora() - inicio < LIMITE_PARA_OTRA_VUELTA_MS;
    const puedeUsarHerramientas = prompt.herramientas && rondasHechas.length < MAXIMO_RONDAS && quedaTiempo;
    if (rondasHechas.length > 0 && ahora() - inicio >= LIMITE_PARA_OTRA_VUELTA_MS + 4_000) {
      // Ya no cabe otra llamada al modelo dentro de los 30 s de API Gateway.
      return {
        texto: TEXTO_DEMORA,
        recomendaciones: [],
        sinResultados: false,
        meta: meta({ tiempoAgotado: true }),
      };
    }
    generacion = await generar(
      puedeUsarHerramientas,
      forzarDisponibilidad
        ? // Si el libro no está en la lista, hay que poder buscarlo antes de consultarlo.
          herramientasLlamadas.includes('buscar_libros')
          ? ['consultar_disponibilidad']
          : ['consultar_disponibilidad', 'buscar_libros']
        : forzarBusqueda
          ? ['buscar_libros']
          : null,
    );
    forzarBusqueda = false;
    forzarDisponibilidad = false;
    if (generacion.llamadas.length === 0 || !puedeUsarHerramientas) {
      // Guarda de existencias y ubicación (21/11/2026): esos datos solo salen de `consultar_disponibilidad`.
      // Si la persona los pidió, o la respuesta los da (inventados, porque el modelo no los tiene), sin haber
      // llamado la herramienta, se repite la generación obligándolo a consultarla (máximo dos veces: la primera
      // puede ser una búsqueda del libro).
      if (
        puedeUsarHerramientas &&
        vecesForzadaDisponibilidad < 2 &&
        !herramientasLlamadas.includes('consultar_disponibilidad') &&
        !generacion.bloqueado &&
        !generacion.truncado &&
        (preguntaPorInventario || afirmaDatosDeInventario(generacion.texto))
      ) {
        disponibilidadForzada = true;
        forzarDisponibilidad = true;
        vecesForzadaDisponibilidad += 1;
        continue;
      }
      // Guarda de la Fase 5: si anuncia una búsqueda sin hacerla, o dice «no hay» sin haber buscado en
      // este turno, se repite la generación UNA vez obligándolo a llamar `buscar_libros`.
      const motivo: ReturnType<typeof motivoParaBuscar> =
        puedeUsarHerramientas && busquedaForzada === null && !generacion.bloqueado && !generacion.truncado
          ? motivoParaBuscar(generacion.texto)
          : null;
      if (motivo !== null && (motivo === 'anuncio' || !herramientasLlamadas.includes('buscar_libros'))) {
        busquedaForzada = motivo;
        forzarBusqueda = true;
        continue;
      }
      break;
    }

    herramientasLlamadas.push(...generacion.llamadas.map((llamada) => llamada.nombre));
    const resultados = await Promise.all(
      generacion.llamadas.map(async (llamada, posicion) => {
        const salida =
          posicion < MAXIMO_LLAMADAS_POR_RONDA
            ? await ejecutarLlamada(dependencias, sesion, llamada)
            : { contenido: JSON.stringify({ error: 'Demasiadas llamadas a la vez; pide solo lo necesario.' }), fallo: true };
        if (salida.fallo) {
          fallosHerramientas += 1;
        }
        return { llamadaId: llamada.id, nombre: llamada.nombre, contenido: salida.contenido };
      }),
    );
    rondasHechas.push({ pasosDelModelo: generacion.pasosDelModelo, resultados });
  }

  /**
   * Los libros que se pueden recomendar: todo lo que el modelo vio, y, si este turno buscó por género o región de
   * autoría, solo lo que el índice trae verificado con ese valor. Un libro sin dato (o con otro valor) se descarta y
   * cuenta en `meta.descartados`, igual que un `bookId` inventado: el filtro lo exige el servidor, no el modelo.
   */
  const bookIdsRecomendables = (): Set<string> => {
    const { generoAutoria, regionesAutor, paisesAutor } = sesion.autoria;
    if (generoAutoria === undefined && regionesAutor === undefined && paisesAutor === undefined) {
      return new Set(sesion.vistos.keys());
    }
    const entradas = new Map(sesion.indice.entradas.map((entrada) => [entrada.bookId, entrada]));
    return new Set(
      [...sesion.vistos.keys()].filter((bookId) => {
        const entrada = entradas.get(bookId);
        return entrada !== undefined && entradaCumpleAutoria(entrada, { generoAutoria, regionesAutor, paisesAutor });
      }),
    );
  };
  const respuestaBloqueada = (): RespuestaAsistente => ({
    texto: TEXTO_BLOQUEADO,
    recomendaciones: [],
    sinResultados: true,
    meta: meta({ bloqueado: true }),
  });
  const validarFinal = (g: ResultadoGeneracion) => {
    if (g.llamadas.length > 0) {
      throw new ErrorRespuestaInvalida('El modelo siguió pidiendo herramientas cuando ya no se le ofrecían.');
    }
    if (g.truncado) {
      throw new ErrorRespuestaInvalida('La respuesta del modelo se cortó por el límite de tokens.');
    }
    return validarRespuesta(g.texto, bookIdsRecomendables());
  };

  if (generacion.bloqueado) {
    return respuestaBloqueada();
  }
  let validada: ReturnType<typeof validarFinal>;
  try {
    validada = validarFinal(generacion);
  } catch (error) {
    if (!(error instanceof ErrorRespuestaInvalida) || ahora() - inicio >= LIMITE_PARA_OTRA_VUELTA_MS) {
      throw error;
    }
    // Una respuesta final cortada o que no es JSON suele no repetirse: se pide una sola vez más, sin herramientas.
    console.warn('asistente: respuesta final inválida, se reintenta una vez:', error.message);
    reintentoFinal = true;
    generacion = await generar(false);
    if (generacion.bloqueado) {
      return respuestaBloqueada();
    }
    validada = validarFinal(generacion);
  }
  if (!herramientasLlamadas.includes('consultar_disponibilidad') && afirmaDatosDeInventario(generacion.texto)) {
    // Ni la guarda pudo obligarlo a consultar (sin tiempo o rondas): no se entrega un dato inventado.
    return {
      texto: TEXTO_SIN_CONFIRMAR,
      recomendaciones: [],
      sinResultados: false,
      meta: meta({ descartados: validada.descartados }),
    };
  }
  if (validada.recomendaciones.length === 0 && anunciaSinActuar(generacion.texto)) {
    // Sigue prometiendo una búsqueda que ya no va a hacer: no se entrega así.
    return { texto: TEXTO_SIN_RESULTADOS, recomendaciones: [], sinResultados: true, meta: meta({ descartados: validada.descartados }) };
  }
  // Validador de fidelidad: todo precio, porcentaje, hora, teléfono o dirección debe venir de lo que el servidor
  // le dio al modelo en este turno (de la persona solo cuentan los precios). El historial del asistente NO cuenta
  // como fuente: lo reenvía el cliente y se puede manipular.
  const momento = momentoActualParaModelo(ahora());
  const conocidos = datosDeFuentes(
    [
      `${momento.hoy}, ${momento.hora}`,
      // Con la herramienta, las políticas son fuente solo si el modelo las consultó (ya están en los resultados de abajo).
      ...(politicasEnContexto ? [JSON.stringify(politicasParaModelo(dependencias.politicas))] : []),
      JSON.stringify(librosIniciales),
      ...rondasHechas.flatMap((ronda) => ronda.resultados.map((resultado) => resultado.contenido)),
    ].join('\n'),
    peticion.mensajes.filter((mensaje) => mensaje.rol === 'usuario').map((mensaje) => mensaje.texto).join('\n'),
  );
  const textoVerificado = quitarDatosNoVerificados(validada.texto, conocidos);
  let datosNoVerificados = textoVerificado.frasesQuitadas;
  const recomendaciones = validada.recomendaciones.map(({ bookId, motivo }) => {
    const libro = sesion.vistos.get(bookId) as LibroDeInventario;
    const motivoVerificado = quitarDatosNoVerificados(motivo, conocidos);
    datosNoVerificados += motivoVerificado.frasesQuitadas;
    // Lista blanca explícita: nada de esparcir el ítem de la base de datos.
    return {
      bookId,
      titulo: libro.titulo,
      autor: libro.autor,
      pvp: libro.pvp,
      portadaUrl: libro.portadaUrl ?? null,
      motivo: motivoVerificado.texto,
    };
  });
  if (datosNoVerificados > 0) {
    console.warn('asistente: se quitaron frases con datos no verificados', datosNoVerificados);
  }
  const texto =
    textoVerificado.texto !== ''
      ? textoVerificado.texto
      : recomendaciones.length > 0
        ? 'Estas son algunas opciones de la librería que pueden interesarte.'
        : TEXTO_DATO_NO_CONFIRMADO;
  return {
    texto,
    recomendaciones,
    sinResultados: validada.sinResultados,
    meta: meta({ descartados: validada.descartados, datosNoVerificados }),
  };
}

// ---------------------------------------------------------------------------
// Índice en memoria entre invocaciones
// ---------------------------------------------------------------------------

const VIGENCIA_INDICE_MS = 5 * 60 * 1000;

/**
 * Lee el índice de S3 una vez cada cinco minutos por contenedor caliente: el archivo pesa
 * unos megas y se reconstruye cada seis horas, no hace falta bajarlo en cada pregunta.
 */
export function crearCargadorIndice(
  almacen: AlmacenIndice,
  ahora: () => number = Date.now,
  vigenciaMs: number = VIGENCIA_INDICE_MS,
): () => Promise<IndiceVectorial | null> {
  let guardado: { indice: IndiceVectorial; cargadoEn: number } | null = null;
  return async () => {
    if (guardado && ahora() - guardado.cargadoEn < vigenciaMs) {
      return guardado.indice;
    }
    const archivo = await almacen.leer();
    if (!archivo) {
      return null;
    }
    guardado = { indice: deserializarIndice(archivo.contenido), cargadoEn: ahora() };
    return guardado.indice;
  };
}

// ---------------------------------------------------------------------------
// Handler HTTP
// ---------------------------------------------------------------------------

interface Usuario {
  email: string;
  rol: 'administrador' | 'vendedor';
}

function respuestaJson(statusCode: number, cuerpo: unknown): APIGatewayProxyResultV2 {
  return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) };
}

function variable(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}.`);
  }
  return valor;
}

let cargadorIndice: (() => Promise<IndiceVectorial | null>) | undefined;
/** Se leen del disco una vez por contenedor: el archivo viaja empaquetado con la Lambda. */
const politicasCargadas = cargarPoliticas();
/** Tabla de regiones M49 (T-0051c): también viaja empaquetada. Si falta, `region_autor` responde con un error controlado. */
const regionesCargadas = (() => {
  try {
    return cargarRegiones();
  } catch {
    return undefined;
  }
})();

/** Mismo recorrido que la ficha pública del libro: ubicación → mueble → espacio (tres `GetItem`, nunca un `Scan`). */
async function resolverUbicacion(ubicacionId: string): Promise<UbicacionFisica | null> {
  const ubicacion = await obtenerPorClave<{ nombre: string; muebleId: string }>(variable('TABLA_UBICACIONES'), { ubicacionId });
  if (!ubicacion) {
    return null;
  }
  const mueble = await obtenerPorClave<{ nombre: string; espacioId: string }>(variable('TABLA_MUEBLES'), { muebleId: ubicacion.muebleId });
  if (!mueble) {
    return null;
  }
  const espacio = await obtenerPorClave<{ nombre: string }>(variable('TABLA_ESPACIOS'), { espacioId: mueble.espacioId });
  return espacio ? { espacio: espacio.nombre, mueble: mueble.nombre, ubicacion: ubicacion.nombre } : null;
}

/** Tiempo total que la petición puede dedicar a Gemini, con margen para el control, el registro y la respuesta. */
const PRESUPUESTO_DE_TIEMPO_MS = 25_000;

function dependenciasReales(inicioMs: number): DependenciasAsistente {
  cargadorIndice ??= crearCargadorIndice(crearAlmacenS3(variable('BUCKET_INDICE')));
  return {
    // Interactivo: hasta 4 reintentos con espera creciente ante Gemini saturado, pero siempre dentro del reloj de la
    // petición (API Gateway corta a los 30 s; la Lambda, a los 29 s): ningún intento empieza si no alcanza a terminar.
    proveedor: crearProveedorLlm(process.env, {
      timeoutMs: 12_000,
      reintentosMaximos: 4,
      fechaLimiteMs: inicioMs + PRESUPUESTO_DE_TIEMPO_MS,
    }),
    cargarIndice: cargadorIndice,
    leerLibro: async (bookId) =>
      (await obtenerPorClave<LibroDeInventario>(variable('TABLA_LIBROS'), { bookId })) ?? null,
    leerConocimiento: async (bookId) =>
      (await obtenerPorClave<ConocimientoDeLibro>(variable('TABLA_CONOCIMIENTO'), { bookId })) ?? null,
    leerAutor: async (autor) =>
      (await obtenerPorClave<FilaAutor>(variable('TABLA_AUTORES'), { autorClave: autorClave(autor ?? '') })) ?? null,
    regiones: regionesCargadas,
    leerUbicacion: resolverUbicacion,
    politicas: politicasCargadas,
    prompt: cargarPrompt(process.env['VERSION_PROMPT_ASISTENTE'] || 'v1'),
  };
}

const MENSAJES_DE_CONTROL = {
  apagado: 'El asistente no está disponible por ahora.',
  'tope-diario': 'El asistente descansa por hoy. Vuelve mañana y con gusto te ayudo a encontrar tu próxima lectura.',
  'tope-visitante': 'Llegaste al límite de mensajes de hoy. Vuelve mañana y con gusto seguimos.',
} as const;

/**
 * `GET /api/asistente` — ¿está Melquíades disponible para el público? Lo consulta el catálogo para decidir si muestra
 * el botón del chat. El build del frontend es el mismo en `staging` y en producción, así que no puede saberlo por
 * sí mismo. Solo dice «sí» si el asistente está activo, el acceso es público y el interruptor administrable no lo
 * apagó; ante cualquier duda o fallo de la tabla de control, «no». No expone nada más (ni topes ni gasto).
 */
export async function estaDisponibleParaElPublico(
  almacenControl: Pick<ReturnType<typeof crearAlmacenControl>, 'leer'>,
  entorno: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  if (entorno['ASISTENTE_ACTIVO'] !== 'true' || entorno['ASISTENTE_ACCESO'] !== 'publico') {
    return false;
  }
  try {
    const interruptor = await almacenControl.leer('interruptor');
    return interruptor?.['activo'] !== false;
  } catch {
    return false;
  }
}

/**
 * Con acceso `personal` el chat solo se ofrece a quien llega con la sesión de un vendedor o administrador: es lo que
 * permite que el personal pruebe el asistente en producción mientras no se abre al público. Cualquier fallo (sin
 * token, token inválido, correo sin rol, tabla caída) responde `false`.
 */
export async function estaDisponibleParaElPersonal(
  almacenControl: Pick<ReturnType<typeof crearAlmacenControl>, 'leer'>,
  encabezadoAutorizacion: string | undefined,
  entorno: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  if (entorno['ASISTENTE_ACTIVO'] !== 'true' || entorno['ASISTENTE_ACCESO'] === 'publico' || !encabezadoAutorizacion) {
    return false;
  }
  try {
    const { email } = await verificarTokenDesdeHeader(encabezadoAutorizacion);
    const usuario = await obtenerPorClave<Usuario>(variable('TABLA_USUARIOS'), { email });
    if (!usuario || (usuario.rol !== 'vendedor' && usuario.rol !== 'administrador')) {
      return false;
    }
    const interruptor = await almacenControl.leer('interruptor');
    return interruptor?.['activo'] !== false;
  } catch {
    return false;
  }
}

async function manejarEstado(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const tabla = process.env['TABLA_CONTROL'];
  if (!tabla) {
    return respuestaJson(200, { disponible: false });
  }
  const almacen = crearAlmacenControl(tabla);
  const disponible =
    (await estaDisponibleParaElPublico(almacen)) || (await estaDisponibleParaElPersonal(almacen, event.headers['authorization']));
  return respuestaJson(200, { disponible });
}

export const handler: APIGatewayProxyHandlerV2 = async (event): Promise<APIGatewayProxyResultV2> => {
  if (event.requestContext?.http?.method === 'GET') {
    return manejarEstado(event);
  }
  try {
    // Interruptor: apagado, ni siquiera se consulta a Firebase ni a Gemini.
    if (process.env['ASISTENTE_ACTIVO'] !== 'true') {
      return respuestaJson(503, { error: 'El asistente no está disponible por ahora.' });
    }

    // Acceso (Fase 7): `personal` exige sesión de vendedor o administrador (como hasta ahora); `publico` atiende a
    // cualquier visitante del catálogo, sin sesión, y entonces el control de gasto, el tope por visitante y el
    // límite de tasa son las únicas barreras. Cualquier otro valor cae en `personal`, el más estricto.
    if (process.env['ASISTENTE_ACCESO'] !== 'publico') {
      const { email } = await verificarTokenDesdeHeader(event.headers['authorization']);
      const usuario = await obtenerPorClave<Usuario>(variable('TABLA_USUARIOS'), { email });
      if (!usuario || (usuario.rol !== 'vendedor' && usuario.rol !== 'administrador')) {
        return respuestaJson(403, { error: 'Este correo no está autorizado para usar el asistente de Babel.' });
      }
    }

    const crudo = event.body ?? '';
    if (crudo.length > MAXIMO_CARACTERES_CUERPO) {
      return respuestaJson(413, { error: 'La petición es demasiado grande.' });
    }
    let cuerpo: unknown;
    try {
      cuerpo = JSON.parse(event.isBase64Encoded ? Buffer.from(crudo, 'base64').toString('utf8') : crudo);
    } catch {
      return respuestaJson(400, { error: 'El cuerpo no es JSON válido.' });
    }
    const peticion = validarPeticion(cuerpo);

    // Control de operación (Fase 6): interruptor administrable, tope de gasto del día y de mensajes por visitante.
    // Sin poder verificarlo (tabla caída o sin configurar), no se gasta: 503.
    const ahoraMs = Date.now();
    let almacenControl: ReturnType<typeof crearAlmacenControl>;
    let veredicto: Awaited<ReturnType<typeof evaluarEntrada>>;
    try {
      almacenControl = crearAlmacenControl(variable('TABLA_CONTROL'));
      veredicto = await evaluarEntrada(almacenControl, {
        ip: event.requestContext?.http?.sourceIp ?? 'desconocida',
        ahoraMs,
        limites: limitesDelEntorno(),
      });
    } catch (error) {
      console.error('asistente: no se pudo verificar el control de gasto', error instanceof Error ? error.name : 'desconocido');
      return respuestaJson(503, { error: 'El asistente no está disponible por ahora.' });
    }
    if (!veredicto.permitido) {
      console.log('asistente: petición no atendida', veredicto.motivo);
      return respuestaJson(veredicto.motivo === 'tope-visitante' ? 429 : 503, { error: MENSAJES_DE_CONTROL[veredicto.motivo] });
    }

    const respuesta = await responder(dependenciasReales(ahoraMs), peticion);
    try {
      await registrarGasto(almacenControl, veredicto.dia, respuesta.meta.costoMicroUsd, ahoraMs);
    } catch (error) {
      // La respuesta ya está lista: se entrega, y el fallo queda en el registro (el gasto del día queda subcontado).
      console.error('asistente: no se pudo registrar el gasto', error instanceof Error ? error.name : 'desconocido');
    }
    // Registro del turno (consulta enmascarada, sin texto de respuesta ni IP). A diferencia del control, no es
    // condición para responder: si falla, se entrega la respuesta sin `registroId` y el fallo queda en el log.
    let registroId: string | null = null;
    try {
      const registro = construirRegistro(peticion, respuesta, { visitante: veredicto.visitante, ahoraMs });
      await guardar(variable('TABLA_REGISTROS'), registro);
      registroId = registro.registroId;
    } catch (error) {
      console.error('asistente: no se pudo guardar el registro', error instanceof Error ? error.name : 'desconocido');
    }
    // Solo cifras: ni el texto de la persona ni el de la respuesta quedan en los registros (privacidad).
    console.log('asistente', JSON.stringify(respuesta.meta));
    // Lista blanca de la respuesta pública (revisión OWASP de la Fase 6, 24/11/2026): `meta` NO sale al cliente.
    // Modelo, versión del prompt, herramientas, costo y guardas disparadas son datos de operación: le dirían a quien
    // prueba inyecciones cuál funcionó. Quedan completos en el registro del turno y en el log de la Lambda.
    const { texto, recomendaciones, sinResultados } = respuesta;
    return respuestaJson(200, { texto, recomendaciones, sinResultados, registroId });
  } catch (error) {
    if (error instanceof TokenInvalidoError) {
      return respuestaJson(401, { error: error.message });
    }
    if (error instanceof ErrorPeticion) {
      return respuestaJson(400, { error: error.message });
    }
    if (error instanceof IndiceNoDisponibleError) {
      return respuestaJson(503, { error: 'El asistente todavía no está listo. Intenta más tarde.' });
    }
    if (error instanceof ErrorProveedorLlm || error instanceof ErrorRespuestaInvalida) {
      // Detalle solo en el registro de la Lambda; el mensaje del proveedor nunca llega al cliente.
      // Solo datos propios del fallo (nombre, estado HTTP y código del proveedor, o el motivo fijo de la validación); nunca texto de la persona.
      console.error(
        'asistente: fallo del modelo',
        error.name,
        error instanceof ErrorProveedorLlm ? `${error.estadoHttp ?? 'sin-estado'} ${error.codigo ?? ''}`.trim() : error.message,
      );
      // Saturado (429/5xx tras agotar los reintentos) y fallo propio se distinguen: el primero se arregla esperando.
      const saturado = error instanceof ErrorProveedorLlm && error.reintentable;
      return respuestaJson(saturado ? 503 : 502, {
        error: saturado ? mensajeSaturado() : MENSAJE_ERROR_MODELO,
        motivo: saturado ? 'saturado' : 'error-modelo',
      });
    }
    console.error('asistente: error inesperado', error instanceof Error ? error.name : 'desconocido');
    return respuestaJson(500, { error: 'Error interno del servidor.' });
  }
};
