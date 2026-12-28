import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as L from 'leaflet';
import { LostPetType } from '../../../core/models/lost-pet.model';
import {
  DOLORES_HIDALGO_CENTER,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  createCustomPinHtml,
  toValidCoords,
} from '../../utils/map-helpers.util';

@Component({
  selector: 'app-location-picker-map',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="space-y-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            (click)="locateUser(false)"
            [disabled]="isLocating()"
            class="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-[11px] font-black transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
          >
            @if (isLocating()) {
              <span class="w-3 h-3 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></span>
              <span>Obteniendo GPS…</span>
            } @else {
              <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3" />
                <path d="M12 19v3" />
                <path d="M2 12h3" />
                <path d="M19 12h3" />
              </svg>
              <span>Mi ubicación</span>
            }
          </button>

          @if (selectedCoords()) {
            <button
              type="button"
              (click)="clearPin()"
              class="px-2.5 py-1.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 text-slate-700 dark:text-slate-300 text-[11px] font-bold transition-colors cursor-pointer"
            >
              Quitar pin
            </button>
          }
        </div>

        @if (selectedCoords(); as coords) {
          <span class="px-2 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-bold border border-emerald-500/25">
            {{ coords.lat.toFixed(5) }}, {{ coords.lng.toFixed(5) }}
          </span>
        }
      </div>

      <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
        {{ statusMessage() }}
      </p>

      <div
        class="relative rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 isolate z-0"
        [ngClass]="heightClass()"
      >
        <div #mapContainer class="w-full h-full"></div>
      </div>
    </div>
  `,
})
export class LocationPickerMapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') private mapContainer?: ElementRef<HTMLDivElement>;

  latitude = input<number | null>(null);
  longitude = input<number | null>(null);
  autoLocate = input<boolean>(true);
  pinType = input<LostPetType>('ANIMAL_HERIDO');
  heightClass = input<string>('h-56 sm:h-64');

  coordinatesChange = output<{ latitude: number | null; longitude: number | null }>();

  readonly isLocating = signal<boolean>(false);
  readonly selectedCoords = signal<{ lat: number; lng: number } | null>(null);
  readonly statusMessage = signal<string>(
    'Toca cualquier punto del mapa para fijar el pin o usa tu ubicación GPS.',
  );

  private map: L.Map | null = null;
  private marker: L.Marker | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private autoLocateAttempted = false;

  constructor() {
    effect(() => {
      const lat = this.latitude();
      const lng = this.longitude();
      const type = this.pinType();
      untracked(() => {
        const valid = toValidCoords(lat, lng);
        if (this.map) {
          if (valid) {
            this.selectedCoords.set(valid);
            this.placeOrUpdateMarker(valid.lat, valid.lng, type, false);
          } else if (this.marker) {
            this.marker.remove();
            this.marker = null;
            this.selectedCoords.set(null);
          }
        }
      });
    });
  }

  ngAfterViewInit(): void {
    const container = this.mapContainer?.nativeElement;
    if (!container || typeof window === 'undefined') return;

    const initial = toValidCoords(this.latitude(), this.longitude());
    const centerLat = initial?.lat ?? DOLORES_HIDALGO_CENTER.lat;
    const centerLng = initial?.lng ?? DOLORES_HIDALGO_CENTER.lng;
    const zoom = initial ? 16 : DOLORES_HIDALGO_CENTER.zoom;

    this.map = L.map(container, {
      center: [centerLat, centerLng],
      zoom,
      scrollWheelZoom: false,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(this.map);

    this.map.on('click', (ev: L.LeafletMouseEvent) => {
      const lat = Math.round(ev.latlng.lat * 1e6) / 1e6;
      const lng = Math.round(ev.latlng.lng * 1e6) / 1e6;
      this.placeOrUpdateMarker(lat, lng, this.pinType(), true);
      this.selectedCoords.set({ lat, lng });
      this.statusMessage.set(
        'Pin colocado manualmente — puedes tocar otro punto o arrastrarlo para ajustar.',
      );
      this.coordinatesChange.emit({ latitude: lat, longitude: lng });
    });

    if (initial) {
      this.selectedCoords.set(initial);
      this.placeOrUpdateMarker(initial.lat, initial.lng, this.pinType(), false);
      this.statusMessage.set(
        'Ubicación guardada en el mapa — arrastra el pin o toca otro punto si deseas moverla.',
      );
    } else if (this.autoLocate() && !this.autoLocateAttempted) {
      this.autoLocateAttempted = true;
      this.locateUser(true);
    }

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
    this.marker = null;
  }

  locateUser(isAuto: boolean): void {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.statusMessage.set(
        'Tu navegador no permite GPS automático — toca cualquier punto del mapa para poner el pin.',
      );
      return;
    }

    this.isLocating.set(true);
    if (isAuto) {
      this.statusMessage.set('Buscando tu ubicación actual para colocar el pin…');
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.isLocating.set(false);
        const lat = Math.round(pos.coords.latitude * 1e6) / 1e6;
        const lng = Math.round(pos.coords.longitude * 1e6) / 1e6;
        this.selectedCoords.set({ lat, lng });
        this.placeOrUpdateMarker(lat, lng, this.pinType(), false);
        this.map?.setView([lat, lng], 16);
        this.statusMessage.set(
          'Pin colocado en tu ubicación actual — toca el mapa o arrástralo si ya te moviste de lugar.',
        );
        this.coordinatesChange.emit({ latitude: lat, longitude: lng });
      },
      () => {
        this.isLocating.set(false);
        this.statusMessage.set(
          isAuto
            ? 'No se obtuvo tu GPS — toca cualquier punto del mapa en Dolores Hidalgo para fijar el pin.'
            : 'No pudimos acceder a tu ubicación. Verifica el permiso del navegador o elige el punto en el mapa.',
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000,
      },
    );
  }

  clearPin(): void {
    if (this.marker) {
      this.marker.remove();
      this.marker = null;
    }
    this.selectedCoords.set(null);
    this.statusMessage.set(
      'Pin eliminado (opcional). Toca cualquier punto del mapa si deseas agregar una ubicación.',
    );
    this.coordinatesChange.emit({ latitude: null, longitude: null });
  }

  private placeOrUpdateMarker(
    lat: number,
    lng: number,
    type: LostPetType,
    keepView: boolean,
  ): void {
    if (!this.map) return;

    const icon = L.divIcon({
      className: 'huellitas-pin-wrapper',
      html: createCustomPinHtml(type, 'BUSQUEDA_ACTIVA'),
      iconSize: [38, 46],
      iconAnchor: [19, 44],
      popupAnchor: [0, -40],
    });

    if (this.marker) {
      this.marker.setLatLng([lat, lng]);
      this.marker.setIcon(icon);
    } else {
      this.marker = L.marker([lat, lng], { draggable: true, icon }).addTo(this.map);
      this.marker.on('dragend', () => {
        const pos = this.marker?.getLatLng();
        if (!pos) return;
        const newLat = Math.round(pos.lat * 1e6) / 1e6;
        const newLng = Math.round(pos.lng * 1e6) / 1e6;
        this.selectedCoords.set({ lat: newLat, lng: newLng });
        this.statusMessage.set('Ubicación ajustada manualmente en el mapa.');
        this.coordinatesChange.emit({ latitude: newLat, longitude: newLng });
      });
    }

    if (!keepView) {
      this.map.setView([lat, lng], Math.max(this.map.getZoom(), 15));
    }
  }
}
