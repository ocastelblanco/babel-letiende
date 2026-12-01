import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LibrosService } from '../../core/api/libros.service';
import type { AutoriaLibro } from '../../core/models/autoria.model';
import { AutoriaLibroComponent } from './autoria-libro.component';

const persona = {
  qid: 'Q1',
  nombre: 'Chico Buarque',
  genero: 'hombre' as const,
  nacionalidades: [{ qid: 'Q155', nombre: 'Brasil', iso3: 'BRA' }],
  paisNacimiento: null,
  nacimiento: 1944,
  muerte: null,
  lenguas: [{ qid: 'Q5146', nombre: 'portugués' }],
};
const deWikidata: AutoriaLibro = {
  autor: 'Chico Buarque',
  nombres: ['Chico Buarque'],
  autoria: 'hombre',
  fila: { autorClave: 'chico buarque', autor: 'Chico Buarque', personas: [persona], fuente: 'wikidata', revisadoPor: 'oliver@letiende.co', revisadoEn: '2026-11-30T10:00:00.000Z', consultadoEn: null },
};
const sinDatos: AutoriaLibro = { autor: 'Juana Pérez', nombres: ['Juana Pérez'], autoria: null, fila: null };

async function montar(autoria: AutoriaLibro | null, extra: Partial<Record<'guardarAutoria' | 'quitarAutoria', unknown>> = {}) {
  const servicio = {
    obtenerAutoria: vi.fn().mockResolvedValue(autoria),
    guardarAutoria: vi.fn(),
    quitarAutoria: vi.fn(),
    ...extra,
  };
  TestBed.configureTestingModule({ providers: [{ provide: LibrosService, useValue: servicio }] });
  const fixture: ComponentFixture<AutoriaLibroComponent> = TestBed.createComponent(AutoriaLibroComponent);
  fixture.componentRef.setInput('bookId', 'libro-1');
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, servicio, texto: () => fixture.nativeElement.textContent as string };
}

const boton = (f: ComponentFixture<AutoriaLibroComponent>, texto: string) =>
  (Array.from(f.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]).find((b) => b.textContent?.includes(texto));

describe('AutoriaLibroComponent', () => {
  it('muestra los datos de Wikidata con su enlace', async () => {
    const { fixture, texto } = await montar(deWikidata);
    expect(texto()).toContain('Wikidata, revisado por oliver@letiende.co');
    expect(texto()).toContain('Brasil');
    expect(texto()).toContain('escribe en portugués');
    const enlace = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(enlace.href).toBe('https://www.wikidata.org/wiki/Q1');
    expect((fixture.nativeElement.querySelector('select') as HTMLSelectElement).value).toBe('hombre');
  });

  it('sin fila dice que no hay datos y no ofrece quitar', async () => {
    const { fixture, texto } = await montar(sinDatos);
    expect(texto()).toContain('Sin datos verificados');
    expect(boton(fixture, 'Quitar datos')).toBeUndefined();
    expect(boton(fixture, 'Guardar autoría')?.disabled).toBe(true);
  });

  it('si no se pudo cargar lo dice', async () => {
    const { texto } = await montar(null);
    expect(texto()).toContain('No se pudieron cargar');
  });

  it('elegir un género habilita guardar y lo envía', async () => {
    const guardarAutoria = vi.fn().mockResolvedValue({ exito: true, autoria: { ...sinDatos, autoria: 'mujer', fila: { ...deWikidata.fila!, fuente: 'manual', personas: [{ ...persona, qid: null, genero: 'mujer' }] } } });
    const { fixture, servicio, texto } = await montar(sinDatos, { guardarAutoria });
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    select.value = 'mujer';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const guardar = boton(fixture, 'Guardar autoría')!;
    expect(guardar.disabled).toBe(false);
    guardar.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(servicio.guardarAutoria).toHaveBeenCalledWith('libro-1', ['mujer']);
    expect(texto()).toContain('Autoría guardada');
    expect(texto()).toContain('Carga manual');
  });

  it('muestra el error del servidor al guardar', async () => {
    const guardarAutoria = vi.fn().mockResolvedValue({ exito: false, error: 'No hay nada que guardar.' });
    const { fixture, texto } = await montar(sinDatos, { guardarAutoria });
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    select.value = 'hombre';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    boton(fixture, 'Guardar autoría')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(texto()).toContain('No hay nada que guardar.');
  });

  it('quitar los datos deja al libro sin datos', async () => {
    const quitarAutoria = vi.fn().mockResolvedValue({ exito: true, autoria: sinDatos });
    const { fixture, servicio, texto } = await montar(deWikidata, { quitarAutoria });
    boton(fixture, 'Quitar datos')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(servicio.quitarAutoria).toHaveBeenCalledWith('libro-1');
    expect(texto()).toContain('Sin datos verificados');
    expect(boton(fixture, 'Quitar datos')).toBeUndefined();
  });

  it('no arma un enlace con un QID de forma rara', async () => {
    const raro: AutoriaLibro = { ...deWikidata, fila: { ...deWikidata.fila!, personas: [{ ...persona, qid: 'javascript:alert(1)' }] } };
    const { fixture } = await montar(raro);
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
  });
});
