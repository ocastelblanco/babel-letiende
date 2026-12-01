import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import type { AutoriaLibro, GeneroAutor } from '../models/autoria.model';
import type { ConocimientoLibro, DatosConocimiento } from '../models/conocimiento.model';
import { Libro, LibroConEjemplares, LibroConUbicacion } from '../models/libro.model';

/**
 * Datos editables de un libro ya catalogado — mismo contrato que
 * `PUT /api/libros/{bookId}` (`ajustes-2026-07-27.md` Tarea 1: TODOS los
 * campos del libro son editables, no solo ubicación/cantidad/pvp/descuento).
 */
export interface DatosEditarLibro {
  isbn: string | null;
  titulo: string;
  autor: string;
  editorial: string | null;
  portadaUrl: string | null;
  ubicacionId: string;
  cantidadTotal: number;
  pvp: number;
  porcentajeDescuentoEditorial: number;
  /**
   * Conocimiento del libro para el asistente (ADR-018). AUSENTE significa "no
   * tocar lo ya guardado": solo se envía cuando se cargó antes, para no
   * borrar datos por omisión.
   */
  conocimiento?: DatosConocimiento;
}

/**
 * Resultado de una operación de escritura (`editarLibro`/`eliminarLibro`): a
 * diferencia de `cargarCatalogo()`/`cargarInventario()`, estas operaciones
 * nunca lanzan pero sí necesitan devolver un mensaje de error específico
 * para mostrarlo en la UI — mismo patrón que `UbicacionFisicaService`.
 */
export type ResultadoOperacionLibro = { exito: true } | { exito: false; error: string };

/** Resultado de guardar o quitar la autoría de un libro: trae la autoría resultante para repintar el bloque. Nunca lanza. */
export type ResultadoAutoria = { exito: true; autoria: AutoriaLibro } | { exito: false; error: string };

/** Resultado de `exportarInventario` — mismo patrón que `ResultadoExportarVentas` (`ventas.service.ts`): nunca lanza, para que el componente muestre un mensaje en vez de una excepción sin manejar. */
export type ResultadoExportarInventario = { exito: true } | { exito: false; error: string };

/**
 * Respuesta de `POST /api/libros/trasladar` (`docs/plan-trasladar-libros.md` §4):
 * `fusionados` trae el PVP de ambos registros para que el vendedor pueda
 * revisar los que difieren; un fallo por libro (`fallidos`) no aborta el lote.
 */
export interface ResultadoTraslado {
  trasladados: string[];
  fusionados: { bookId: string; bookIdDestino: string; pvpDestino: number; pvpTrasladado: number }[];
  sinCambios: string[];
  fallidos: { bookId: string; motivo: string }[];
}

/** Resultado de `trasladarLibros` — nunca lanza, mismo patrón que `ResultadoOperacionLibro`. */
export type ResultadoOperacionTraslado = { exito: true; resultado: ResultadoTraslado } | { exito: false; error: string };

/**
 * Campos mínimos de `GET /api/libros/indice` (Tarea 3 del lote de
 * duplicados, `docs/plan-duplicados-catalogacion.md` §6) — deliberadamente
 * NO es un `Libro` completo (sin `editorial`/`porcentajeDescuentoEditorial`/
 * `cantidadTotal`/etc.): es un índice liviano para filtrar en memoria al
 * buscar por título/autor, no la ficha completa del libro.
 */
export interface LibroIndice {
  bookId: string;
  isbn: string | null;
  titulo: string;
  autor: string;
  ubicacionId: string;
  pvp: number;
  portadaUrl: string | null;
  cantidadDisponible: number;
}

/**
 * Cliente de `/api/libros` (tech-specs.md §5). `GET /api/libros` y
 * `GET /api/libros/:bookId` son públicos, sin autenticación. `cargarInventario`
 * (`GET /api/libros/inventario`), `editarLibro` (`PUT /api/libros/:bookId`),
 * `eliminarLibro` (`DELETE /api/libros/:bookId`), `exportarInventario`
 * (`GET /api/libros/exportar`) y `exportarRepetidos`
 * (`GET /api/libros/exportar-repetidos`) exigen sesión — el backend valida
 * siempre el rol real contra `babel-usuarios` (CLAUDE.md A01); este
 * servicio nunca decide por sí mismo si el usuario puede escribir/exportar.
 */
@Injectable({ providedIn: 'root' })
export class LibrosService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  private readonly librosSignal = signal<LibroIndice[]>([]);
  /** Último catálogo resuelto por `cargarCatalogo()`. */
  readonly libros = this.librosSignal.asReadonly();

  private readonly cargandoSignal = signal(false);
  readonly cargando = this.cargandoSignal.asReadonly();

  private readonly errorSignal = signal(false);
  /** `true` si la última llamada a `cargarCatalogo()` falló. */
  readonly error = this.errorSignal.asReadonly();

  private readonly inventarioSignal = signal<Libro[]>([]);
  /** Último listado completo (incluidos agotados) resuelto por `cargarInventario()` — pestaña "Editar" del área "Gestionar". */
  readonly inventario = this.inventarioSignal.asReadonly();

  private readonly cargandoInventarioSignal = signal(false);
  readonly cargandoInventario = this.cargandoInventarioSignal.asReadonly();

  private readonly errorInventarioSignal = signal(false);
  /** `true` si la última llamada a `cargarInventario()` falló (sin sesión, `403`, error de red). */
  readonly errorInventario = this.errorInventarioSignal.asReadonly();

  private readonly indiceSignal = signal<LibroIndice[]>([]);
  /** Índice ligero de todo el catálogo (Tarea 3 del lote de duplicados) — resuelto por `cargarIndice()`, cacheado una sola vez por sesión. */
  readonly indice = this.indiceSignal.asReadonly();
  /** `true` mientras ya hay una carga del índice en curso o completada — evita pedirlo dos veces en la misma sesión. */
  private indiceSolicitado = false;

  /**
   * Llama `GET /api/libros`. Nunca lanza: ante un error de red o del
   * servidor deja `libros` en `[]` y marca `error` en `true`, para que el
   * componente pueda mostrar un mensaje sin romper el renderizado SSR.
   */
  async cargarCatalogo(): Promise<void> {
    this.cargandoSignal.set(true);
    this.errorSignal.set(false);

    try {
      const libros = await firstValueFrom(this.http.get<LibroIndice[]>('/api/libros'));
      this.librosSignal.set(libros);
    } catch {
      this.librosSignal.set([]);
      this.errorSignal.set(true);
    } finally {
      this.cargandoSignal.set(false);
    }
  }

  /**
   * Llama `GET /api/libros/:bookId` (ficha pública, `TODO.md`) — endpoint
   * público, sin autenticación. Nunca lanza: ante `404`, cualquier otro
   * error HTTP o de red, devuelve `null` — el componente lo trata como
   * "libro no encontrado" (mismo criterio "nunca lanza" que
   * `cargarCatalogo`), sin distinguir la causa exacta ante el visitante.
   *
   * Devuelve `LibroConEjemplares` (Tarea 4 del lote de duplicados,
   * `docs/plan-duplicados-catalogacion.md` §7): SOLO los campos públicos más
   * `ubicacion` y `ejemplares`. No trae costo ni descuento editorial (hotfix
   * de seguridad, 2026-11-17): para eso, `obtenerLibroCompleto`.
   */
  async obtenerDetalle(bookId: string): Promise<LibroConEjemplares | null> {
    try {
      return await firstValueFrom(this.http.get<LibroConEjemplares>(`/api/libros/${bookId}`));
    } catch {
      return null;
    }
  }

  /**
   * Llama `GET /api/libros/:bookId/completo` con el ID Token actual — el libro
   * con TODOS sus campos (costo, descuento editorial, ubicación) para el
   * personal. La ficha pública (`obtenerDetalle`) ya no los trae. Lo usa
   * Catalogar al elegir o sumar ejemplares a un libro existente. Nunca
   * lanza: sin sesión, `403`, `404` o error de red devuelve `null`.
   */
  async obtenerLibroCompleto(bookId: string): Promise<LibroConUbicacion | null> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return null;
    }
    try {
      return await firstValueFrom(
        this.http.get<LibroConUbicacion>(`/api/libros/${bookId}/completo`, {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      );
    } catch {
      return null;
    }
  }

  /**
   * Llama `GET /api/libros/:bookId/conocimiento` con el ID Token actual: la
   * sinopsis, categorías, idioma, páginas y clasificación por edad de un
   * libro (ADR-018). Solo para el personal. Nunca lanza: sin sesión, `403`,
   * `404` o error de red devuelve `null` — y quien llama NO debe enviar
   * `conocimiento` al guardar, para no pisar lo que no pudo leer.
   */
  async obtenerConocimiento(bookId: string): Promise<ConocimientoLibro | null> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return null;
    }
    try {
      return await firstValueFrom(
        this.http.get<ConocimientoLibro>(`/api/libros/${bookId}/conocimiento`, {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      );
    } catch {
      return null;
    }
  }

  /**
   * Llama `GET /api/libros/:bookId/autoria`: lo que `babel-autores` sabe de quien escribe el libro (T-0051b). Solo para
   * el personal. Nunca lanza: sin sesión, `403`, `404` o error de red devuelve `null`.
   */
  async obtenerAutoria(bookId: string): Promise<AutoriaLibro | null> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return null;
    }
    try {
      return await firstValueFrom(
        this.http.get<AutoriaLibro>(`/api/libros/${bookId}/autoria`, { headers: { Authorization: `Bearer ${idToken}` } }),
      );
    } catch {
      return null;
    }
  }

  /** `PUT /api/libros/:bookId/autoria`: fija a mano el género de cada persona del campo de autor (lo manual gana). Nunca lanza. */
  async guardarAutoria(bookId: string, generos: (GeneroAutor | null)[]): Promise<ResultadoAutoria> {
    return this.escribirAutoria('put', bookId, { generos });
  }

  /** `DELETE /api/libros/:bookId/autoria`: deja a su autor sin datos. Nunca lanza. */
  async quitarAutoria(bookId: string): Promise<ResultadoAutoria> {
    return this.escribirAutoria('delete', bookId);
  }

  private async escribirAutoria(metodo: 'put' | 'delete', bookId: string, cuerpo?: object): Promise<ResultadoAutoria> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
    }
    const url = `/api/libros/${bookId}/autoria`;
    const opciones = { headers: { Authorization: `Bearer ${idToken}` } };
    try {
      const autoria = await firstValueFrom(
        metodo === 'put' ? this.http.put<AutoriaLibro>(url, cuerpo, opciones) : this.http.delete<AutoriaLibro>(url, opciones),
      );
      return { exito: true, autoria };
    } catch (error) {
      return { exito: false, error: this.mensajeError(error, 'No se pudo guardar la autoría.') };
    }
  }

  /** Extrae el mensaje de error del backend (`{ error: string }`) o cae a un mensaje genérico — mismo patrón que `UbicacionFisicaService`. */
  private mensajeError(error: unknown, mensajePorDefecto: string): string {
    return error instanceof HttpErrorResponse && typeof error.error?.error === 'string'
      ? error.error.error
      : mensajePorDefecto;
  }

  /**
   * Llama `GET /api/libros/inventario` con el ID Token actual — listado
   * completo de libros, incluidos los agotados (`cantidadDisponible: 0`),
   * para la pestaña "Editar" del área "Gestionar" (`TODO.md`). Nunca lanza:
   * ante cualquier caso sin autorización (sin sesión, `403`, error de red)
   * deja `inventario` en `[]` y marca `errorInventario` en `true`.
   */
  async cargarInventario(): Promise<void> {
    this.cargandoInventarioSignal.set(true);
    this.errorInventarioSignal.set(false);

    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      this.inventarioSignal.set([]);
      this.errorInventarioSignal.set(true);
      this.cargandoInventarioSignal.set(false);
      return;
    }

    try {
      const inventario = await firstValueFrom(
        this.http.get<Libro[]>('/api/libros/inventario', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      );
      this.inventarioSignal.set(inventario);
    } catch {
      this.inventarioSignal.set([]);
      this.errorInventarioSignal.set(true);
    } finally {
      this.cargandoInventarioSignal.set(false);
    }
  }

  /**
   * Llama `GET /api/libros/indice` con el ID Token actual (Tarea 3 del lote
   * de duplicados, `docs/plan-duplicados-catalogacion.md` §6) — índice
   * ligero de TODO el catálogo, para que `CatalogarLibroComponent` pueda
   * filtrar por título/autor en memoria antes de recurrir a la búsqueda
   * externa. Se pide UNA sola vez por sesión (`indiceSolicitado`): llamadas
   * posteriores son no-op, incluso si la primera falló — mismo criterio
   * "nunca lanza" que el resto del servicio, degradando en silencio a
   * "el índice queda vacío, todo pasa por la búsqueda externa" ante
   * cualquier error (sesión ausente, `403`, red).
   */
  async cargarIndice(): Promise<void> {
    if (this.indiceSolicitado) {
      return;
    }
    this.indiceSolicitado = true;

    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return;
    }

    try {
      const indice = await firstValueFrom(
        this.http.get<LibroIndice[]>('/api/libros/indice', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      );
      this.indiceSignal.set(indice);
    } catch {
      // Ante cualquier error, el índice queda vacío — `buscarCandidatos()`
      // cae siempre a la búsqueda externa como si Babel no tuviera nada.
    }
  }

  /**
   * Llama `PUT /api/libros/{bookId}` con el ID Token actual. Nunca lanza:
   * devuelve `{ exito: false, error }` ante sesión ausente, `403`, `404`,
   * `400` (ubicacionId inexistente o datos inválidos) o error de red. Tras
   * un `200` exitoso, recarga `inventario` con `cargarInventario()`.
   */
  async editarLibro(bookId: string, datos: DatosEditarLibro): Promise<ResultadoOperacionLibro> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'No se pudo editar el libro. Intenta de nuevo.' };
    }
    try {
      await firstValueFrom(
        this.http.put<Libro>(`/api/libros/${bookId}`, datos, {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      );
      await this.cargarInventario();
      return { exito: true };
    } catch (error) {
      return { exito: false, error: this.mensajeError(error, 'No se pudo editar el libro. Intenta de nuevo.') };
    }
  }

  /**
   * Llama `POST /api/libros/trasladar` con el ID Token actual — traslada en
   * bloque los `bookIds` a `ubicacionIdDestino` (pestaña "Trasladar").
   * Nunca lanza: devuelve `{ exito: false, error }` ante sesión ausente,
   * `400`/`403`/`401` o error de red. Tras un `200`, recarga `inventario`
   * con `cargarInventario()`.
   */
  async trasladarLibros(bookIds: string[], ubicacionIdDestino: string): Promise<ResultadoOperacionTraslado> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'No se pudo trasladar los libros. Intenta de nuevo.' };
    }
    try {
      const resultado = await firstValueFrom(
        this.http.post<ResultadoTraslado>(
          '/api/libros/trasladar',
          { bookIds, ubicacionIdDestino },
          { headers: { Authorization: `Bearer ${idToken}` } },
        ),
      );
      await this.cargarInventario();
      return { exito: true, resultado };
    } catch (error) {
      return { exito: false, error: this.mensajeError(error, 'No se pudo trasladar los libros. Intenta de nuevo.') };
    }
  }

  /**
   * Llama `DELETE /api/libros/{bookId}` con el ID Token actual. Nunca lanza:
   * devuelve `{ exito: false, error }` ante sesión ausente, `403` (exclusivo
   * de `administrador`, CLAUDE.md A01), `404` o error de red. Tras un `204`
   * exitoso, recarga `inventario` con `cargarInventario()`.
   */
  async eliminarLibro(bookId: string): Promise<ResultadoOperacionLibro> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'No se pudo eliminar el libro. Intenta de nuevo.' };
    }
    try {
      await firstValueFrom(
        this.http.delete<void>(`/api/libros/${bookId}`, {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      );
      await this.cargarInventario();
      return { exito: true };
    } catch (error) {
      return { exito: false, error: this.mensajeError(error, 'No se pudo eliminar el libro. Intenta de nuevo.') };
    }
  }

  /**
   * Llama `GET /api/libros/exportar` con el ID Token actual y dispara la
   * descarga del `.xlsx` recibido (`ajustes-finales.md` Tarea G) — mismo
   * patrón que `VentasService.exportarVentas` (blob binario, sin filtros).
   * Nunca lanza: ante sesión ausente, `403` (exclusivo de `administrador`,
   * CLAUDE.md A01) o error de red, devuelve `{ exito: false, error }`.
   */
  async exportarInventario(): Promise<ResultadoExportarInventario> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'No se pudo exportar el inventario. Intenta de nuevo.' };
    }

    try {
      const archivo = await firstValueFrom(
        this.http.get('/api/libros/exportar', {
          headers: { Authorization: `Bearer ${idToken}` },
          responseType: 'blob',
        }),
      );
      this.descargarArchivo(archivo, 'reporte-inventario.xlsx');
      return { exito: true };
    } catch (error) {
      return {
        exito: false,
        error: this.mensajeError(error, 'No se pudo exportar el inventario. Intenta de nuevo.'),
      };
    }
  }

  /**
   * Llama `GET /api/libros/exportar-repetidos` con el ID Token actual y
   * dispara la descarga del `.xlsx` recibido (Tarea 2 del lote de
   * duplicados, `docs/plan-duplicados-catalogacion.md` §5) — mismo patrón
   * que `exportarInventario`. Nunca lanza: ante sesión ausente, `403`
   * (exclusivo de `administrador`, CLAUDE.md A01) o error de red, devuelve
   * `{ exito: false, error }`.
   */
  async exportarRepetidos(): Promise<ResultadoExportarInventario> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'No se pudo exportar el reporte de repetidos. Intenta de nuevo.' };
    }

    try {
      const archivo = await firstValueFrom(
        this.http.get('/api/libros/exportar-repetidos', {
          headers: { Authorization: `Bearer ${idToken}` },
          responseType: 'blob',
        }),
      );
      this.descargarArchivo(archivo, 'reporte-repetidos.xlsx');
      return { exito: true };
    } catch (error) {
      return {
        exito: false,
        error: this.mensajeError(error, 'No se pudo exportar el reporte de repetidos. Intenta de nuevo.'),
      };
    }
  }

  /** Dispara la descarga de un blob en el navegador con un `<a>` temporal — mismo patrón que `VentasService`. */
  private descargarArchivo(archivo: Blob, nombreArchivo: string): void {
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreArchivo;
    enlace.click();
    URL.revokeObjectURL(url);
  }
}
