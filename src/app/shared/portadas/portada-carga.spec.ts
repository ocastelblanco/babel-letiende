import { describe, expect, it, vi } from 'vitest';
import { verificarPortadas } from './portada-carga';

describe('verificarPortadas', () => {
  it('informa el resultado de cada URL', async () => {
    const resultados = new Map<string, boolean>();
    await verificarPortadas(
      ['a', 'b', 'c'],
      2,
      (url, carga) => resultados.set(url, carga),
      () => false,
      async (url) => url !== 'b',
    );
    expect(Object.fromEntries(resultados)).toEqual({ a: true, b: false, c: true });
  });

  it('nunca verifica más URL a la vez que la concurrencia', async () => {
    let enCurso = 0;
    let maximo = 0;
    await verificarPortadas(
      Array.from({ length: 10 }, (_, i) => `u${i}`),
      3,
      () => undefined,
      () => false,
      async () => {
        enCurso++;
        maximo = Math.max(maximo, enCurso);
        await Promise.resolve();
        enCurso--;
        return true;
      },
    );
    expect(maximo).toBe(3);
  });

  it('se detiene al cancelar y no informa lo que ya no se necesita', async () => {
    let cancelada = false;
    const alResultado = vi.fn(() => {
      cancelada = true;
    });
    const verificar = vi.fn(async () => true);
    await verificarPortadas(['a', 'b', 'c', 'd'], 1, alResultado, () => cancelada, verificar);
    expect(alResultado).toHaveBeenCalledTimes(1);
    expect(verificar).toHaveBeenCalledTimes(1);
  });
});
