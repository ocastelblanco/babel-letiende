import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MelquiadesInicioComponent } from './melquiades-inicio.component';

@Component({ template: '<p data-testid="hijo-panel">panel</p>' })
class PanelFalso {}
@Component({ template: '<p data-testid="hijo-datos">datos</p>' })
class DatosFalso {}

describe('MelquiadesInicioComponent', () => {
  async function abrir(ruta: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'admin/melquiades',
            component: MelquiadesInicioComponent,
            children: [
              { path: '', component: PanelFalso },
              { path: 'datos', component: DatosFalso },
            ],
          },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(ruta);
    return harness.fixture as ComponentFixture<unknown>;
  }

  it('muestra un solo título Melquíades y las dos pestañas', async () => {
    const fixture = await abrir('/admin/melquiades');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Melquíades');
    expect(el.querySelector('a[href="/admin/melquiades"]')?.textContent).toContain('Panel');
    expect(el.querySelector('a[href="/admin/melquiades/revision"]')?.textContent).toContain('Revisión');
    expect(el.querySelector('a[href="/admin/melquiades/datos"]')?.textContent).toContain('Datos de los libros');
    expect(el.querySelector('[data-testid="hijo-panel"]')).not.toBeNull();
  });

  it('en /datos muestra la carga de datos y marca esa pestaña como actual', async () => {
    const fixture = await abrir('/admin/melquiades/datos');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="hijo-datos"]')).not.toBeNull();
    expect(el.querySelector('a[href="/admin/melquiades/datos"]')?.getAttribute('aria-current')).toBe('page');
    expect(el.querySelector('a[href="/admin/melquiades"]')?.getAttribute('aria-current')).toBeNull();
  });
});
