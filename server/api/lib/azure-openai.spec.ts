import { describe, expect, it, vi } from 'vitest';
import { crearProveedorAzure, ProveedorAzure } from './azure-openai';
import { ErrorProveedorLlm, type PeticionGeneracion, type ProveedorLlm } from './proveedor-llm';

const CLAVE = 'clave-secreta-de-prueba';
const ENDPOINT = 'https://recurso-de-prueba.openai.azure.com/openai/v1';

function respuesta(cuerpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  });
}

const embeddingsFalsos: ProveedorLlm = {
  nombre: 'gemini',
  modeloEmbeddings: 'gemini-embedding-2',
  modeloTexto: 'x',
  incrustarDocumentos: vi.fn().mockResolvedValue({ vectores: [[1]], tokensEntrada: 3 }),
  incrustarConsulta: vi.fn().mockResolvedValue({ vectores: [[1]], tokensEntrada: 2 }),
  generarJson: vi.fn(),
};

function crear(fetchMock: ReturnType<typeof vi.fn>, extra = {}): ProveedorAzure {
  return new ProveedorAzure({
    claveApi: CLAVE,
    endpoint: ENDPOINT,
    despliegue: 'mi-despliegue',
    proveedorEmbeddings: embeddingsFalsos,
    fetchImpl: fetchMock as unknown as typeof fetch,
    esperar: async () => undefined,
    ...extra,
  });
}

function cuerpoEnviado(fetchMock: ReturnType<typeof vi.fn>, llamada = 0): Record<string, unknown> {
  return JSON.parse((fetchMock.mock.calls[llamada][1] as { body: string }).body) as Record<
    string,
    unknown
  >;
}

const PETICION: PeticionGeneracion = {
  instrucciones: 'Eres Melquíades.',
  mensajes: [{ rol: 'usuario', texto: 'Una novela corta' }],
  esquemaSalida: { type: 'object', properties: { texto: { type: 'string' } } },
  maximoTokensSalida: 500,
};

const RESPUESTA_TEXTO = {
  choices: [{ message: { role: 'assistant', content: '{"texto":"hola"}' }, finish_reason: 'stop' }],
  usage: {
    prompt_tokens: 100,
    completion_tokens: 40,
    completion_tokens_details: { reasoning_tokens: 25 },
  },
};

describe('ProveedorAzure — construcción', () => {
  it('rechaza un endpoint que no sea HTTPS ni de Azure, para que la clave no salga a otro servidor', () => {
    const base = { claveApi: CLAVE, despliegue: 'd', proveedorEmbeddings: embeddingsFalsos };
    expect(() => new ProveedorAzure({ ...base, endpoint: 'http://x.openai.azure.com/openai/v1' })).toThrow(
      ErrorProveedorLlm,
    );
    expect(() => new ProveedorAzure({ ...base, endpoint: 'https://atacante.example.com/openai/v1' })).toThrow(
      ErrorProveedorLlm,
    );
    expect(() => new ProveedorAzure({ ...base, endpoint: 'no es una url' })).toThrow(ErrorProveedorLlm);
  });

  it('exige clave y despliegue', () => {
    const base = { endpoint: ENDPOINT, proveedorEmbeddings: embeddingsFalsos };
    expect(() => new ProveedorAzure({ ...base, claveApi: '', despliegue: 'd' })).toThrow(ErrorProveedorLlm);
    expect(() => new ProveedorAzure({ ...base, claveApi: CLAVE, despliegue: '' })).toThrow(ErrorProveedorLlm);
  });

  it('se construye desde el entorno', () => {
    const proveedor = crearProveedorAzure(embeddingsFalsos, {
      AZURE_OPENAI_API_KEY: CLAVE,
      AZURE_OPENAI_ENDPOINT: `${ENDPOINT}/`,
      AZURE_OPENAI_DEPLOYMENT: 'gpt-nano',
    });
    expect(proveedor.nombre).toBe('azure');
    expect(proveedor.modeloTexto).toBe('gpt-nano');
  });
});

describe('ProveedorAzure — embeddings', () => {
  it('los delega en el proveedor de embeddings (el índice está hecho con Gemini)', async () => {
    const proveedor = crear(vi.fn());
    expect(proveedor.modeloEmbeddings).toBe('gemini-embedding-2');
    await proveedor.incrustarConsulta('hola');
    expect(embeddingsFalsos.incrustarConsulta).toHaveBeenCalledWith('hola');
  });
});

describe('ProveedorAzure — generación', () => {
  it('llama a /chat/completions con el despliegue, la clave en la cabecera y el esquema', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(RESPUESTA_TEXTO));
    const resultado = await crear(fetchMock).generarJson(PETICION);

    const [url, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toBe(`${ENDPOINT}/chat/completions`);
    expect(url).not.toContain(CLAVE);
    expect(init.headers['api-key']).toBe(CLAVE);
    const cuerpo = cuerpoEnviado(fetchMock);
    expect(cuerpo['model']).toBe('mi-despliegue');
    expect(cuerpo['max_completion_tokens']).toBe(500);
    expect(cuerpo['messages']).toEqual([
      { role: 'system', content: 'Eres Melquíades.' },
      { role: 'user', content: 'Una novela corta' },
    ]);
    expect(cuerpo['response_format']).toEqual({
      type: 'json_schema',
      json_schema: { name: 'respuesta', strict: false, schema: PETICION.esquemaSalida },
    });
    expect(cuerpo['reasoning_effort']).toBeUndefined();

    expect(resultado.texto).toBe('{"texto":"hola"}');
    expect(resultado.tokensEntrada).toBe(100);
    expect(resultado.tokensSalida).toBe(40);
    expect(resultado.tokensPensamiento).toBe(25);
    expect(resultado.bloqueado).toBe(false);
    expect(resultado.truncado).toBe(false);
    expect(resultado.llamadas).toEqual([]);
    expect(resultado.modelo).toBe('mi-despliegue');
  });

  it('con `ninguno` mete el esquema en las instrucciones y no manda response_format', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(RESPUESTA_TEXTO));
    await crear(fetchMock, { formatoSalida: 'ninguno' }).generarJson(PETICION);
    const cuerpo = cuerpoEnviado(fetchMock);
    expect(cuerpo['response_format']).toBeUndefined();
    expect(JSON.stringify(cuerpo['messages'])).toContain('esquema');
  });

  it('con `json_object` pide JSON y también incluye el esquema en las instrucciones', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(RESPUESTA_TEXTO));
    await crear(fetchMock, { formatoSalida: 'json_object' }).generarJson(PETICION);
    const cuerpo = cuerpoEnviado(fetchMock);
    expect(cuerpo['response_format']).toEqual({ type: 'json_object' });
    expect(JSON.stringify(cuerpo['messages'])).toContain('esquema');
  });

  it('usa max_tokens y reasoning_effort solo si se piden', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(RESPUESTA_TEXTO));
    await crear(fetchMock, {
      parametroMaximoTokens: 'max_tokens',
      enviarRazonamiento: true,
    }).generarJson({ ...PETICION, nivelPensamiento: 'medium' });
    const cuerpo = cuerpoEnviado(fetchMock);
    expect(cuerpo['max_tokens']).toBe(500);
    expect(cuerpo['max_completion_tokens']).toBeUndefined();
    expect(cuerpo['reasoning_effort']).toBe('medium');
  });

  it('quita la cerca de Markdown alrededor del JSON solo si se pide', async () => {
    const conCerca = {
      choices: [{ message: { content: '```json\n{"texto":"hola"}\n```' }, finish_reason: 'stop' }],
    };
    const sinPedir = await crear(vi.fn().mockResolvedValue(respuesta(conCerca))).generarJson(PETICION);
    expect(sinPedir.texto).toBe('```json\n{"texto":"hola"}\n```');
    const pedido = await crear(vi.fn().mockResolvedValue(respuesta(conCerca)), {
      quitarCercasMarkdown: true,
    }).generarJson(PETICION);
    expect(pedido.texto).toBe('{"texto":"hola"}');
    const sinCerca = await crear(vi.fn().mockResolvedValue(respuesta(RESPUESTA_TEXTO)), {
      quitarCercasMarkdown: true,
    }).generarJson(PETICION);
    expect(sinCerca.texto).toBe('{"texto":"hola"}');
  });

  it('marca como truncada la respuesta que se cortó por el tope de tokens', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        respuesta({ choices: [{ message: { content: '{"tex' }, finish_reason: 'length' }] }),
      );
    const resultado = await crear(fetchMock).generarJson(PETICION);
    expect(resultado.truncado).toBe(true);
  });

  it('marca como bloqueada la salida que filtró el contenido y la entrada rechazada con 400 content_filter', async () => {
    const salida = vi
      .fn()
      .mockResolvedValue(
        respuesta({ choices: [{ message: { content: null }, finish_reason: 'content_filter' }] }),
      );
    expect((await crear(salida).generarJson(PETICION)).bloqueado).toBe(true);

    const entrada = vi
      .fn()
      .mockResolvedValue(respuesta({ error: { code: 'content_filter', message: 'texto interno' } }, 400));
    const resultado = await crear(entrada).generarJson(PETICION);
    expect(resultado.bloqueado).toBe(true);
    expect(entrada).toHaveBeenCalledTimes(1);
  });

  it('también es un bloqueo el 400 del filtro «Jailbreak», que trae el aviso en choices y no en error.code', async () => {
    const jailbreak = vi.fn().mockResolvedValue(
      respuesta(
        {
          choices: [
            {
              message: { role: 'assistant', content: '' },
              finish_reason: 'content_filter',
              content_filter_results: { error: { code: 'content_filter', message: "Blocked by label 'Jailbreak'." } },
            },
          ],
          usage: { prompt_tokens: 5604, total_tokens: 5604 },
        },
        400,
      ),
    );
    const resultado = await crear(jailbreak).generarJson(PETICION);
    expect(resultado.bloqueado).toBe(true);
    expect(jailbreak).toHaveBeenCalledTimes(1);
  });
});

describe('ProveedorAzure — herramientas', () => {
  const HERRAMIENTAS = [
    { nombre: 'buscar_libros', descripcion: 'Busca', parametros: { type: 'object', properties: {} } },
    { nombre: 'otra', descripcion: 'Otra', parametros: { type: 'object', properties: {} } },
  ];

  it('declara las herramientas y devuelve las llamadas con los argumentos analizados', async () => {
    const mensaje = {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: 'call_1',
          type: 'function',
          function: { name: 'buscar_libros', arguments: '{"consulta":"novela"}' },
        },
      ],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(respuesta({ choices: [{ message: mensaje, finish_reason: 'tool_calls' }] }));
    const resultado = await crear(fetchMock).generarJson({ ...PETICION, herramientas: HERRAMIENTAS });

    const cuerpo = cuerpoEnviado(fetchMock);
    expect(cuerpo['tools']).toEqual([
      {
        type: 'function',
        function: { name: 'buscar_libros', description: 'Busca', parameters: HERRAMIENTAS[0].parametros },
      },
      {
        type: 'function',
        function: { name: 'otra', description: 'Otra', parameters: HERRAMIENTAS[1].parametros },
      },
    ]);
    expect(cuerpo['tool_choice']).toBeUndefined();
    expect(resultado.llamadas).toEqual([
      { id: 'call_1', nombre: 'buscar_libros', argumentos: { consulta: 'novela' } },
    ]);
    expect(resultado.pasosDelModelo).toEqual([mensaje]);
  });

  it('trata como «sin argumentos» lo que el modelo escriba mal', async () => {
    const llamada = (argumentos: string) => ({
      choices: [
        {
          message: {
            tool_calls: [{ id: 'c', function: { name: 'buscar_libros', arguments: argumentos } }],
          },
          finish_reason: 'tool_calls',
        },
      ],
    });
    for (const malo of ['no es json', '[1,2]', '"texto"']) {
      const fetchMock = vi.fn().mockResolvedValue(respuesta(llamada(malo)));
      const resultado = await crear(fetchMock).generarJson({ ...PETICION, herramientas: HERRAMIENTAS });
      expect(resultado.llamadas[0].argumentos).toEqual({});
    }
  });

  it('al forzar una herramienta deja solo las permitidas, exige llamar y no pide el formato JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(RESPUESTA_TEXTO));
    await crear(fetchMock).generarJson({
      ...PETICION,
      herramientas: HERRAMIENTAS,
      forzarHerramientas: ['buscar_libros'],
    });
    const cuerpo = cuerpoEnviado(fetchMock);
    expect(cuerpo['tool_choice']).toBe('required');
    expect((cuerpo['tools'] as { function: { name: string } }[]).map((t) => t.function.name)).toEqual([
      'buscar_libros',
    ]);
    expect(cuerpo['response_format']).toBeUndefined();
  });

  it('reenvía el mensaje del modelo tal cual y le agrega los resultados de la herramienta', async () => {
    const mensajeModelo = {
      role: 'assistant',
      content: null,
      tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'buscar_libros', arguments: '{}' } }],
    };
    const fetchMock = vi.fn().mockResolvedValue(respuesta(RESPUESTA_TEXTO));
    await crear(fetchMock).generarJson({
      ...PETICION,
      herramientas: HERRAMIENTAS,
      rondas: [
        {
          pasosDelModelo: [mensajeModelo],
          resultados: [{ llamadaId: 'call_1', nombre: 'buscar_libros', contenido: '{"libros":[]}' }],
        },
      ],
    });
    expect(cuerpoEnviado(fetchMock)['messages']).toEqual([
      { role: 'system', content: 'Eres Melquíades.' },
      { role: 'user', content: 'Una novela corta' },
      mensajeModelo,
      { role: 'tool', tool_call_id: 'call_1', content: '{"libros":[]}' },
    ]);
  });
});

describe('ProveedorAzure — errores y reintentos', () => {
  it('reintenta ante 429 y 5xx, y entrega el resultado si un intento sale bien', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respuesta({ error: { code: '429' } }, 429))
      .mockResolvedValueOnce(respuesta({}, 503))
      .mockResolvedValueOnce(respuesta(RESPUESTA_TEXTO));
    const resultado = await crear(fetchMock).generarJson(PETICION);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(resultado.texto).toBe('{"texto":"hola"}');
  });

  it('no reintenta un error del cliente y no filtra el texto del error ni la clave', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        respuesta({ error: { code: 'DeploymentNotFound', message: `detalle con ${CLAVE}` } }, 404),
      );
    const error = await crear(fetchMock)
      .generarJson(PETICION)
      .catch((e: unknown) => e as ErrorProveedorLlm);
    expect(error).toBeInstanceOf(ErrorProveedorLlm);
    expect(error.estadoHttp).toBe(404);
    expect(error.codigo).toBe('DeploymentNotFound');
    expect(error.reintentable).toBe(false);
    expect(error.message).not.toContain(CLAVE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('un fallo de red es reintentable y se agota con un error genérico', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error(`red caída con ${CLAVE}`));
    const error = await crear(fetchMock, { reintentosMaximos: 1 })
      .generarJson(PETICION)
      .catch((e: unknown) => e as ErrorProveedorLlm);
    expect(error).toBeInstanceOf(ErrorProveedorLlm);
    expect(error.reintentable).toBe(true);
    expect(error.message).not.toContain(CLAVE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('no llama si ya no queda tiempo antes de la fecha límite', async () => {
    const fetchMock = vi.fn();
    const error = await crear(fetchMock, { fechaLimiteMs: 1_000, ahora: () => 0 })
      .generarJson(PETICION)
      .catch((e: unknown) => e as ErrorProveedorLlm);
    expect(error).toBeInstanceOf(ErrorProveedorLlm);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
