import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { RevisionMelquiadesService } from '../../core/api/revision-melquiades.service';
import { RevisionMelquiadesComponent } from './revision-melquiades.component';

const registro = {
  registroId: 'r1',
  dia: '2026-12-02',
  consulta: 'una novela de misterio',
  turnos: 1,
  valoracion: 'negativa' as const,
  banderas: { sinResultados: false, sospechaInyeccion: false, tiempoAgotado: false, descartados: 1, fallosHerramientas: 0, datosNoVerificados: 0 },
  libros: [
    { bookId: 'b1', titulo: 'Libro Uno', autor: 'Autora Uno' },
    { bookId: 'b2', titulo: null, autor: null },
  ],
};

describe('RevisionMelquiadesComponent', () => {
  let fixture: ComponentFixture<RevisionMelquiadesComponent>;
  const siguiente = vi.fn();
  const guardar = vi.fn();

  async function crear() {
    TestBed.configureTestingModule({
      imports: [RevisionMelquiadesComponent],
      providers: [{ provide: RevisionMelquiadesService, useValue: { siguiente, guardar } }],
    });
    fixture = TestBed.createComponent(RevisionMelquiadesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = (s: string) => el().querySelector(s)?.textContent ?? '';

  beforeEach(() => {
    siguiente.mockReset();
    guardar.mockReset();
  });

  it('muestra la pregunta, los libros (con aviso si ya no están), las señales y el avance', async () => {
    siguiente.mockResolvedValue({ exito: true, cola: { pendientes: 4, revisadas: 2, registro } });
    await crear();
    expect(texto('[data-testid="consulta"]')).toBe('una novela de misterio');
    expect(texto('[data-testid="libros"]')).toContain('Libro Uno');
    expect(texto('[data-testid="libros"]')).toContain('ya no está en el catálogo');
    expect(texto('[data-testid="senales"]')).toContain('pulgar abajo');
    expect(texto('[data-testid="senales"]')).toContain('descartó 1');
    expect(texto('[data-testid="avance"]')).toContain('Revisadas: 2');
  });

  it('da el veredicto con la nota y carga la siguiente respuesta', async () => {
    siguiente.mockResolvedValue({ exito: true, cola: { pendientes: 4, revisadas: 2, registro } });
    guardar.mockResolvedValue({ exito: true });
    await crear();
    const caja = el().querySelector('textarea') as HTMLTextAreaElement;
    caja.value = 'el segundo libro no existe';
    caja.dispatchEvent(new Event('input'));
    (el().querySelector('[data-testid="veredicto-inventado"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(guardar).toHaveBeenCalledWith('r1', 'inventado', 'el segundo libro no existe');
    expect(siguiente).toHaveBeenCalledTimes(2);
  });

  it('si no se pudo guardar muestra el error y no pasa a la siguiente', async () => {
    siguiente.mockResolvedValue({ exito: true, cola: { pendientes: 1, revisadas: 0, registro } });
    guardar.mockResolvedValue({ exito: false, error: 'No autorizado.' });
    await crear();
    (el().querySelector('[data-testid="veredicto-bien"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto('[role="alert"]')).toContain('No autorizado.');
    expect(siguiente).toHaveBeenCalledTimes(1);
  });

  it('sin pendientes lo dice y no ofrece veredictos', async () => {
    siguiente.mockResolvedValue({ exito: true, cola: { pendientes: 0, revisadas: 9, registro: null } });
    await crear();
    expect(texto('[data-testid="sin-pendientes"]')).toContain('No hay respuestas por revisar');
    expect(el().querySelector('[data-testid="veredicto-bien"]')).toBeNull();
  });
});
