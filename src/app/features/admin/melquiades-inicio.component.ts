import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Ruta protegida `/admin/melquiades` (`RoleGuard('administrador')`): una sola sección «Melquíades» con dos pestañas
 * hijas: el panel de operación (T-0080a) y la carga de datos de los libros (T-0013, antes «Datos del asistente»).
 */
@Component({
  selector: 'app-melquiades-inicio',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="min-h-screen bg-surface px-4 py-8">
      <div class="mx-auto max-w-3xl">
        <h1 class="mb-4 text-2xl font-bold text-primary">Melquíades</h1>
        <nav class="mb-6 flex gap-2" aria-label="Secciones de Melquíades">
          <a
            routerLink="/admin/melquiades"
            routerLinkActive="bg-primary text-white"
            [routerLinkActiveOptions]="{ exact: true }"
            ariaCurrentWhenActive="page"
            class="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-primary"
            >Panel</a
          >
          <a
            routerLink="/admin/melquiades/datos"
            routerLinkActive="bg-primary text-white"
            ariaCurrentWhenActive="page"
            class="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-primary"
            >Datos de los libros</a
          >
        </nav>
        <router-outlet />
      </div>
    </div>
  `,
})
export class MelquiadesInicioComponent {}
