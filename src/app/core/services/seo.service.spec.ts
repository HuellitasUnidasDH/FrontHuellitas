import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { DEFAULT_OG_IMAGE, NOINDEX_ROBOTS, PUBLIC_SITE_ORIGIN, SeoService } from './seo.service';

describe('SeoService', () => {
  let service: SeoService;
  let titleService: Title;
  let metaService: Meta;
  let doc: Document;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
    service = TestBed.inject(SeoService);
    titleService = TestBed.inject(Title);
    metaService = TestBed.inject(Meta);
    doc = TestBed.inject(DOCUMENT);
  });

  it('debe actualizar título, descripción y meta etiquetas OG/Twitter', () => {
    service.update({
      title: 'Adoptar a Luna | Huellitas Unidas DH',
      description: 'Luna busca un hogar responsable en Dolores Hidalgo.',
      canonicalPath: '/adopciones/123',
      ogType: 'article',
      image: 'https://cdn.example.com/luna.jpg',
    });

    expect(titleService.getTitle()).toBe('Adoptar a Luna | Huellitas Unidas DH');
    expect(metaService.getTag('name="description"')?.content).toBe(
      'Luna busca un hogar responsable en Dolores Hidalgo.',
    );
    expect(metaService.getTag('property="og:type"')?.content).toBe('article');
    expect(metaService.getTag('property="og:url"')?.content).toBe(
      `${PUBLIC_SITE_ORIGIN}/adopciones/123`,
    );
    expect(metaService.getTag('property="og:image"')?.content).toBe(
      'https://cdn.example.com/luna.jpg',
    );
    expect(metaService.getTag('name="twitter:title"')?.content).toBe(
      'Adoptar a Luna | Huellitas Unidas DH',
    );
  });

  it('debe limpiar query params, fragmentos y slash final en el canonical', () => {
    service.update({
      title: 'Adopciones',
      canonicalPath: '/adopciones/?fbclid=abc123#top',
    });

    const canonical = doc.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    expect(canonical?.getAttribute('href')).toBe(`${PUBLIC_SITE_ORIGIN}/adopciones`);
  });

  it('debe aplicar noindex, nofollow cuando se solicita', () => {
    service.update({
      title: 'Panel Administrativo',
      robots: NOINDEX_ROBOTS,
    });

    expect(metaService.getTag('name="robots"')?.content).toBe('noindex, nofollow');
  });

  it('debe rechazar imágenes base64 y usar la imagen por defecto', () => {
    service.update({
      title: 'Mascota',
      image: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    });

    expect(metaService.getTag('property="og:image"')?.content).toBe(DEFAULT_OG_IMAGE);
    expect(metaService.getTag('name="twitter:image"')?.content).toBe(DEFAULT_OG_IMAGE);
  });
});
