import { Component, OnInit, inject, signal } from '@angular/core';
import { RevisionMelquiadesService } from '../../core/api/revision-melquiades.service';
import { ColaRevision, Veredicto } from '../../core/models/revision-melquiades.model';

/**
 * Pestaña «Revisión» de `/admin/melquiades` (T-0080c): el administrador ve una pregunta (enmascarada) y los libros que
 * Melquíades propuso, y da un veredicto «bien / mal recomendado / inventado» con una nota opcional. La pregunta solo
 * se muestra aquí; el veredicto no la guarda.
 */
@Component({
  selector: 'app-revision-melquiades',
  imports: [],
  templateUrl: './revision-melquiades.component.html',
})
export class RevisionMelquiadesComponent implements OnInit {
  private readonly servicio = inject(RevisionMelquiadesService);

  protected readonly cola = signal<ColaRevision | null>(null);
  protected readonly nota = signal('');
  protected readonly cargando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly opciones: readonly { valor: Veredicto; texto: string }[] = [
    { valor: 'bien', texto: 'Bien recomendado' },
    { valor: 'mal', texto: 'Mal recomendado' },
    { valor: 'inventado', texto: 'Inventado' },
  ];

  ngOnInit(): void {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    const resultado = await this.servicio.siguiente();
    if (resultado.exito) {
      this.cola.set(resultado.cola);
      this.nota.set('');
    } else {
      this.error.set(resultado.error);
    }
    this.cargando.set(false);
  }

  protected alEscribirNota(evento: Event): void {
    this.nota.set((evento.target as HTMLTextAreaElement).value);
  }

  protected async dar(veredicto: Veredicto): Promise<void> {
    const registro = this.cola()?.registro;
    if (!registro) {
      return;
    }
    this.guardando.set(true);
    this.error.set(null);
    const resultado = await this.servicio.guardar(registro.registroId, veredicto, this.nota());
    this.guardando.set(false);
    if (resultado.exito) {
      await this.cargar();
    } else {
      this.error.set(resultado.error);
    }
  }
}
