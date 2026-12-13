import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  DatosEspacio,
  DatosMueble,
  DatosUbicacion,
  UbicacionFisicaService,
} from '../../core/api/ubicacion-fisica.service';
import { Espacio } from '../../core/models/espacio.model';
import { Mueble } from '../../core/models/mueble.model';
import { Ubicacion } from '../../core/models/ubicacion.model';

type Pestaña = 'espacios' | 'muebles' | 'ubicaciones';

/** Minúsculas y sin tildes, para que «cajon» encuentre «Cajón». */
function normalizarParaBuscar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Ruta protegida `/admin/ubicaciones` (`RoleGuard('administrador')`,
 * `TODO.md` Tarea 2) — CRUD del modelo jerárquico de ubicación física
 * Espacio → Mueble → Ubicación, que reemplazó al antiguo `Estante`
 * (`GestionEstantesComponent`/`/admin/estantes` ya no existen —
 * `CatalogarLibroComponent`/`CambiarUbicacionComponent` consumen este
 * modelo desde `TODO.md` Tarea 1).
 *
 * 3 pestañas independientes (`pestanaActiva`), cada una con su propio
 * formulario único crear/editar oculto por defecto (`DESIGN.md` §4,
 * establecido por `GestionSitiosScrapingComponent`): un signal
 * `[entidad]EditandoId` distingue el modo. La autorización real la vuelve a
 * verificar siempre `UbicacionFisicaService`/el backend (`CLAUDE.md` A01) —
 * este componente nunca decide por sí mismo si el usuario puede escribir.
 *
 * Pestaña "Muebles": el `<select>` de Espacio es obligatorio (todo mueble
 * pertenece a un espacio). Pestaña "Ubicaciones": el `<select>` de Espacio
 * es solo un filtro de ayuda (no se envía al backend, que solo guarda
 * `muebleId`) — al cambiarlo se recalculan las opciones del `<select>` de
 * Mueble y se limpia la selección previa (cascada,
 * `alCambiarEspacioEnFormularioUbicacion`).
 */
@Component({
  selector: 'app-gestion-ubicacion-fisica',
  imports: [ReactiveFormsModule],
  templateUrl: './gestion-ubicacion-fisica.component.html',
})
export class GestionUbicacionFisicaComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly ubicacionFisicaService = inject(UbicacionFisicaService);

  protected readonly pestanaActiva = signal<Pestaña>('espacios');

  protected readonly espacios = this.ubicacionFisicaService.espacios;
  protected readonly errorCargaEspacios = this.ubicacionFisicaService.errorEspacios;
  protected readonly muebles = this.ubicacionFisicaService.muebles;
  protected readonly errorCargaMuebles = this.ubicacionFisicaService.errorMuebles;
  protected readonly ubicaciones = this.ubicacionFisicaService.ubicaciones;
  protected readonly errorCargaUbicaciones = this.ubicacionFisicaService.errorUbicaciones;

  protected readonly mensajeExito = signal<string | null>(null);
  protected readonly mensajeError = signal<string | null>(null);

  // ---------------------------------------------------------------------
  // Espacios
  // ---------------------------------------------------------------------

  protected readonly guardandoEspacio = signal(false);
  protected readonly eliminandoEspacioId = signal<string | null>(null);
  protected readonly formularioEspacioVisible = signal(false);
  protected readonly espacioEditandoId = signal<string | null>(null);
  protected readonly formularioEspacio = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
  });

  // ---------------------------------------------------------------------
  // Muebles
  // ---------------------------------------------------------------------

  protected readonly guardandoMueble = signal(false);
  protected readonly eliminandoMuebleId = signal<string | null>(null);
  protected readonly formularioMuebleVisible = signal(false);
  protected readonly muebleEditandoId = signal<string | null>(null);
  protected readonly formularioMueble = this.fb.nonNullable.group({
    espacioId: ['', Validators.required],
    nombre: ['', Validators.required],
  });

  // ---------------------------------------------------------------------
  // Ubicaciones
  // ---------------------------------------------------------------------

  protected readonly guardandoUbicacion = signal(false);
  protected readonly eliminandoUbicacionId = signal<string | null>(null);
  protected readonly formularioUbicacionVisible = signal(false);
  protected readonly ubicacionEditandoId = signal<string | null>(null);
  /** Espacio elegido en el formulario de Ubicaciones — solo filtra el `<select>` de Mueble, no se envía al backend. */
  protected readonly espacioIdSeleccionadoUbicacion = signal('');
  protected readonly formularioUbicacion = this.fb.nonNullable.group({
    espacioId: ['', Validators.required],
    muebleId: ['', Validators.required],
    nombre: ['', Validators.required],
  });

  /** Muebles del espacio elegido en el formulario de Ubicaciones (cascada Espacio → Mueble). */
  protected readonly mueblesDelEspacioSeleccionado = computed(() =>
    this.muebles().filter((mueble) => mueble.espacioId === this.espacioIdSeleccionadoUbicacion()),
  );

  // ---------------------------------------------------------------------
  // Filtros de las listas (solo en pantalla; no tocan el backend)
  // ---------------------------------------------------------------------

  /** Filtros de la pestaña Muebles: espacio (vacío = todos) y texto del nombre. */
  protected readonly filtroMuebleEspacioId = signal('');
  protected readonly filtroMuebleTexto = signal('');

  /** Filtros de la pestaña Ubicaciones: espacio, mueble (ambos vacíos = todos) y texto del nombre. */
  protected readonly filtroUbicacionEspacioId = signal('');
  protected readonly filtroUbicacionMuebleId = signal('');
  protected readonly filtroUbicacionTexto = signal('');

  protected readonly mueblesFiltrados = computed(() => {
    const espacioId = this.filtroMuebleEspacioId();
    const texto = normalizarParaBuscar(this.filtroMuebleTexto());
    return this.muebles().filter(
      (mueble) =>
        (espacioId === '' || mueble.espacioId === espacioId) && normalizarParaBuscar(mueble.nombre).includes(texto),
    );
  });

  /** Opciones del filtro «Mueble» de Ubicaciones: los del espacio elegido, o todos si no hay espacio. */
  protected readonly mueblesParaFiltroUbicacion = computed(() => {
    const espacioId = this.filtroUbicacionEspacioId();
    return espacioId === '' ? this.muebles() : this.muebles().filter((mueble) => mueble.espacioId === espacioId);
  });

  protected readonly ubicacionesFiltradas = computed(() => {
    const espacioId = this.filtroUbicacionEspacioId();
    const muebleId = this.filtroUbicacionMuebleId();
    const texto = normalizarParaBuscar(this.filtroUbicacionTexto());
    const muebles = this.muebles();
    return this.ubicaciones().filter((ubicacion) => {
      if (muebleId !== '' && ubicacion.muebleId !== muebleId) {
        return false;
      }
      if (espacioId !== '') {
        const mueble = muebles.find((candidato) => candidato.muebleId === ubicacion.muebleId);
        if (mueble?.espacioId !== espacioId) {
          return false;
        }
      }
      return normalizarParaBuscar(ubicacion.nombre).includes(texto);
    });
  });

  protected readonly hayFiltroMuebles = computed(
    () => this.filtroMuebleEspacioId() !== '' || this.filtroMuebleTexto().trim() !== '',
  );
  protected readonly hayFiltroUbicaciones = computed(
    () =>
      this.filtroUbicacionEspacioId() !== '' ||
      this.filtroUbicacionMuebleId() !== '' ||
      this.filtroUbicacionTexto().trim() !== '',
  );

  /** Valor de un `<input>` o `<select>` que disparó el evento (evita `$any` en la plantilla). */
  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected limpiarFiltrosMuebles(): void {
    this.filtroMuebleEspacioId.set('');
    this.filtroMuebleTexto.set('');
  }

  protected limpiarFiltrosUbicaciones(): void {
    this.filtroUbicacionEspacioId.set('');
    this.filtroUbicacionMuebleId.set('');
    this.filtroUbicacionTexto.set('');
  }

  /** Cambiar el espacio del filtro de Ubicaciones descarta el mueble elegido, que puede no pertenecerle. */
  protected alCambiarFiltroEspacioUbicacion(espacioId: string): void {
    this.filtroUbicacionEspacioId.set(espacioId);
    this.filtroUbicacionMuebleId.set('');
  }

  // ---------------------------------------------------------------------
  // Mover un mueble a otro espacio
  // ---------------------------------------------------------------------

  /** Mueble cuyo panel «Mover» está abierto (uno a la vez) y espacio de destino elegido. */
  protected readonly muebleMoviendoId = signal<string | null>(null);
  protected readonly espacioDestinoMover = signal('');
  protected readonly moviendoMueble = signal(false);

  protected abrirMover(mueble: Mueble): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.espacioDestinoMover.set('');
    this.muebleMoviendoId.set(mueble.muebleId);
  }

  protected cancelarMover(): void {
    this.muebleMoviendoId.set(null);
    this.espacioDestinoMover.set('');
  }

  /** Espacios a los que se puede mover un mueble: todos menos el actual. */
  protected espaciosDestino(mueble: Mueble): Espacio[] {
    return this.espacios().filter((espacio) => espacio.espacioId !== mueble.espacioId);
  }

  protected async confirmarMover(mueble: Mueble): Promise<void> {
    const destino = this.espacioDestinoMover();
    if (destino === '' || destino === mueble.espacioId) {
      return;
    }
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    this.moviendoMueble.set(true);
    try {
      const resultado = await this.ubicacionFisicaService.actualizarMueble(mueble.muebleId, {
        nombre: mueble.nombre,
        espacioId: destino,
      });
      if (resultado.exito) {
        this.mensajeExito.set(`«${mueble.nombre}» ahora está en «${this.nombreEspacio(destino)}».`);
        this.cancelarMover();
      } else {
        this.mensajeError.set(resultado.error);
      }
    } finally {
      this.moviendoMueble.set(false);
    }
  }

  // ---------------------------------------------------------------------
  // Estantes en lote («Estante 1 a N»)
  // ---------------------------------------------------------------------

  /** Tope por tanda: evita crear cientos de ubicaciones por un número mal escrito. */
  protected readonly maximoLote = 50;

  protected readonly formularioLoteVisible = signal(false);
  protected readonly guardandoLote = signal(false);
  protected readonly espacioIdLote = signal('');
  protected readonly formularioLote = this.fb.nonNullable.group({
    espacioId: ['', Validators.required],
    muebleId: ['', Validators.required],
    prefijo: ['Estante', Validators.required],
    desde: [1, [Validators.required, Validators.min(1)]],
    hasta: [10, [Validators.required, Validators.min(1)]],
  });
  /** Se actualiza con cada cambio del formulario para que la vista previa sea reactiva. */
  private readonly valoresLote = signal(this.formularioLote.getRawValue());

  protected readonly mueblesDelEspacioLote = computed(() =>
    this.muebles().filter((mueble) => mueble.espacioId === this.espacioIdLote()),
  );

  /** Nombres «prefijo N» del rango, cada uno marcado si ya existe en ese mueble (se omitirá). */
  protected readonly vistaPreviaLote = computed(() => {
    const { muebleId, prefijo, desde, hasta } = this.valoresLote();
    const nombrePrefijo = prefijo.trim();
    if (!muebleId || !nombrePrefijo || !Number.isInteger(desde) || !Number.isInteger(hasta) || desde < 1 || hasta < desde) {
      return [];
    }
    const existentes = new Set(
      this.ubicaciones()
        .filter((ubicacion) => ubicacion.muebleId === muebleId)
        .map((ubicacion) => normalizarParaBuscar(ubicacion.nombre)),
    );
    const cantidad = Math.min(hasta - desde + 1, this.maximoLote + 1);
    return Array.from({ length: cantidad }, (_, i) => {
      const nombre = `${nombrePrefijo} ${desde + i}`;
      return { nombre, existe: existentes.has(normalizarParaBuscar(nombre)) };
    });
  });

  protected readonly rangoLoteExcedeMaximo = computed(() => {
    const { desde, hasta } = this.valoresLote();
    return Number.isInteger(desde) && Number.isInteger(hasta) && hasta - desde + 1 > this.maximoLote;
  });
  protected readonly rangoLoteInvertido = computed(() => {
    const { desde, hasta } = this.valoresLote();
    return Number.isInteger(desde) && Number.isInteger(hasta) && hasta < desde;
  });
  protected readonly nombresNuevosLote = computed(() =>
    this.rangoLoteExcedeMaximo()
      ? []
      : this.vistaPreviaLote()
          .filter((item) => !item.existe)
          .map((item) => item.nombre),
  );

  constructor() {
    this.formularioLote.valueChanges.subscribe(() => this.valoresLote.set(this.formularioLote.getRawValue()));
  }

  protected abrirFormularioLote(): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.espacioIdLote.set('');
    this.formularioLote.reset({ espacioId: '', muebleId: '', prefijo: 'Estante', desde: 1, hasta: 10 });
    this.formularioLoteVisible.set(true);
  }

  protected cancelarLote(): void {
    this.formularioLoteVisible.set(false);
  }

  protected alCambiarEspacioEnFormularioLote(): void {
    this.espacioIdLote.set(this.formularioLote.controls.espacioId.value);
    this.formularioLote.controls.muebleId.setValue('');
  }

  protected async guardarLote(): Promise<void> {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    if (this.formularioLote.invalid || this.rangoLoteExcedeMaximo() || this.rangoLoteInvertido()) {
      this.formularioLote.markAllAsTouched();
      return;
    }
    const nombres = this.nombresNuevosLote();
    if (nombres.length === 0) {
      this.mensajeError.set('Todas las ubicaciones del rango ya existen en ese mueble.');
      return;
    }

    this.guardandoLote.set(true);
    try {
      const omitidas = this.vistaPreviaLote().length - nombres.length;
      const resultado = await this.ubicacionFisicaService.crearUbicacionesEnLote(
        this.formularioLote.controls.muebleId.value,
        nombres,
      );
      if (resultado.error) {
        this.mensajeError.set(`Se crearon ${resultado.creadas} de ${nombres.length}. ${resultado.error}`);
      } else {
        const sufijo = omitidas > 0 ? ` (${omitidas} ya existían y se omitieron)` : '';
        this.mensajeExito.set(`Se crearon ${resultado.creadas} ubicaciones${sufijo}.`);
        this.formularioLoteVisible.set(false);
      }
    } finally {
      this.guardandoLote.set(false);
    }
  }

  ngOnInit(): void {
    void this.ubicacionFisicaService.cargarEspacios();
    void this.ubicacionFisicaService.cargarMuebles();
    void this.ubicacionFisicaService.cargarUbicaciones();
  }

  protected cambiarPestana(pestaña: Pestaña): void {
    this.pestanaActiva.set(pestaña);
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
  }

  /** Nombre del espacio dado su id, para mostrar a qué espacio pertenece un mueble en la lista. */
  protected nombreEspacio(espacioId: string): string {
    return this.espacios().find((espacio) => espacio.espacioId === espacioId)?.nombre ?? 'Espacio desconocido';
  }

  /** Nombre del mueble dado su id, para mostrar a qué mueble pertenece una ubicación en la lista. */
  protected nombreMueble(muebleId: string): string {
    return this.muebles().find((mueble) => mueble.muebleId === muebleId)?.nombre ?? 'Mueble desconocido';
  }

  /** Nombre del espacio al que pertenece una ubicación, resuelto vía su mueble. */
  protected nombreEspacioDeUbicacion(muebleId: string): string {
    const mueble = this.muebles().find((mueble) => mueble.muebleId === muebleId);
    return mueble ? this.nombreEspacio(mueble.espacioId) : 'Espacio desconocido';
  }

  // ---------------------------------------------------------------------
  // Espacios
  // ---------------------------------------------------------------------

  protected agregarEspacio(): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.espacioEditandoId.set(null);
    this.formularioEspacio.reset({ nombre: '' });
    this.formularioEspacioVisible.set(true);
  }

  protected editarEspacio(espacio: Espacio): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.espacioEditandoId.set(espacio.espacioId);
    this.formularioEspacio.setValue({ nombre: espacio.nombre });
    this.formularioEspacioVisible.set(true);
  }

  protected cancelarEdicionEspacio(): void {
    this.espacioEditandoId.set(null);
    this.formularioEspacio.reset({ nombre: '' });
    this.formularioEspacioVisible.set(false);
  }

  protected async guardarEspacio(): Promise<void> {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    if (this.formularioEspacio.invalid) {
      this.formularioEspacio.markAllAsTouched();
      return;
    }

    const datos: DatosEspacio = this.formularioEspacio.getRawValue();
    const idEditando = this.espacioEditandoId();

    this.guardandoEspacio.set(true);
    try {
      const resultado = idEditando
        ? await this.ubicacionFisicaService.actualizarEspacio(idEditando, datos)
        : await this.ubicacionFisicaService.crearEspacio(datos);

      if (resultado.exito) {
        this.mensajeExito.set(idEditando ? 'Espacio actualizado correctamente.' : 'Espacio creado correctamente.');
        this.cancelarEdicionEspacio();
      } else {
        this.mensajeError.set(resultado.error);
      }
    } finally {
      this.guardandoEspacio.set(false);
    }
  }

  protected async eliminarEspacio(espacio: Espacio): Promise<void> {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    if (!confirm(`¿Eliminar el espacio "${espacio.nombre}"?`)) {
      return;
    }

    this.eliminandoEspacioId.set(espacio.espacioId);
    try {
      const resultado = await this.ubicacionFisicaService.eliminarEspacio(espacio.espacioId);
      if (resultado.exito) {
        this.mensajeExito.set('Espacio eliminado correctamente.');
        if (this.espacioEditandoId() === espacio.espacioId) {
          this.cancelarEdicionEspacio();
        }
      } else {
        this.mensajeError.set(resultado.error);
      }
    } finally {
      this.eliminandoEspacioId.set(null);
    }
  }

  // ---------------------------------------------------------------------
  // Muebles
  // ---------------------------------------------------------------------

  protected agregarMueble(): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.muebleEditandoId.set(null);
    this.formularioMueble.reset({ espacioId: '', nombre: '' });
    this.formularioMuebleVisible.set(true);
  }

  protected editarMueble(mueble: Mueble): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.muebleEditandoId.set(mueble.muebleId);
    this.formularioMueble.setValue({ espacioId: mueble.espacioId, nombre: mueble.nombre });
    this.formularioMuebleVisible.set(true);
  }

  protected cancelarEdicionMueble(): void {
    this.muebleEditandoId.set(null);
    this.formularioMueble.reset({ espacioId: '', nombre: '' });
    this.formularioMuebleVisible.set(false);
  }

  protected async guardarMueble(): Promise<void> {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    if (this.formularioMueble.invalid) {
      this.formularioMueble.markAllAsTouched();
      return;
    }

    const datos: DatosMueble = this.formularioMueble.getRawValue();
    const idEditando = this.muebleEditandoId();

    this.guardandoMueble.set(true);
    try {
      const resultado = idEditando
        ? await this.ubicacionFisicaService.actualizarMueble(idEditando, datos)
        : await this.ubicacionFisicaService.crearMueble(datos);

      if (resultado.exito) {
        this.mensajeExito.set(idEditando ? 'Mueble actualizado correctamente.' : 'Mueble creado correctamente.');
        this.cancelarEdicionMueble();
      } else {
        this.mensajeError.set(resultado.error);
      }
    } finally {
      this.guardandoMueble.set(false);
    }
  }

  protected async eliminarMueble(mueble: Mueble): Promise<void> {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    if (!confirm(`¿Eliminar el mueble "${mueble.nombre}"?`)) {
      return;
    }

    this.eliminandoMuebleId.set(mueble.muebleId);
    try {
      const resultado = await this.ubicacionFisicaService.eliminarMueble(mueble.muebleId);
      if (resultado.exito) {
        this.mensajeExito.set('Mueble eliminado correctamente.');
        if (this.muebleEditandoId() === mueble.muebleId) {
          this.cancelarEdicionMueble();
        }
      } else {
        this.mensajeError.set(resultado.error);
      }
    } finally {
      this.eliminandoMuebleId.set(null);
    }
  }

  // ---------------------------------------------------------------------
  // Ubicaciones
  // ---------------------------------------------------------------------

  protected agregarUbicacion(): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.ubicacionEditandoId.set(null);
    this.espacioIdSeleccionadoUbicacion.set('');
    this.formularioUbicacion.reset({ espacioId: '', muebleId: '', nombre: '' });
    this.formularioUbicacionVisible.set(true);
  }

  protected editarUbicacion(ubicacion: Ubicacion): void {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);
    this.ubicacionEditandoId.set(ubicacion.ubicacionId);
    const mueble = this.muebles().find((mueble) => mueble.muebleId === ubicacion.muebleId);
    const espacioId = mueble?.espacioId ?? '';
    this.espacioIdSeleccionadoUbicacion.set(espacioId);
    this.formularioUbicacion.setValue({ espacioId, muebleId: ubicacion.muebleId, nombre: ubicacion.nombre });
    this.formularioUbicacionVisible.set(true);
  }

  protected cancelarEdicionUbicacion(): void {
    this.ubicacionEditandoId.set(null);
    this.espacioIdSeleccionadoUbicacion.set('');
    this.formularioUbicacion.reset({ espacioId: '', muebleId: '', nombre: '' });
    this.formularioUbicacionVisible.set(false);
  }

  /** Cambiar el Espacio en el formulario de Ubicaciones recalcula las opciones de Mueble y limpia la selección previa (cascada). */
  protected alCambiarEspacioEnFormularioUbicacion(): void {
    this.espacioIdSeleccionadoUbicacion.set(this.formularioUbicacion.controls.espacioId.value);
    this.formularioUbicacion.controls.muebleId.setValue('');
  }

  protected async guardarUbicacion(): Promise<void> {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    if (this.formularioUbicacion.invalid) {
      this.formularioUbicacion.markAllAsTouched();
      return;
    }

    const valores = this.formularioUbicacion.getRawValue();
    const datos: DatosUbicacion = { nombre: valores.nombre, muebleId: valores.muebleId };
    const idEditando = this.ubicacionEditandoId();

    this.guardandoUbicacion.set(true);
    try {
      const resultado = idEditando
        ? await this.ubicacionFisicaService.actualizarUbicacion(idEditando, datos)
        : await this.ubicacionFisicaService.crearUbicacion(datos);

      if (resultado.exito) {
        this.mensajeExito.set(idEditando ? 'Ubicación actualizada correctamente.' : 'Ubicación creada correctamente.');
        this.cancelarEdicionUbicacion();
      } else {
        this.mensajeError.set(resultado.error);
      }
    } finally {
      this.guardandoUbicacion.set(false);
    }
  }

  protected async eliminarUbicacion(ubicacion: Ubicacion): Promise<void> {
    this.mensajeExito.set(null);
    this.mensajeError.set(null);

    if (!confirm(`¿Eliminar la ubicación "${ubicacion.nombre}"?`)) {
      return;
    }

    this.eliminandoUbicacionId.set(ubicacion.ubicacionId);
    try {
      const resultado = await this.ubicacionFisicaService.eliminarUbicacion(ubicacion.ubicacionId);
      if (resultado.exito) {
        this.mensajeExito.set('Ubicación eliminada correctamente.');
        if (this.ubicacionEditandoId() === ubicacion.ubicacionId) {
          this.cancelarEdicionUbicacion();
        }
      } else {
        this.mensajeError.set(resultado.error);
      }
    } finally {
      this.eliminandoUbicacionId.set(null);
    }
  }
}
