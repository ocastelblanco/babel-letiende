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
  estado: { activoEnEntorno: true, acceso: 'publico', interruptorEncendido: true, topeDiarioMicroUsd: 3_000_000, mensajesPorVisitanteDia: 30 },
};

describe('PanelMelquiadesComponent', () => {
  let fixture: ComponentFixture<PanelMelquiadesComponent>;
  const cargar = vi.fn();

  async function crear() {
    TestBed.configureTestingModule({
      imports: [PanelMelquiadesComponent],
      providers: [{ provide: PanelMelquiadesService, useValue: { cargar } }],
    });
    fixture = TestBed.createComponent(PanelMelquiadesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = (selector: string) => (fixture.nativeElement.querySelector(selector) as HTMLElement | null)?.textContent ?? '';

  beforeEach(() => cargar.mockReset());

  it('al abrir pide los últimos 7 días y pinta estado, totales y alertas', async () => {
    cargar.mockResolvedValue({ exito: true, panel });
    await crear();
    expect(cargar).toHaveBeenCalledWith(7);
    expect(texto('[data-testid="estado"]')).toContain('público');
    expect(texto('[data-testid="estado"]')).toContain('US$3,000');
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
});
