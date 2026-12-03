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
        <nav
          class="mb-6 flex gap-2 rounded-2xl bg-white p-1 shadow-[0_4px_16px_rgba(35,12,0,0.08)]"
          aria-label="Secciones de Melquíades"
        >
          <a
            routerLink="/admin/melquiades"
            routerLinkActive="bg-primary text-neutral"
            #panel="routerLinkActive"
            [class.text-primary]="!panel.isActive"
            [routerLinkActiveOptions]="{ exact: true }"
            ariaCurrentWhenActive="page"
            class="flex h-10 flex-1 items-center justify-center rounded-xl text-sm font-semibold transition-opacity hover:opacity-90"
            >Panel</a
          >
          <a
            routerLink="/admin/melquiades/revision"
            routerLinkActive="bg-primary text-neutral"
            #revision="routerLinkActive"
            [class.text-primary]="!revision.isActive"
            ariaCurrentWhenActive="page"
            class="flex h-10 flex-1 items-center justify-center rounded-xl text-sm font-semibold transition-opacity hover:opacity-90"
            >Revisión</a
          >
          <a
            routerLink="/admin/melquiades/datos"
            routerLinkActive="bg-primary text-neutral"
            #datos="routerLinkActive"
            [class.text-primary]="!datos.isActive"
            ariaCurrentWhenActive="page"
            class="flex h-10 flex-1 items-center justify-center rounded-xl text-sm font-semibold transition-opacity hover:opacity-90"
            >Datos de los libros</a
          >
        </nav>
        <router-outlet />
      </div>
    </div>
  `,
})
export class MelquiadesInicioComponent {}
