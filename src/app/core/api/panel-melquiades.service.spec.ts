import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { PanelMelquiadesService } from './panel-melquiades.service';

vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({})),
  onAuthStateChanged: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  GoogleAuthProvider: vi.fn(),
}));

describe('PanelMelquiadesService', () => {
  let httpMock: HttpTestingController;

  function configurar(idToken: string | null) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { obtenerIdToken: vi.fn().mockResolvedValue(idToken) } },
      ],
    });
    httpMock = TestBed.inject(HttpTestingController);
    return TestBed.inject(PanelMelquiadesService);
  }

  afterEach(() => httpMock.verify());

  it('sin ID Token no llama a la API', async () => {
    const servicio = configurar(null);
    expect(await servicio.cargar(7)).toMatchObject({ exito: false });
  });

  it('pide el rango con el token y devuelve el panel', async () => {
    const servicio = configurar('tok');
    const promesa = servicio.cargar(30);
    await Promise.resolve();
    const peticion = httpMock.expectOne((r) => r.url === '/api/asistente/panel');
    expect(peticion.request.params.get('dias')).toBe('30');
    expect(peticion.request.headers.get('Authorization')).toBe('Bearer tok');
    peticion.flush({ dias: 30 });
    expect(await promesa).toEqual({ exito: true, panel: { dias: 30 } });
  });

  it('devuelve el mensaje del backend ante un 403', async () => {
    const servicio = configurar('tok');
    const promesa = servicio.cargar(7);
    await Promise.resolve();
    httpMock.expectOne((r) => r.url === '/api/asistente/panel').flush({ error: 'No autorizado.' }, { status: 403, statusText: 'Forbidden' });
    expect(await promesa).toEqual({ exito: false, error: 'No autorizado.' });
  });

  it('cambiarInterruptor envía PUT con el token y el valor', async () => {
    const servicio = configurar('tok');
    const promesa = servicio.cambiarInterruptor(false);
    await Promise.resolve();
    const peticion = httpMock.expectOne('/api/asistente/interruptor');
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body).toEqual({ activo: false });
    expect(peticion.request.headers.get('Authorization')).toBe('Bearer tok');
    peticion.flush({ activo: false });
    expect(await promesa).toEqual({ exito: true });
  });

  it('cambiarInterruptor devuelve el mensaje del backend si falla', async () => {
    const servicio = configurar('tok');
    const promesa = servicio.cambiarInterruptor(true);
    await Promise.resolve();
    httpMock.expectOne('/api/asistente/interruptor').flush({ error: 'No autorizado.' }, { status: 403, statusText: 'Forbidden' });
    expect(await promesa).toEqual({ exito: false, error: 'No autorizado.' });
  });
});
