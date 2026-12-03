import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { PanelMelquiades } from '../models/panel-melquiades.model';

export type ResultadoPanel = { exito: true; panel: PanelMelquiades } | { exito: false; error: string };

export type ResultadoInterruptor = { exito: true } | { exito: false; error: string };

/**
 * Cliente de `GET /api/asistente/panel` (T-0080a). Exclusivo de `administrador` en el backend (CLAUDE.md A01);
 * este servicio nunca decide permisos. Nunca lanza.
 */
@Injectable({ providedIn: 'root' })
export class PanelMelquiadesService {
  private readonly authService = inject(AuthService);
  private readonly http = inject(HttpClient);

  async cargar(dias: 7 | 30): Promise<ResultadoPanel> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
    }
    try {
      const panel = await firstValueFrom(
        this.http.get<PanelMelquiades>('/api/asistente/panel', {
          params: { dias },
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      );
      return { exito: true, panel };
    } catch (error) {
      const mensaje =
        error instanceof HttpErrorResponse && typeof error.error?.error === 'string'
          ? error.error.error
          : 'No se pudo cargar el panel. Intenta de nuevo.';
      return { exito: false, error: mensaje };
    }
  }

  /** `PUT /api/asistente/interruptor`: enciende o apaga a Melquíades. El backend exige `administrador`. */
  async cambiarInterruptor(activo: boolean): Promise<ResultadoInterruptor> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
    }
    try {
      await firstValueFrom(
        this.http.put('/api/asistente/interruptor', { activo }, { headers: { Authorization: `Bearer ${idToken}` } }),
      );
      return { exito: true };
    } catch (error) {
      const mensaje =
        error instanceof HttpErrorResponse && typeof error.error?.error === 'string'
          ? error.error.error
          : 'No se pudo cambiar el interruptor. Intenta de nuevo.';
      return { exito: false, error: mensaje };
    }
  }
}
