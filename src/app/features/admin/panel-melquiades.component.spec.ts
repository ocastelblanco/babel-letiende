import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PanelMelquiadesService } from '../../core/api/panel-melquiades.service';
import type { PanelMelquiades } from '../../core/models/panel-melquiades.model';
import { PanelMelquiadesComponent } from './panel-melquiades.component';

const panel: PanelMelquiades = {
  dias: 7,
  desde: '2026-11-26',
  hasta: '2026-12-02',
  porDia: [
    { dia: '2026-12-01', respuestas: 10, visitantes: 3, costoMicroUsd: 52265, gastoControlMicroUsd: 52265, positivas: 4, negativas: 1 },
    { dia: '2026-12-02', respuestas: 0, visitantes: 0, costoMicroUsd: 0, gastoControlMicroUsd: null, positivas: 0, negativas: 0 },
  ],
  totales: {
    respuestas: 10,
    visitantesDia: 3,
    costoMicroUsd: 52265,
    costoPorRespuestaMicroUsd: 5227,
    latenciaP50Ms: 3000,
    latenciaP95Ms: 6500,
    tokensEntrada: 12000,
    tokensSalida: 2000,
    tokensEmbeddings: 100,
    positivas: 4,
    negativas: 1,
    sinValorar: 5,
    porcentajePositivas: 80,
    sinResultados: 1,
    bloqueadas: 0,
    sospechaInyeccion: 2,
    busquedaForzada: 3,
    fallosHerramientas: 0,
    tiempoAgotado: 0,
  },
  porVersion: [{ versionPrompt: 'v8', respuestas: 10, positivas: 4, negativas: 1, latenciaP50Ms: 3000, costoPorRespuestaMicroUsd: 5227 }],
  revision: { revisadas: 8, bien: 5, mal: 2, inventado: 1, inventadosPor100: 12.5, rechazoPor100: 37.5 },
  estado: { activoEnEntorno: true, acceso: 'publico', interruptorEncendido: true, interruptorCambiadoPor: null, interruptorCambiadoEn: null, topeDiarioMicroUsd: 3_000_000, mensajesPorVisitanteDia: 30 },
};

describe('PanelMelquiadesComponent', () => {
  let fixture: ComponentFixture<PanelMelquiadesComponent>;
  const cargar = vi.fn();
  const cambiarInterruptor = vi.fn();

  async function crear() {
    TestBed.configureTestingModule({
      imports: [PanelMelquiadesComponent],
      providers: [{ provide: PanelMelquiadesService, useValue: { cargar, cambiarInterruptor } }],
    });
    fixture = TestBed.createComponent(PanelMelquiadesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = (selector: string) => (fixture.nativeElement.querySelector(selector) as HTMLElement | null)?.textContent ?? '';

  beforeEach(() => {
    cargar.mockReset();
    cambiarInterruptor.mockReset();
  });

  it('al abrir pide los últimos 7 días y pinta estado, totales y alertas', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    await crear();
    expect(cargar).toHaveBeenCalledWith(7);
    expect(texto('[data-testid="estado"]')).toContain('público');
    expect(texto('[data-testid="estado"]')).toContain('US$3,00');
    expect(texto('[data-testid="totales"]')).toContain('80 %');
    expect(texto('[data-testid="totales"]')).toContain('3,0 s');
    expect(texto('[data-testid="banderas"]')).toContain('Sospecha de inyección: 2');
    expect(texto('[data-testid="por-version"]')).toContain('v8');
  });

  it('el día sin contador de gasto muestra un guion y el gasto conocido su % del tope', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    await crear();
    const filas = fixture.nativeElement.querySelectorAll('[data-testid="por-dia"] tbody tr') as NodeListOf<HTMLElement>;
    expect(filas[0].textContent).toContain('2 %');
    expect(filas[1].textContent).toContain('—');
  });

  it('cambiar a 30 días vuelve a pedir el panel', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    await crear();
    const botones = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    botones[1].click();
    await fixture.whenStable();
    expect(cargar).toHaveBeenLastCalledWith(30);
  });

  it('muestra el error cuando el panel no carga', async () => {
    cargar.mockResolvedValue({ exito: false, error: 'No autorizado.' });
    await crear();
    expect(texto('[role="alert"]')).toContain('No autorizado.');
  });

  it('el tope se muestra como dólares enteros, no como miles', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    await crear();
    expect(texto('[data-testid="estado"]')).toContain('Tope diario de gasto: US$3,00');
    expect(texto('[data-testid="estado"]')).not.toContain('3,000');
  });

  it('apagar pide confirmación y no llama al backend hasta confirmar; al confirmar recarga el panel', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    cambiarInterruptor.mockResolvedValue({ exito: true });
    await crear();
    (fixture.nativeElement.querySelector('[data-testid="interruptor"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(texto('[data-testid="interruptor"]')).toContain('Dejará de responder a todos los visitantes');
    expect(cambiarInterruptor).not.toHaveBeenCalled();
    (fixture.nativeElement.querySelector('[data-testid="confirmar-interruptor"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(cambiarInterruptor).toHaveBeenCalledWith(false);
    expect(cargar).toHaveBeenCalledTimes(2);
  });

  it('cancelar la confirmación no cambia nada', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    await crear();
    (fixture.nativeElement.querySelector('[data-testid="interruptor"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const botones = fixture.nativeElement.querySelectorAll('[data-testid="interruptor"] button') as NodeListOf<HTMLButtonElement>;
    botones[1].click();
    fixture.detectChanges();
    expect(cambiarInterruptor).not.toHaveBeenCalled();
    expect(texto('[data-testid="interruptor"]')).toContain('Apagar Melquíades');
  });

  it('con el interruptor apagado ofrece encenderlo y muestra quién lo cambió', async () => {
    const apagado = { ...panel, estado: { ...panel.estado, interruptorEncendido: false, interruptorCambiadoPor: 'admin@letiende.co', interruptorCambiadoEn: '2026-12-02T20:00:00.000Z' } };
    cargar.mockResolvedValue({ exito: true, panel: apagado });
    await crear();
    expect(texto('[data-testid="interruptor"]')).toContain('Encender Melquíades');
    expect(texto('[data-testid="ultimo-cambio"]')).toContain('admin@letiende.co');
  });

  it('si el cambio falla muestra el error', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    cambiarInterruptor.mockResolvedValue({ exito: false, error: 'No autorizado.' });
    await crear();
    (fixture.nativeElement.querySelector('[data-testid="interruptor"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[data-testid="confirmar-interruptor"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto('[role="alert"]')).toContain('No autorizado.');
  });

  it('muestra las cifras de la revisión manual, y avisa si aún no hay', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    await crear();
    expect(texto('[data-testid="revision"]')).toContain('8 respuestas revisadas');
    expect(texto('[data-testid="revision"]')).toContain('12,5 %');
    expect(texto('[data-testid="revision"]')).toContain('37,5 %');
    cargar.mockResolvedValue({ exito: true, panel: { ...panel, revision: { revisadas: 0, bien: 0, mal: 0, inventado: 0, inventadosPor100: null, rechazoPor100: null } } });
    (fixture.nativeElement.querySelectorAll('button')[1] as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto('[data-testid="revision"]')).toContain('todavía no hay respuestas revisadas');
  });
});
