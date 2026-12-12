import { Component, ElementRef, OnDestroy, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { LibrosService } from '../../core/api/libros.service';
import { UbicacionFisicaService } from '../../core/api/ubicacion-fisica.service';
import type { Libro } from '../../core/models/libro.model';
import { EscanerCodigoBarrasComponent } from '../../shared/escaner-codigo-barras/escaner-codigo-barras.component';
import { SinPortadaFallbackDirective } from '../../shared/directivas/sin-portada-fallback.directive';

type SubPestana = 'camara' | 'pistola';

/** Un ISBN-13 completo: la pistola lo da por terminado sin esperar el Enter. */
const LONGITUD_ISBN_13 = 13;
/** Duración del toast antes de borrarse solo. */
const MS_TOAST = 2500;

/** Resumen del último intento de reubicación, con los títulos ya resueltos. */
interface ResumenReubicacion {
  reubicados: number;
  fusionados: number;
  sinCambios: number;
  fallidos: { titulo: string; motivo: string }[];
}

/**
 * Pestaña "Reubicar" del área "Gestionar" (`/catalogar`,
 * `docs/plan-reubicacion-masiva.md`): reubica en bloque los libros cuyo
 * código de barras se captura con la cámara o con una pistola lectora, hacia
 * una ubicación destino elegida de antemano.
 *
 * Cada ISBN se busca en memoria sobre el inventario ya cargado
 * (`LibrosService.inventario`, sin llamadas por escaneo). Mover los libros
 * reutiliza `POST /api/libros/trasladar` (rol, destino y fusión por ISBN los
 * resuelve el backend, CLAUDE.md A01), así que no hay backend nuevo.
 * Los avisos al usuario son toasts (texto plano, interpolación estándar).
 */
@Component({
  selector: 'app-reubicacion-masiva',
  imports: [EscanerCodigoBarrasComponent, SinPortadaFallbackDirective],
  templateUrl: './reubicacion-masiva.component.html',
})
export class ReubicacionMasivaComponent implements OnInit, OnDestroy {
  private readonly librosService = inject(LibrosService);
  private readonly ubicacionFisicaService = inject(UbicacionFisicaService);

  protected readonly espacios = this.ubicacionFisicaService.espacios;
  protected readonly muebles = this.ubicacionFisicaService.muebles;
  protected readonly ubicaciones = this.ubicacionFisicaService.ubicaciones;
  protected readonly inventario = this.librosService.inventario;
  protected readonly cargandoInventario = this.librosService.cargandoInventario;

  // --- Panel 1: destino ---
  protected readonly destinoEspacioId = signal('');
  protected readonly destinoMuebleId = signal('');
  protected readonly destinoUbicacionId = signal('');
  protected readonly destinoMuebles = computed(() =>
    this.muebles().filter((mueble) => mueble.espacioId === this.destinoEspacioId()),
  );
  protected readonly destinoUbicaciones = computed(() =>
    this.ubicaciones().filter((ubicacion) => ubicacion.muebleId === this.destinoMuebleId()),
  );

  // --- Panel 2: captura ---
  protected readonly subpestana = signal<SubPestana>('camara');
  private readonly campoIsbn = viewChild<ElementRef<HTMLInputElement>>('campoIsbn');

  // --- Panel 3: lista ---
  protected readonly lista = signal<Libro[]>([]);
  /** Candidatos cuando un ISBN tiene varios registros: el usuario elige cuál mover. */
  protected readonly candidatos = signal<Libro[] | null>(null);
  protected readonly reubicando = signal(false);
  protected readonly resumen = signal<ResumenReubicacion | null>(null);
  protected readonly toast = signal<string | null>(null);
  private temporizadorToast: ReturnType<typeof setTimeout> | null = null;

  /** El destino no se puede cambiar mientras haya libros en la lista (paso 9 del flujo). */
  protected readonly destinoBloqueado = computed(() => this.lista().length > 0 || this.reubicando());

  constructor() {
    // El campo ISBN gana el foco al abrir la subpestaña "Pistola de captura" y al cerrarse el pop-up de elección.
    effect(() => {
      const campo = this.campoIsbn();
      if (campo && this.subpestana() === 'pistola' && this.candidatos() === null) {
        campo.nativeElement.focus();
      }
    });
  }

  ngOnInit(): void {
    void this.librosService.cargarInventario();
    void this.ubicacionFisicaService.cargarEspacios();
    void this.ubicacionFisicaService.cargarMuebles();
    void this.ubicacionFisicaService.cargarUbicaciones();
  }

  ngOnDestroy(): void {
    if (this.temporizadorToast) {
      clearTimeout(this.temporizadorToast);
    }
  }

  /** "Espacio › Mueble › Ubicación" de una ubicación, o `'—'` si algún eslabón ya no existe. */
  protected rutaUbicacion(ubicacionId: string): string {
    const ubicacion = this.ubicaciones().find((candidata) => candidata.ubicacionId === ubicacionId);
    const mueble = ubicacion && this.muebles().find((candidato) => candidato.muebleId === ubicacion.muebleId);
    const espacio = mueble && this.espacios().find((candidato) => candidato.espacioId === mueble.espacioId);
    if (!ubicacion || !mueble || !espacio) {
      return '—';
    }
    return `${espacio.nombre} › ${mueble.nombre} › ${ubicacion.nombre}`;
  }

  protected alCambiarDestinoEspacio(valor: string): void {
    this.destinoEspacioId.set(valor);
    this.destinoMuebleId.set('');
    this.destinoUbicacionId.set('');
  }

  protected alCambiarDestinoMueble(valor: string): void {
    this.destinoMuebleId.set(valor);
    this.destinoUbicacionId.set('');
  }

  protected cambiarSubpestana(valor: SubPestana): void {
    this.subpestana.set(valor);
  }

  // --- Captura ---

  /** Entrada de la pistola o del teclado: se procesa al completar 13 dígitos (el Enter se maneja aparte). */
  protected alEscribirIsbn(campo: HTMLInputElement): void {
    if (this.normalizarIsbn(campo.value).length === LONGITUD_ISBN_13) {
      this.procesarCampo(campo);
    }
  }

  /** La pistola envía Enter al terminar; también sirve para un ISBN escrito a mano de otra longitud. */
  protected alPulsarEnter(campo: HTMLInputElement, evento: Event): void {
    evento.preventDefault();
    this.procesarCampo(campo);
  }

  private procesarCampo(campo: HTMLInputElement): void {
    const isbn = campo.value;
    campo.value = '';
    if (this.normalizarIsbn(isbn) !== '') {
      this.agregarPorIsbn(isbn, false);
    }
    campo.focus();
  }

  /** ISBN detectado por la cámara (el escáner sigue abierto). */
  protected alDetectarCodigo(codigo: string): void {
    this.agregarPorIsbn(codigo, true);
  }

  private normalizarIsbn(isbn: string): string {
    return isbn.replace(/[\s-]/g, '');
  }

  private agregarPorIsbn(isbn: string, desdeCamara: boolean): void {
    // Con el pop-up de elección abierto no se atiende otra captura (la cámara sigue emitiendo).
    if (this.candidatos() !== null || !this.destinoUbicacionId()) {
      return;
    }
    const normalizado = this.normalizarIsbn(isbn);
    const encontrados = this.inventario().filter(
      (libro) => libro.isbn !== null && this.normalizarIsbn(libro.isbn) === normalizado,
    );
    if (encontrados.length === 0) {
      this.mostrarToast('🚫 Libro no encontrado');
      return;
    }
    if (encontrados.length === 1) {
      this.agregarLibro(encontrados[0], desdeCamara);
      return;
    }
    this.candidatos.set(encontrados);
  }

  private agregarLibro(libro: Libro, desdeCamara: boolean): void {
    if (this.lista().some((agregado) => agregado.bookId === libro.bookId)) {
      this.mostrarToast('Este libro ya está en la lista');
      return;
    }
    if (libro.ubicacionId === this.destinoUbicacionId()) {
      this.mostrarToast('Este libro ya está en la ubicación destino');
      return;
    }
    this.resumen.set(null);
    this.lista.update((actual) => [libro, ...actual]);
    if (desdeCamara) {
      this.mostrarToast('✅ Libro capturado correctamente');
    }
  }

  /** El usuario eligió uno de varios registros con el mismo ISBN. */
  protected elegirCandidato(libro: Libro): void {
    this.candidatos.set(null);
    this.agregarLibro(libro, this.subpestana() === 'camara');
  }

  protected cancelarEleccion(): void {
    this.candidatos.set(null);
  }

  protected quitarLibro(bookId: string): void {
    this.lista.update((actual) => actual.filter((libro) => libro.bookId !== bookId));
  }

  protected mostrarToast(mensaje: string): void {
    if (this.temporizadorToast) {
      clearTimeout(this.temporizadorToast);
    }
    this.toast.set(mensaje);
    this.temporizadorToast = setTimeout(() => {
      this.toast.set(null);
      this.temporizadorToast = null;
    }, MS_TOAST);
  }

  // --- Reubicar ---

  protected async reubicar(): Promise<void> {
    const destino = this.destinoUbicacionId();
    const libros = this.lista();
    if (!destino || libros.length === 0 || this.reubicando()) {
      return;
    }

    this.reubicando.set(true);
    const resultado = await this.librosService.trasladarLibros(
      libros.map((libro) => libro.bookId),
      destino,
    );
    this.reubicando.set(false);

    if (!resultado.exito) {
      this.mostrarToast(`🚫 ${resultado.error}`);
      return;
    }

    const datos = resultado.resultado;
    const tituloPorId = new Map(libros.map((libro) => [libro.bookId, libro.titulo]));
    const idsFallidos = new Set(datos.fallidos.map((fallo) => fallo.bookId));
    // Los que fallaron se quedan en la lista para reintentarlos; el resto se limpia.
    this.lista.set(libros.filter((libro) => idsFallidos.has(libro.bookId)));
    this.resumen.set({
      reubicados: datos.trasladados.length,
      fusionados: datos.fusionados.length,
      sinCambios: datos.sinCambios.length,
      fallidos: datos.fallidos.map((fallo) => ({
        titulo: tituloPorId.get(fallo.bookId) ?? fallo.bookId,
        motivo: fallo.motivo,
      })),
    });
  }
}
