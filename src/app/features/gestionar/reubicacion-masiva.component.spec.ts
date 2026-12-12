import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LibrosService } from '../../core/api/libros.service';
import { UbicacionFisicaService } from '../../core/api/ubicacion-fisica.service';
import type { Espacio } from '../../core/models/espacio.model';
import type { Libro } from '../../core/models/libro.model';
import type { Mueble } from '../../core/models/mueble.model';
import type { Ubicacion } from '../../core/models/ubicacion.model';
import { ReubicacionMasivaComponent } from './reubicacion-masiva.component';

// Mismos mocks que el resto de specs: `libros.service.ts` arrastra el SDK de Firebase y el escáner usa la cámara.
vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({})),
  onAuthStateChanged: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  GoogleAuthProvider: vi.fn(),
}));
vi.mock('@zxing/browser', () => ({
  BrowserMultiFormatReader: vi.fn(function BrowserMultiFormatReaderFalso() {
    return { decodeFromConstraints: vi.fn().mockResolvedValue({ stop: vi.fn() }) };
  }),
}));

const espacio: Espacio = { espacioId: 'e1', nombre: 'Segundo piso' };
const mueble: Mueble = { muebleId: 'm1', espacioId: 'e1', nombre: 'Biblioteca 1' };
const ubicacionDestino: Ubicacion = { ubicacionId: 'u1', muebleId: 'm1', nombre: 'Estante 1' };
const ubicacionOrigen: Ubicacion = { ubicacionId: 'u2', muebleId: 'm1', nombre: 'Estante 2' };

function libro(bookId: string, isbn: string | null, ubicacionId: string, extra: Partial<Libro> = {}): Libro {
  return {
    isbn,
    bookId,
    titulo: `Título ${bookId}`,
    autor: 'Autor',
    editorial: null,
    portadaUrl: null,
    pvp: 40000,
    porcentajeDescuentoEditorial: 0,
    costo: 40000,
    utilidadCatalogo: 0,
    cantidadTotal: 1,
    cantidadDisponible: 1,
    ubicacionId,
    creadoPor: 'v@letiende.co',
    creadoEn: '2026-01-01T00:00:00.000Z',
    actualizadoEn: '2026-01-01T00:00:00.000Z',
    ...extra,
  };
}

const inventarioBase: Libro[] = [
  libro('a', '9780000000001', 'u2'),
  libro('b', '9780000000002', 'u2'),
  libro('c', '9780000000003', 'u1'), // ya está en el destino
  libro('d1', '9780000000004', 'u2'), // mismo ISBN en dos registros
  libro('d2', '9780000000004', 'u3'),
];

/** Miembros `protected` que las pruebas leen o accionan. */
interface Interno {
  lista: () => Libro[];
  candidatos: () => Libro[] | null;
  toast: () => string | null;
  resumen: () => { reubicados: number; fallidos: { titulo: string }[] } | null;
  destinoBloqueado: () => boolean;
  alCambiarDestinoEspacio: (valor: string) => void;
  alCambiarDestinoMueble: (valor: string) => void;
  destinoUbicacionId: { set: (valor: string) => void };
  alDetectarCodigo: (codigo: string) => void;
  elegirCandidato: (libro: Libro) => void;
  quitarLibro: (bookId: string) => void;
  reubicar: () => Promise<void>;
}

function configurarPrueba() {
  const trasladarLibrosMock = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LibrosService,
        useValue: {
          inventario: signal(inventarioBase),
          cargandoInventario: signal(false),
          cargarInventario: vi.fn().mockResolvedValue(undefined),
          trasladarLibros: trasladarLibrosMock,
        },
      },
      {
        provide: UbicacionFisicaService,
        useValue: {
          espacios: signal([espacio]),
          muebles: signal([mueble]),
          ubicaciones: signal([ubicacionDestino, ubicacionOrigen]),
          cargarEspacios: vi.fn().mockResolvedValue(undefined),
          cargarMuebles: vi.fn().mockResolvedValue(undefined),
          cargarUbicaciones: vi.fn().mockResolvedValue(undefined),
        },
      },
    ],
  });
  const fixture: ComponentFixture<ReubicacionMasivaComponent> = TestBed.createComponent(ReubicacionMasivaComponent);
  fixture.detectChanges();
  const componente = fixture.componentInstance as unknown as Interno;
  return { fixture, componente, trasladarLibrosMock };
}

function conDestino(componente: Interno, fixture: ComponentFixture<ReubicacionMasivaComponent>) {
  componente.alCambiarDestinoEspacio('e1');
  componente.alCambiarDestinoMueble('m1');
  componente.destinoUbicacionId.set('u1');
  fixture.detectChanges();
}

function botonPorTexto(fixture: ComponentFixture<ReubicacionMasivaComponent>, texto: string): HTMLButtonElement | undefined {
  return Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
    (boton) => boton.textContent?.trim() === texto,
  );
}

describe('ReubicacionMasivaComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sin destino no muestra las subpestañas de captura', () => {
    const { fixture } = configurarPrueba();
    expect(botonPorTexto(fixture, 'Cámara')).toBeUndefined();
    expect(fixture.nativeElement.textContent).toContain('Elige primero la ubicación destino');
  });

  it('con destino abre la subpestaña Cámara por defecto con el escáner continuo', () => {
    const { fixture, componente } = configurarPrueba();
    conDestino(componente, fixture);

    expect(fixture.nativeElement.querySelector('app-escaner-codigo-barras')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#isbn')).toBeNull();
  });

  it('un ISBN encontrado por la cámara se agrega arriba de la lista y avisa con el toast de éxito', () => {
    const { fixture, componente } = configurarPrueba();
    conDestino(componente, fixture);

    componente.alDetectarCodigo('9780000000001');
    componente.alDetectarCodigo('9780000000002');
    fixture.detectChanges();

    expect(componente.lista().map((l) => l.bookId)).toEqual(['b', 'a']);
    expect(componente.toast()).toBe('✅ Libro capturado correctamente');
    expect(fixture.nativeElement.textContent).toContain('Título a');
    expect(fixture.nativeElement.textContent).toContain('ISBN 9780000000001');
    expect(botonPorTexto(fixture, 'Reubicar libros')).toBeTruthy();
  });

  it('un ISBN que no está en el catálogo muestra el toast "🚫 Libro no encontrado" y no agrega nada', () => {
    const { fixture, componente } = configurarPrueba();
    conDestino(componente, fixture);

    componente.alDetectarCodigo('9789999999999');

    expect(componente.toast()).toBe('🚫 Libro no encontrado');
    expect(componente.lista()).toEqual([]);
  });

  it('el toast se borra solo', () => {
    vi.useFakeTimers();
    const { fixture, componente } = configurarPrueba();
    conDestino(componente, fixture);

    componente.alDetectarCodigo('9789999999999');
    expect(componente.toast()).not.toBeNull();
    vi.advanceTimersByTime(3000);

    expect(componente.toast()).toBeNull();
  });

  it('un libro repetido o que ya está en el destino avisa y no se agrega', () => {
    const { fixture, componente } = configurarPrueba();
    conDestino(componente, fixture);

    componente.alDetectarCodigo('9780000000001');
    componente.alDetectarCodigo('9780000000001');
    expect(componente.toast()).toBe('Este libro ya está en la lista');
    componente.alDetectarCodigo('9780000000003');
    expect(componente.toast()).toBe('Este libro ya está en la ubicación destino');

    expect(componente.lista().map((l) => l.bookId)).toEqual(['a']);
  });

  it('un ISBN con varios registros abre el pop-up para elegir cuál mover', () => {
    const { fixture, componente } = configurarPrueba();
    conDestino(componente, fixture);

    componente.alDetectarCodigo('978-0000000004');
    fixture.detectChanges();

    expect(componente.candidatos()?.map((l) => l.bookId)).toEqual(['d1', 'd2']);
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeTruthy();

    componente.elegirCandidato(inventarioBase[4]);
    fixture.detectChanges();

    expect(componente.lista().map((l) => l.bookId)).toEqual(['d2']);
    expect(componente.candidatos()).toBeNull();
  });

  describe('subpestaña Pistola de captura', () => {
    function abrirPistola(fixture: ComponentFixture<ReubicacionMasivaComponent>): HTMLInputElement {
      botonPorTexto(fixture, 'Pistola de captura')?.click();
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('#isbn') as HTMLInputElement;
    }

    it('el campo ISBN gana el foco al abrir la subpestaña', () => {
      const { fixture, componente } = configurarPrueba();
      conDestino(componente, fixture);
      document.body.appendChild(fixture.nativeElement);

      const campo = abrirPistola(fixture);
      fixture.detectChanges();

      expect(document.activeElement).toBe(campo);
      fixture.nativeElement.remove();
    });

    it('al completar 13 dígitos busca el libro, vacía el campo y conserva el foco', () => {
      const { fixture, componente } = configurarPrueba();
      conDestino(componente, fixture);
      document.body.appendChild(fixture.nativeElement);
      const campo = abrirPistola(fixture);

      campo.value = '9780000000001';
      campo.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(componente.lista().map((l) => l.bookId)).toEqual(['a']);
      expect(campo.value).toBe('');
      expect(document.activeElement).toBe(campo);
      // Con la pistola no hay toast de éxito (la lista ya muestra el resultado).
      expect(componente.toast()).toBeNull();
      fixture.nativeElement.remove();
    });

    it('con menos de 13 dígitos espera; el Enter lo procesa', () => {
      const { fixture, componente } = configurarPrueba();
      conDestino(componente, fixture);
      const campo = abrirPistola(fixture);

      campo.value = '97800000';
      campo.dispatchEvent(new Event('input'));
      expect(componente.toast()).toBeNull();
      expect(campo.value).toBe('97800000');

      campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(componente.toast()).toBe('🚫 Libro no encontrado');
      expect(campo.value).toBe('');
    });
  });

  it('con libros en la lista bloquea los desplegables del destino', () => {
    const { fixture, componente } = configurarPrueba();
    conDestino(componente, fixture);
    componente.alDetectarCodigo('9780000000001');
    fixture.detectChanges();

    expect(componente.destinoBloqueado()).toBe(true);
    expect((fixture.nativeElement.querySelector('#destinoEspacioId') as HTMLSelectElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('#destinoUbicacionId') as HTMLSelectElement).disabled).toBe(true);

    componente.quitarLibro('a');
    fixture.detectChanges();
    expect(componente.destinoBloqueado()).toBe(false);
  });

  it('"Reubicar libros" envía los bookId al destino y limpia la lista', async () => {
    const { fixture, componente, trasladarLibrosMock } = configurarPrueba();
    trasladarLibrosMock.mockResolvedValue({
      exito: true,
      resultado: { trasladados: ['a', 'b'], fusionados: [], sinCambios: [], fallidos: [] },
    });
    conDestino(componente, fixture);
    componente.alDetectarCodigo('9780000000001');
    componente.alDetectarCodigo('9780000000002');
    fixture.detectChanges();

    await componente.reubicar();
    fixture.detectChanges();

    expect(trasladarLibrosMock).toHaveBeenCalledWith(['b', 'a'], 'u1');
    expect(componente.lista()).toEqual([]);
    expect(componente.resumen()?.reubicados).toBe(2);
    expect(botonPorTexto(fixture, 'Reubicar libros')).toBeUndefined();
    expect(componente.destinoBloqueado()).toBe(false);
  });

  it('los libros fallidos se quedan en la lista para reintentar', async () => {
    const { fixture, componente, trasladarLibrosMock } = configurarPrueba();
    trasladarLibrosMock.mockResolvedValue({
      exito: true,
      resultado: {
        trasladados: ['a'],
        fusionados: [],
        sinCambios: [],
        fallidos: [{ bookId: 'b', motivo: 'Cambió durante el traslado' }],
      },
    });
    conDestino(componente, fixture);
    componente.alDetectarCodigo('9780000000001');
    componente.alDetectarCodigo('9780000000002');

    await componente.reubicar();

    expect(componente.lista().map((l) => l.bookId)).toEqual(['b']);
    expect(componente.resumen()?.fallidos[0].titulo).toBe('Título b');
  });

  it('si el servicio falla avisa con un toast y conserva la lista', async () => {
    const { fixture, componente, trasladarLibrosMock } = configurarPrueba();
    trasladarLibrosMock.mockResolvedValue({ exito: false, error: 'No se pudo trasladar los libros. Intenta de nuevo.' });
    conDestino(componente, fixture);
    componente.alDetectarCodigo('9780000000001');

    await componente.reubicar();

    expect(componente.lista().length).toBe(1);
    expect(componente.toast()).toContain('No se pudo trasladar los libros');
  });
});
