import { Component, OnInit, inject, signal } from '@angular/core';
import { PanelMelquiadesService } from '../../core/api/panel-melquiades.service';
import { PanelMelquiades } from '../../core/models/panel-melquiades.model';

/**
 * Ruta protegida `/admin/melquiades` (`RoleGuard('administrador')`, T-0080a): cifras de operación de Melquíades,
 * de solo lectura. Todo el cálculo ocurre en el backend; aquí solo se formatea. No muestra el texto de las consultas.
 */
@Component({
  selector: 'app-panel-melquiades',
  imports: [],
  templateUrl: './panel-melquiades.component.html',
})
export class PanelMelquiadesComponent implements OnInit {
  private readonly servicio = inject(PanelMelquiadesService);

  protected readonly rangos: readonly (7 | 30)[] = [7, 30];
  protected readonly dias = signal<7 | 30>(7);
  protected readonly panel = signal<PanelMelquiades | null>(null);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Cambio de interruptor pendiente de confirmar (`true` = encender, `false` = apagar); `null` = nada pendiente. */
  protected readonly confirmando = signal<boolean | null>(null);
  protected readonly cambiando = signal(false);

  ngOnInit(): void {
    void this.cargar();
  }

  protected async elegir(dias: 7 | 30): Promise<void> {
    this.dias.set(dias);
    await this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    const resultado = await this.servicio.cargar(this.dias());
    if (resultado.exito) {
      this.panel.set(resultado.panel);
    } else {
      this.error.set(resultado.error);
    }
    this.cargando.set(false);
  }

  protected pedirConfirmacion(activo: boolean): void {
    this.confirmando.set(activo);
  }

  protected cancelarConfirmacion(): void {
    this.confirmando.set(null);
  }

  protected async confirmarCambio(): Promise<void> {
    const activo = this.confirmando();
    if (activo === null) {
      return;
    }
    this.cambiando.set(true);
    this.error.set(null);
    const resultado = await this.servicio.cambiarInterruptor(activo);
    this.confirmando.set(null);
    if (resultado.exito) {
      await this.cargar();
    } else {
      this.error.set(resultado.error);
    }
    this.cambiando.set(false);
  }

  protected fechaBogota(iso: string): string {
    return new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' });
  }

  protected usd(microUsd: number | null): string {
    return microUsd === null ? '—' : `US$${(microUsd / 1_000_000).toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
  }

  protected segundos(ms: number | null): string {
    return ms === null ? '—' : `${(ms / 1000).toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
  }

  protected numero(valor: number): string {
    return valor.toLocaleString('es-CO');
  }

  protected porcentaje(valor: number | null): string {
    return valor === null ? '—' : `${valor.toLocaleString('es-CO', { maximumFractionDigits: 1 })} %`;
  }

  protected porcentajeDelTope(gasto: number | null, tope: number): string {
    return gasto === null || tope === 0 ? '—' : `${Math.round((gasto / tope) * 100)} %`;
  }
}
