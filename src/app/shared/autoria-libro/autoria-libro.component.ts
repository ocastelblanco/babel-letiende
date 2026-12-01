import { Component, effect, inject, input, signal } from '@angular/core';
import { LibrosService } from '../../core/api/libros.service';
import type { AutoriaLibro, GeneroAutor, PersonaAutor } from '../../core/models/autoria.model';

/**
 * Bloque «Autor o autora» de Editar (T-0051b, ADR-019): muestra lo que `babel-autores` sabe de quien escribe el libro
 * (género, nacionalidad, años, lenguas, y el enlace a su entidad de Wikidata) y deja al personal corregir el género o
 * quitar los datos. Lo que se corrige queda como `manual` y gana sobre Wikidata. Sin dato no se presume: un libro cuyo
 * autor no tiene fila aparece «sin datos», y el asistente no afirma nada de quien lo escribe.
 *
 * Los datos son por **autor tal como está escrito** en el inventario: cambiar el campo Autor lleva al libro a otra
 * clave, y queda sin datos hasta cargarlos de nuevo. Todo se pinta con interpolación de Angular (A03); el enlace a
 * Wikidata solo se arma con un QID de forma `Q123`.
 */
@Component({
  selector: 'app-autoria-libro',
  templateUrl: './autoria-libro.component.html',
})
export class AutoriaLibroComponent {
  private readonly librosService = inject(LibrosService);

  readonly bookId = input.required<string>();

  protected readonly cargando = signal(true);
  protected readonly noDisponible = signal(false);
  protected readonly autoria = signal<AutoriaLibro | null>(null);
  /** Género elegido por cada nombre del campo (`''` = sin dato). */
  protected readonly elegidos = signal<string[]>([]);
  protected readonly guardando = signal(false);
  protected readonly mensaje = signal<{ texto: string; error: boolean } | null>(null);

  private readonly cargarAlCambiarElLibro = effect(() => {
    const bookId = this.bookId();
    void this.cargar(bookId);
  });

  private async cargar(bookId: string): Promise<void> {
    this.cargando.set(true);
    this.noDisponible.set(false);
    this.mensaje.set(null);
    const autoria = await this.librosService.obtenerAutoria(bookId);
    if (bookId !== this.bookId()) {
      return;
    }
    this.cargando.set(false);
    if (autoria === null) {
      this.noDisponible.set(true);
      return;
    }
    this.aplicar(autoria);
  }

  private aplicar(autoria: AutoriaLibro): void {
    this.autoria.set(autoria);
    this.elegidos.set(autoria.nombres.map((_, i) => autoria.fila?.personas[i]?.genero ?? ''));
  }

  protected persona(i: number): PersonaAutor | null {
    return this.autoria()?.fila?.personas[i] ?? null;
  }

  protected elegir(i: number, valor: string): void {
    this.elegidos.update((actual) => actual.map((g, j) => (j === i ? valor : g)));
    this.mensaje.set(null);
  }

  /** Hay un género distinto de lo guardado y al menos uno elegido. */
  protected hayCambios(): boolean {
    const autoria = this.autoria();
    const elegidos = this.elegidos();
    if (!autoria || elegidos.every((g) => g === '')) {
      return false;
    }
    return elegidos.some((g, i) => g !== (autoria.fila?.personas[i]?.genero ?? ''));
  }

  protected async guardar(): Promise<void> {
    this.guardando.set(true);
    const resultado = await this.librosService.guardarAutoria(
      this.bookId(),
      this.elegidos().map((g) => (g === '' ? null : (g as GeneroAutor))),
    );
    this.guardando.set(false);
    this.recibir(resultado, 'Autoría guardada. Queda como carga manual.');
  }

  protected async quitar(): Promise<void> {
    this.guardando.set(true);
    const resultado = await this.librosService.quitarAutoria(this.bookId());
    this.guardando.set(false);
    this.recibir(resultado, 'Datos del autor quitados: el libro queda sin datos de autoría.');
  }

  private recibir(resultado: Awaited<ReturnType<LibrosService['guardarAutoria']>>, exito: string): void {
    if (resultado.exito) {
      this.aplicar(resultado.autoria);
      this.mensaje.set({ texto: exito, error: false });
    } else {
      this.mensaje.set({ texto: resultado.error, error: true });
    }
  }

  protected enlaceWikidata(persona: PersonaAutor | null): string | null {
    return persona?.qid && /^Q\d+$/.test(persona.qid) ? `https://www.wikidata.org/wiki/${persona.qid}` : null;
  }

  protected detalle(persona: PersonaAutor): string {
    const partes: string[] = [];
    if (persona.nacionalidades.length > 0) {
      partes.push(persona.nacionalidades.map((n) => n.nombre).join(' / '));
    } else if (persona.paisNacimiento) {
      partes.push(`nació en ${persona.paisNacimiento.nombre}`);
    }
    if (persona.nacimiento !== null) {
      partes.push(`${persona.nacimiento}–${persona.muerte ?? ''}`);
    }
    if (persona.lenguas.length > 0) {
      partes.push(`escribe en ${persona.lenguas.map((l) => l.nombre).join(', ')}`);
    }
    return partes.join(' · ');
  }

  protected etiquetaFuente(): string {
    const fila = this.autoria()?.fila;
    if (!fila) return '';
    return fila.fuente === 'manual' ? `Carga manual (${fila.revisadoPor})` : `Wikidata, revisado por ${fila.revisadoPor}`;
  }
}
