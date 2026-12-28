import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  effect,
  input,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as L from 'leaflet';
import { LostPetReport } from '../../../core/models/lost-pet.model';
import { escapeHtml, formatExactDateTime } from '../../../core/utils/app-helpers.util';
import {
  DOLORES_HIDALGO_CENTER,
  MovementTimelinePoint,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  buildGoogleMapsUrl,
  buildMovementTimeline,
  createCustomPinHtml,
  getMapPinMeta,
} from '../../utils/map-helpers.util';

@Component({
  selector: 'app-report-detail-map',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </div>
          <div class="min-w-0">
            <h3 class="text-sm font-black text-slate-900 dark:text-white leading-tight">
              Mapa y Ruta de Avistamientos
            </h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              @if (timeline().length > 0) {
                {{ timeline().length }} {{ timeline().length === 1 ? 'punto registrado' : 'puntos registrados' }} en Dolores Hidalgo
              } @else {
                Sin coordenadas exactas registradas aún
              }
            </p>
          </div>
        </div>

        @if (latestPoint(); as latest) {
          <a
            [href]="googleMapsUrl(latest.lat, latest.lng)"
            target="_blank"
            rel="noopener noreferrer"
            class="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Abrir en Google Maps</span>
            <svg class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M7 17 17 7" />
              <path d="M7 7h10v10" />
            </svg>
          </a>
        }
      </div>

      @if (timeline().length === 0) {
        <div class="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Esta publicación aún no tiene un pin fijado en el mapa. Cuando alguien registre un avistamiento con ubicación GPS o marque el punto en el mapa, aparecerá aquí la ruta de movimiento.
        </div>
      } @else {
        <div class="h-64 sm:h-72 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 relative isolate z-0">
          <div #mapContainer class="w-full h-full"></div>
        </div>

        <div class="space-y-1.5">
          <span class="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Línea de tiempo de movimiento (toca un punto para enfocarlo)
          </span>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            @for (point of timeline(); track point.id) {
              <button
                type="button"
                (click)="focusPoint(point)"
                class="p-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-900/60 hover:bg-emerald-500/10 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/40 text-left transition-all cursor-pointer flex items-start gap-2.5"
              >
                <span
                  class="px-2 py-0.5 rounded-lg text-[10px] font-black text-white shrink-0 mt-0.5"
                  [style.background]="point.kind === 'REPORT' ? pinColor() : '#0ea5e9'"
                >
                  {{ point.stepLabel }}
                </span>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {{ point.locationText }}
                  </p>
                  <p class="text-[10px] text-slate-500 dark:text-slate-400">
                    {{ formatDate(point.timestamp) }}
                  </p>
                </div>
              </button>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class ReportDetailMapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') private mapContainer?: ElementRef<HTMLDivElement>;

  report = input.required<LostPetReport>();

  readonly timeline = computed(() => buildMovementTimeline(this.report()));
  readonly latestPoint = computed(() => {
    const list = this.timeline();
    return list.length > 0 ? list[list.length - 1] : null;
  });
  readonly pinColor = computed(
    () => getMapPinMeta(this.report().type, this.report().status).colorHex,
  );

  private map: L.Map | null = null;
  private layerGroup: L.LayerGroup | null = null;
  private markersById = new Map<string, L.Marker>();
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    effect(() => {
      const points = this.timeline();
      const rep = this.report();
      untracked(() => {
        if (this.map && points.length > 0) {
          this.renderPoints(points, rep);
        }
      });
    });
  }

  ngAfterViewInit(): void {
    const container = this.mapContainer?.nativeElement;
    if (!container || typeof window === 'undefined' || this.timeline().length === 0) {
      return;
    }

    const first = this.timeline()[0];
    this.map = L.map(container, {
      center: [first?.lat ?? DOLORES_HIDALGO_CENTER.lat, first?.lng ?? DOLORES_HIDALGO_CENTER.lng],
      zoom: 15,
      scrollWheelZoom: false,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(this.map);

    this.layerGroup = L.layerGroup().addTo(this.map);
    this.renderPoints(this.timeline(), this.report());

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.map?.invalidateSize();
      });
      this.resizeObserver.observe(container);
    }

    setTimeout(() => this.map?.invalidateSize(), 120);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.map?.remove();
    this.map = null;
    this.layerGroup = null;
    this.markersById.clear();
  }

  focusPoint(point: MovementTimelinePoint): void {
    const marker = this.markersById.get(point.id);
    this.map?.flyTo([point.lat, point.lng], 16, { duration: 0.45 });
    if (marker) {
      setTimeout(() => marker.openPopup(), 250);
    }
  }

  googleMapsUrl(lat: number, lng: number): string {
    return buildGoogleMapsUrl(lat, lng);
  }

  formatDate(value: string): string {
    return formatExactDateTime(value);
  }

  private renderPoints(points: MovementTimelinePoint[], rep: LostPetReport): void {
    if (!this.map || !this.layerGroup) return;
    this.layerGroup.clearLayers();
    this.markersById.clear();

    const latLngs: L.LatLngExpression[] = [];

    for (const point of points) {
      latLngs.push([point.lat, point.lng]);

      const isRoot = point.kind === 'REPORT';
      const iconHtml = isRoot
        ? createCustomPinHtml(rep.type, rep.status)
        : `<div class="huellitas-map-pin huellitas-map-pin--sm" style="background:#0ea5e9;--pin-color:#0ea5e9;">${escapeHtml(point.stepLabel)}</div>`;

      const icon = L.divIcon({
        className: 'huellitas-pin-wrapper',
        html: iconHtml,
        iconSize: isRoot ? [38, 46] : [28, 36],
        iconAnchor: isRoot ? [19, 44] : [14, 34],
        popupAnchor: isRoot ? [0, -40] : [0, -30],
      });

      const popupHtml = `
        <div style="min-width:170px;font-size:12px;line-height:1.35;">
          <strong style="display:block;margin-bottom:2px;">${escapeHtml(point.stepLabel)} · ${escapeHtml(isRoot ? (rep.petName || 'Reporte inicial') : 'Avistamiento')}</strong>
          <div style="opacity:0.85;">${escapeHtml(point.locationText)}</div>
          ${point.notes ? `<div style="margin-top:4px;font-size:11px;opacity:0.75;">${escapeHtml(point.notes.slice(0, 140))}</div>` : ''}
          <div style="margin-top:4px;font-size:10px;opacity:0.65;">${escapeHtml(formatExactDateTime(point.timestamp))}</div>
        </div>
      `;

      const marker = L.marker([point.lat, point.lng], { icon })
        .bindPopup(popupHtml)
        .addTo(this.layerGroup);
      this.markersById.set(point.id, marker);
    }

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#10b981',
        weight: 3.5,
        opacity: 0.85,
        dashArray: '8 8',
      }).addTo(this.layerGroup);
      this.map.fitBounds(L.latLngBounds(latLngs), {
        padding: [36, 36],
        maxZoom: 16,
      });
    } else if (latLngs.length === 1) {
      this.map.setView(latLngs[0], 16);
    }
  }
}
