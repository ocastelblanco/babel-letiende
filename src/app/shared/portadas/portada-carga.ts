/**
 * `true` si el navegador logra cargar la imagen de `url`, `false` si falla (404, cuerpo que no es imagen, bloqueo).
 *
 * Se verifica con el propio navegador y no con un HEAD desde el servidor porque el CDN de VTEX (Lerner, Nacional,
 * de la U) responde 404 a quien pide `image/avif` o `image/webp` y 200 al `Accept` genérico: solo el navegador
 * reproduce lo que verá la persona (CLAUDE.md §7, «Portadas de VTEX»). Una imagen que no responde antes de
 * `TIEMPO_MAXIMO_MS` se da por muerta.
 */
export const TIEMPO_MAXIMO_MS = 15_000;

export function portadaCarga(url: string): Promise<boolean> {
  return new Promise((resolver) => {
    const imagen = new Image();
    const temporizador = setTimeout(() => terminar(false), TIEMPO_MAXIMO_MS);
    function terminar(carga: boolean): void {
      clearTimeout(temporizador);
      imagen.onload = null;
      imagen.onerror = null;
      resolver(carga);
    }
    imagen.onload = () => terminar(imagen.naturalWidth > 0);
    imagen.onerror = () => terminar(false);
    imagen.src = url;
  });
}

/**
 * Recorre `urls` con `concurrencia` verificaciones a la vez, sin saturar la red ni el navegador. Llama a
 * `alResultado` por cada una apenas se sabe y se detiene si `cancelada()` devuelve `true`.
 */
export async function verificarPortadas(
  urls: readonly string[],
  concurrencia: number,
  alResultado: (url: string, carga: boolean) => void,
  cancelada: () => boolean,
  verificar: (url: string) => Promise<boolean> = portadaCarga,
): Promise<void> {
  let siguiente = 0;
  const trabajador = async (): Promise<void> => {
    while (!cancelada() && siguiente < urls.length) {
      const url = urls[siguiente++];
      const carga = await verificar(url);
      if (!cancelada()) alResultado(url, carga);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrencia, urls.length) }, trabajador));
}
