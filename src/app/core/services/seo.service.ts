import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

export const PUBLIC_SITE_ORIGIN = 'https://huellitas-sand.vercel.app';
export const DEFAULT_OG_IMAGE = `${PUBLIC_SITE_ORIGIN}/icons/icon-512x512.png`;
export const DEFAULT_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1';
export const NOINDEX_ROBOTS = 'noindex, nofollow';

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalPath?: string;
  robots?: string;
  ogType?: 'website' | 'article' | 'profile';
  image?: string | null;
}

const DEFAULT_SEO: SeoMetadata = {
  title: 'Huellitas Unidas DH — Adopción y Mascotas Perdidas en Dolores Hidalgo',
  description:
    'Adopción responsable de perros y gatos, reporte de mascotas perdidas y rescate animal en Dolores Hidalgo, Guanajuato. Únete a Huellitas Unidas DH.',
  canonicalPath: '/',
  robots: DEFAULT_ROBOTS,
  ogType: 'website',
  image: DEFAULT_OG_IMAGE,
};

@Injectable({
  providedIn: 'root',
})
export class SeoService {
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private initialized = false;

  initRouteListener(): void {
    if (this.initialized) return;
    this.initialized = true;

    this.applyFromCurrentRoute(this.router.url || '/');

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.applyFromCurrentRoute(event.urlAfterRedirects || event.url || '/');
      });
  }

  update(meta: Partial<SeoMetadata>): void {
    const title = this.normalizeText(meta.title) || DEFAULT_SEO.title;
    const description = this.truncateText(
      this.normalizeText(meta.description) || DEFAULT_SEO.description,
      160,
    );
    const robots = this.normalizeText(meta.robots) || DEFAULT_SEO.robots!;
    const ogType = meta.ogType || DEFAULT_SEO.ogType!;
    const canonicalPath = this.normalizePath(meta.canonicalPath ?? this.router.url ?? '/');
    const canonicalUrl = `${PUBLIC_SITE_ORIGIN}${canonicalPath}`;
    const safeImage = this.sanitizeImageUrl(meta.image);

    this.titleService.setTitle(title);

    this.metaService.updateTag({ name: 'description', content: description });
    this.metaService.updateTag({ name: 'robots', content: robots });

    this.metaService.updateTag({ property: 'og:type', content: ogType });
    this.metaService.updateTag({ property: 'og:title', content: title });
    this.metaService.updateTag({ property: 'og:description', content: description });
    this.metaService.updateTag({ property: 'og:url', content: canonicalUrl });
    this.metaService.updateTag({ property: 'og:image', content: safeImage });

    this.metaService.updateTag({ name: 'twitter:title', content: title });
    this.metaService.updateTag({ name: 'twitter:description', content: description });
    this.metaService.updateTag({ name: 'twitter:image', content: safeImage });

    this.setCanonicalLink(canonicalUrl);
  }

  private applyFromCurrentRoute(rawUrl: string): void {
    const routeSeo = this.getDeepestRouteSeo(this.router.routerState.snapshot.root);
    const cleanPath = this.normalizePath(routeSeo?.canonicalPath ?? rawUrl);
    this.update({
      ...DEFAULT_SEO,
      ...routeSeo,
      canonicalPath: cleanPath,
    });
  }

  private getDeepestRouteSeo(root: ActivatedRouteSnapshot): Partial<SeoMetadata> | undefined {
    let current: ActivatedRouteSnapshot | null = root;
    let deepestSeo: Partial<SeoMetadata> | undefined;

    while (current) {
      const seo = current.data?.['seo'] as Partial<SeoMetadata> | undefined;
      if (seo) {
        deepestSeo = seo;
      }
      current = current.firstChild;
    }

    return deepestSeo;
  }

  private setCanonicalLink(href: string): void {
    const head = this.document?.head;
    if (!head) return;

    let link = head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private normalizePath(rawPath: string): string {
    const trimmed = String(rawPath || '/').trim();
    const withoutQuery = trimmed.split('?')[0].split('#')[0];
    if (!withoutQuery || withoutQuery === '/') return '/';
    const withLeadingSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
    return withLeadingSlash.replace(/\/+$/, '') || '/';
  }

  private sanitizeImageUrl(rawImage?: string | null): string {
    if (!rawImage || typeof rawImage !== 'string') return DEFAULT_OG_IMAGE;
    const trimmed = rawImage.trim();
    if (!trimmed) return DEFAULT_OG_IMAGE;

    // Rechazar explícitamente data URLs (base64) o esquemas no seguros.
    if (/^data:/i.test(trimmed)) return DEFAULT_OG_IMAGE;

    if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
      return `${PUBLIC_SITE_ORIGIN}${trimmed}`;
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
        return parsed.toString();
      }
    } catch {
      return DEFAULT_OG_IMAGE;
    }

    return DEFAULT_OG_IMAGE;
  }

  private normalizeText(value?: string | null): string {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  private truncateText(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;
    return `${text.slice(0, maxLength - 1).trimEnd()}…`;
  }
}
