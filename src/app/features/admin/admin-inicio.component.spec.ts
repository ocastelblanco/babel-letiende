import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminInicioComponent } from './admin-inicio.component';

describe('AdminInicioComponent', () => {
  let fixture: ComponentFixture<AdminInicioComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AdminInicioComponent], providers: [provideRouter([])] });
    fixture = TestBed.createComponent(AdminInicioComponent);
    fixture.detectChanges();
  });

  it('muestra el título de administración', () => {
    expect(fixture.nativeElement.textContent).toContain('Administración');
  });

  it('lista las 6 secciones', () => {
    const texto = fixture.nativeElement.textContent as string;
    expect(texto).toContain('Ubicación física');
    expect(texto).toContain('Usuarios');
    expect(texto).toContain('Editoriales');
    expect(texto).toContain('Sitios de scraping');
    expect(texto).toContain('Reportes');
    expect(texto).toContain('Validar libros');
  });

  it('enlaza la sección Ubicación física a /admin/ubicaciones', () => {
    const enlace = fixture.nativeElement.querySelector('a[href="/admin/ubicaciones"]') as HTMLAnchorElement | null;
    expect(enlace).not.toBeNull();
  });

  it('enlaza la sección Sitios de scraping a /admin/sitios', () => {
    const enlace = fixture.nativeElement.querySelector('a[href="/admin/sitios"]') as HTMLAnchorElement | null;
    expect(enlace).not.toBeNull();
  });

  it('enlaza la sección Usuarios a /admin/usuarios', () => {
    const enlace = fixture.nativeElement.querySelector('a[href="/admin/usuarios"]') as HTMLAnchorElement | null;
    expect(enlace).not.toBeNull();
  });

  it('enlaza la sección Editoriales a /admin/editoriales', () => {
    const enlace = fixture.nativeElement.querySelector('a[href="/admin/editoriales"]') as HTMLAnchorElement | null;
    expect(enlace).not.toBeNull();
  });

  it('enlaza la sección Reportes a /admin/reportes', () => {
    const enlace = fixture.nativeElement.querySelector('a[href="/admin/reportes"]') as HTMLAnchorElement | null;
    expect(enlace).not.toBeNull();
  });

  it('enlaza la sección Validar libros a /admin/validar-libros', () => {
    const enlace = fixture.nativeElement.querySelector('a[href="/admin/validar-libros"]') as HTMLAnchorElement | null;
    expect(enlace).not.toBeNull();
  });

  it('ya no hay una tarjeta aparte «Datos del asistente»: vive dentro de Melquíades', () => {
    expect(fixture.nativeElement.querySelector('a[href="/admin/carga-conocimiento"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Datos del asistente');
  });

  it('enlaza la sección Melquíades a /admin/melquiades', () => {
    const enlace = fixture.nativeElement.querySelector('a[href="/admin/melquiades"]') as HTMLAnchorElement | null;
    expect(enlace?.textContent).toContain('Melquíades');
  });
});
