import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../auth/auth.service';
import { RevisionMelquiadesService } from './revision-melquiades.service';

vi.mock('firebase/app', () => ({ initializeApp: vi.fn(() => ({})) }));
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => ({})),
  onAuthStateChanged: vi.fn(),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  GoogleAuthProvider: vi.fn(),
}));

describe('RevisionMelquiadesService', () => {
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
    return TestBed.inject(RevisionMelquiadesService);
  }

  afterEach(() => httpMock.verify());

  it('sin ID Token no llama a la API', async () => {
    const servicio = configurar(null);
    expect(await servicio.siguiente()).toMatchObject({ exito: false });
    expect(await servicio.guardar('r1', 'bien', '')).toMatchObject({ exito: false });
  });

  it('siguiente pide la cola con el token', async () => {
    const servicio = configurar('tok');
    const promesa = servicio.siguiente();
    await Promise.resolve();
    const peticion = httpMock.expectOne('/api/asistente/revision');
    expect(peticion.request.headers.get('Authorization')).toBe('Bearer tok');
    peticion.flush({ pendientes: 0, revisadas: 0, registro: null });
    expect(await promesa).toEqual({ exito: true, cola: { pendientes: 0, revisadas: 0, registro: null } });
  });

  it('guardar envía PUT con veredicto y nota', async () => {
    const servicio = configurar('tok');
    const promesa = servicio.guardar('r 1', 'mal', 'nota');
    await Promise.resolve();
    const peticion = httpMock.expectOne('/api/asistente/revision/r%201');
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body).toEqual({ veredicto: 'mal', nota: 'nota' });
    peticion.flush({});
    expect(await promesa).toEqual({ exito: true });
  });

  it('devuelve el mensaje del backend ante un 403', async () => {
    const servicio = configurar('tok');
    const promesa = servicio.siguiente();
    await Promise.resolve();
    httpMock.expectOne('/api/asistente/revision').flush({ error: 'No autorizado.' }, { status: 403, statusText: 'Forbidden' });
    expect(await promesa).toEqual({ exito: false, error: 'No autorizado.' });
  });
});
