import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, map, tap, shareReplay, catchError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Colonia } from '../models/colonia.model';
import { ApiResponse } from '../models/api-response.model';

const COLONIAS_CACHE_KEY = 'huellitas_colonias_dh_cache_v4';

export interface ReverseGeocodeResult {
  street: string | null;
  coloniaId: string | null;
  coloniaName: string | null;
  rawColonia: string | null;
  postalCode: string | null;
  displayAddress: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class ColoniaService {
  private http = inject(HttpClient);
  private readonly URL = `${environment.apiUrl}/colonias`;
  private cachedAll$?: Observable<Colonia[]>;
  private memoryCache: Colonia[] | null = null;
  private streetSearchCache = new Map<string, string[]>();
  private reverseGeocodeCache = new Map<string, ReverseGeocodeResult>();

  /**
   * Obtiene el catálogo de colonias de Dolores Hidalgo / Guanajuato consumiendo la red UNA SOLA VEZ.
   * Guarda el resultado en memoria y en localStorage para no gastar Wi-Fi ni datos móviles en recargas.
   */
  getAll(search?: string): Observable<Colonia[]> {
    // 1. Si ya está en memoria y tiene el catálogo completo (más de 100 colonias), filtrar localmente
    if (this.memoryCache && this.memoryCache.length >= 100) {
      return of(this.filterLocally(this.memoryCache, search));
    }

    // 2. Intentar recuperar del caché persistente del dispositivo (localStorage con catálogo amplio >= 100)
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(COLONIAS_CACHE_KEY);
        if (raw) {
          const parsed: Colonia[] = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length >= 100) {
            this.memoryCache = parsed;
            return of(this.filterLocally(parsed, search));
          }
        }
      } catch {
        // Ignorar errores de lectura de storage
      }
    }

    // 3. Consumir el endpoint una única vez y compartir la respuesta entre suscriptores
    if (!this.cachedAll$) {
      this.cachedAll$ = this.http.get<ApiResponse<Colonia[]>>(this.URL).pipe(
        map((r) => r.data || []),
        tap((list) => {
          if (list.length > 0) {
            this.memoryCache = list;
            if (typeof localStorage !== 'undefined') {
              try {
                localStorage.setItem(COLONIAS_CACHE_KEY, JSON.stringify(list));
              } catch {
                // Ignorar si quota excedida
              }
            }
          }
        }),
        shareReplay(1),
      );
    }

    return this.cachedAll$.pipe(map((list) => this.filterLocally(list, search)));
  }

  /**
   * Permite buscar o sincronizar colonias por Código Postal de Dolores Hidalgo / Guanajuato (37800 - 37899).
   */
  getByPostalCode(postalCode: string): Observable<Colonia[]> {
    const cleanCp = (postalCode || '').trim();
    if (!cleanCp) {
      return this.getAll();
    }

    if (this.memoryCache) {
      const matches = this.memoryCache.filter((c) => (c.postalCode || '').startsWith(cleanCp));
      if (matches.length > 0) {
        return of(matches);
      }
    }

    let params = new HttpParams().set('cp', cleanCp);
    return this.http.get<ApiResponse<Colonia[]>>(this.URL, { params }).pipe(
      map((r) => r.data || []),
      tap((newMatches) => {
        if (newMatches.length > 0 && this.memoryCache) {
          const existingIds = new Set(this.memoryCache.map((c) => c.id));
          const merged = [...this.memoryCache];
          for (const item of newMatches) {
            if (!existingIds.has(item.id)) {
              merged.push(item);
            }
          }
          merged.sort((a, b) => a.name.localeCompare(b.name));
          this.memoryCache = merged;
          if (typeof localStorage !== 'undefined') {
            try {
              localStorage.setItem(COLONIAS_CACHE_KEY, JSON.stringify(merged));
            } catch {}
          }
        }
      }),
    );
  }

  /**
   * Busca sugerencias reales de calles / vialidades de Dolores Hidalgo (catálogo OSM + respaldo en backend).
   */
  searchStreets(query?: string, coloniaId?: string): Observable<string[]> {
    const cleanQ = (query || '').trim();
    const cacheKey = `${cleanQ.toLowerCase()}::${coloniaId || ''}`;
    const cached = this.streetSearchCache.get(cacheKey);
    if (cached) {
      return of(cached);
    }

    let params = new HttpParams();
    if (cleanQ) {
      params = params.set('q', cleanQ);
    }
    if (coloniaId) {
      params = params.set('coloniaId', coloniaId);
    }

    return this.http.get<ApiResponse<string[]>>(`${this.URL}/calles`, { params }).pipe(
      map((r) => (Array.isArray(r.data) ? r.data : [])),
      tap((list) => {
        if (this.streetSearchCache.size > 80) {
          this.streetSearchCache.clear();
        }
        this.streetSearchCache.set(cacheKey, list);
      }),
      catchError(() => of([])),
    );
  }

  /**
   * Obtiene calle y colonia sugerida a partir de coordenadas GPS (endpoint backend cacheado).
   */
  reverseGeocode(lat: number, lng: number): Observable<ReverseGeocodeResult | null> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return of(null);
    }
    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = this.reverseGeocodeCache.get(cacheKey);
    if (cached) {
      return of(cached);
    }

    const params = new HttpParams()
      .set('lat', lat.toFixed(6))
      .set('lng', lng.toFixed(6));

    return this.http
      .get<ApiResponse<ReverseGeocodeResult>>(`${this.URL}/reverse-geocode`, { params })
      .pipe(
        map((r) => r.data || null),
        tap((result) => {
          if (result && (result.street || result.coloniaId || result.rawColonia)) {
            if (this.reverseGeocodeCache.size > 120) {
              this.reverseGeocodeCache.clear();
            }
            this.reverseGeocodeCache.set(cacheKey, result);
          }
        }),
        catchError(() => of(null)),
      );
  }

  private filterLocally(list: Colonia[], search?: string): Colonia[] {
    if (!search || !search.trim()) {
      return list;
    }
    const q = search
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    return list.filter((c) => {
      const normName = c.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return normName.includes(q) || (c.postalCode && c.postalCode.includes(q));
    });
  }
}
