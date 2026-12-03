import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { ColaRevision, Veredicto } from '../models/revision-melquiades.model';

export type ResultadoCola = { exito: true; cola: ColaRevision } | { exito: false; error: string };
export type ResultadoVeredicto = { exito: true } | { exito: false; error: string };

function mensajeDe(error: unknown, porDefecto: string): string {
  return error instanceof HttpErrorResponse && typeof error.error?.error === 'string' ? error.error.error : porDefecto;
}

/**
 * Cliente de `/api/asistente/revision` (T-0080c). Exclusivo de `administrador` en el backend (CLAUDE.md A01); este
 * servicio nunca decide permisos. Nunca lanza.
 */
@Injectable({ providedIn: 'root' })
export class RevisionMelquiadesService {
  private readonly authService = inject(AuthService);
  private readonly http = inject(HttpClient);

  async siguiente(): Promise<ResultadoCola> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
    }
    try {
      const cola = await firstValueFrom(
        this.http.get<ColaRevision>('/api/asistente/revision', { headers: { Authorization: `Bearer ${idToken}` } }),
      );
      return { exito: true, cola };
    } catch (error) {
      return { exito: false, error: mensajeDe(error, 'No se pudo cargar la siguiente respuesta. Intenta de nuevo.') };
    }
  }

  async guardar(registroId: string, veredicto: Veredicto, nota: string): Promise<ResultadoVeredicto> {
    const idToken = await this.authService.obtenerIdToken();
    if (!idToken) {
      return { exito: false, error: 'Tu sesión expiró. Vuelve a iniciar sesión.' };
    }
    try {
      await firstValueFrom(
        this.http.put(
          `/api/asistente/revision/${encodeURIComponent(registroId)}`,
          { veredicto, nota },
          { headers: { Authorization: `Bearer ${idToken}` } },
        ),
      );
      return { exito: true };
    } catch (error) {
      return { exito: false, error: mensajeDe(error, 'No se pudo guardar el veredicto. Intenta de nuevo.') };
    }
  }
}
