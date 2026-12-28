import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import * as L from 'leaflet';
import { LostPetReport } from '../../core/models/lost-pet.model';
import { Colonia } from '../../core/models/colonia.model';
import { LostPetService } from '../../core/services/lost-pet.service';
import { ColoniaService } from '../../core/services/colonia.service';
import { NotificationService } from '../../core/services/notification.service';
import { BRAND_CONFIG } from '../../core/constants/brand.constants';
import {
  formatExactDateTime,
  normalizeSearchText,
  sanitizeImageSrc,
} from '../../core/utils/app-helpers.util';
import {
  DOLORES_HIDALGO_CENTER,
  MapCoordinates,
  MovementTimelinePoint,
  NormalizedMapCategory,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  buildMovementTimeline,
  createCustomPinHtml,
  getMapPinMeta,
  normalizeReportMapCategory,
} from '../../shared/utils/map-helpers.util';

type MapFilterCategory = 'ALL' | NormalizedMapCategory;

@Component({
  selector: 'app-community-map',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './community-map.component.html',
})
export class CommunityMapComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') private mapContainer?: ElementRef<HTMLDivElement>;

  readonly brand = BRAND_CONFIG;
  private readonly lostPetService = inject(LostPetService);
  private readonly coloniaService = inject(ColoniaService);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly ngZone = inject(NgZone);

  readonly allReports = signal<LostPetReport[]>([]);
  readonly colonias = signal<Colonia[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly isLocating = signal<boolean>(false);

  // Filters
  readonly activeCategory = signal<MapFilterCategory>('ALL');
  readonly selectedColoniaId = signal<string>('');
  readonly searchQuery = signal<string>('');
  readonly includeResolved = signal<boolean>(false);
  readonly showMovementPaths = signal<boolean>(true);
  readonly selectedReportId = signal<string | null>(null);
  readonly userLocation = signal<MapCoordinates | null>(null);

  readonly legendItems = [
    { key: 'ANIMAL_HERIDO' as const, label: 'Animal herido', color: '#e11d48', pulse: true },
    { key: 'SE_BUSCA' as const, label: 'Se busca / Perdido', color: '#ec4899', pulse: false },
    { key: 'EN_RESGUARDO' as const, label: 'Encontrado / Resguardo', color: '#f59e0b', pulse: false },
    { key: 'CAMPANA_COMUNITARIA' as const, label: 'Campaña', color: '#7c3aed', pulse: false },
    { key: 'RESUELTO' as const, label: 'Resuelto', color: '#10b981', pulse: false },
  ];

  readonly filteredReports = computed(() => {
    const category = this.activeCategory();
    const coloniaId = this.selectedColoniaId();
    const q = normalizeSearchText(this.searchQuery());
    const showResolved = this.includeResolved();

    return this.allReports().filter((rep) => {
      if (rep.type === 'EN_ADOPCION') return false;
      const isResolved = rep.status === 'REENCONTRADA' || rep.status === 'CERRADO';
      if (!showResolved && isResolved) return false;
      if (category !== 'ALL' && normalizeReportMapCategory(rep.type) !== category) {
        return false;
      }
      if (coloniaId && rep.coloniaId !== coloniaId) return false;
      if (q) {
        const haystack = normalizeSearchText(
          `${rep.petName || ''} ${rep.species || ''} ${rep.lastSeenLocation || ''} ${rep.distinctiveFeatures || ''} ${rep.colonia?.name || ''}`,
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  });

  readonly mappedEntries = computed(() => {
    return this.filteredReports()
      .map((report) => ({ report, timeline: buildMovementTimeline(report) }))
      .filter((entry) => entry.timeline.length > 0);
  });

  readonly unmappedReportsCount = computed(() => {
    return Math.max(0, this.filteredReports().length - this.mappedEntries().length);
  });

  private map: L.Map | null = null;
  private markersLayer: L.LayerGroup | null = null;
  private pathsLayer: L.LayerGroup | null = null;
  private userMarker: L.Marker | null = null;
  private markersByReportId = new Map<string, L.Marker>();
  private resizeObserver: ResizeObserver | null = null;

  constructor() {
    effect(() => {
      const entries = this.mappedEntries();
      const showPaths = this.showMovementPaths();
      const selectedId = this.selectedReportId();
      untracked(() => {
        if (this.map) {
          this.renderMapLayers(entries, showPaths, selectedId);
        }
      });
    });
  }

  ngOnInit(): void {
    this.loadData();
  }

  ngAfterViewInit(): void {
    const container = this.mapContainer?.nativeElement;
    if (!container || typeof window === 'undefined') return;

    this.map = L.map(container, {
      center: [DOLORES_HIDALGO_CENTER.lat, DOLORES_HIDALGO_CENTER.lng],
      zoom: DOLORES_HIDALGO_CENTER.zoom,
      scrollWheelZoom: true,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(this.map);

    this.pathsLayer = L.layerGroup().addTo(this.map);
    this.markersLayer = L.layerGroup().addTo(this.map);

    this.renderMapLayers(
      this.mappedEntries(),
      this.showMovementPaths(),
      this.selectedReportId(),
    );

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.map?.invalidateSize();
      });
      this.resizeObserver.observe(container);
    }

    setTimeout(() => this.map?.invalidateSize(), 150);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.map?.remove();
    this.map = null;
    this.markersLayer = null;
    this.pathsLayer = null;
    this.userMarker = null;
    this.markersByReportId.clear();
  }

  loadData(): void {
    this.isLoading.set(true);
    forkJoin({
      reports: this.lostPetService.getAll({ limit: 200 }).pipe(catchError(() => of([]))),
      colonias: this.coloniaService.getAll().pipe(catchError(() => of([]))),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe(({ reports, colonias }) => {
        this.allReports.set(reports || []);
        this.colonias.set(colonias || []);
        this.fitMapToVisibleMarkers();
      });
  }

  setCategory(category: MapFilterCategory): void {
    this.activeCategory.set(category);
    this.selectedReportId.set(null);
  }

  clearFilters(): void {
    this.activeCategory.set('ALL');
    this.selectedColoniaId.set('');
    this.searchQuery.set('');
    this.includeResolved.set(false);
    this.selectedReportId.set(null);
    this.fitMapToVisibleMarkers();
  }

  focusReport(reportId: string): void {
    this.selectedReportId.set(reportId);
    const entry = this.mappedEntries().find((e) => e.report.id === reportId);
    const marker = this.markersByReportId.get(reportId);
    if (!entry || !this.map) return;

    const latest = entry.timeline[entry.timeline.length - 1];
    this.map.flyTo([latest.lat, latest.lng], 16, { duration: 0.45 });
    if (marker) {
      setTimeout(() => marker.openPopup(), 260);
    }
  }

  centerOnDoloresHidalgo(): void {
    this.selectedReportId.set(null);
    this.map?.flyTo(
      [DOLORES_HIDALGO_CENTER.lat, DOLORES_HIDALGO_CENTER.lng],
      DOLORES_HIDALGO_CENTER.zoom,
      { duration: 0.45 },
    );
  }

  locateUser(): void {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.notify.warning('Tu navegador no admite geolocalización.');
      return;
    }
    this.isLocating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.isLocating.set(false);
        const coords: MapCoordinates = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        this.userLocation.set(coords);
        if (this.map) {
          const dotIcon = L.divIcon({
            className: 'huellitas-pin-wrapper',
            html: '<div class="huellitas-user-dot"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          });
          if (this.userMarker) {
            this.userMarker.setLatLng([coords.lat, coords.lng]);
          } else {
            this.userMarker = L.marker([coords.lat, coords.lng], {
              icon: dotIcon,
              interactive: false,
            }).addTo(this.map);
          }
          this.map.flyTo([coords.lat, coords.lng], 15, { duration: 0.45 });
        }
      },
      () => {
        this.isLocating.set(false);
        this.notify.warning(
          'Ubicación no disponible',
          'Verifica el permiso de GPS en tu navegador.',
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  }

  getPinMeta(report: LostPetReport) {
    return getMapPinMeta(report.type, report.status);
  }

  formatDate(dateStr?: string): string {
    return formatExactDateTime(dateStr || '');
  }

  private fitMapToVisibleMarkers(): void {
    if (!this.map) return;
    const allCoords: L.LatLngExpression[] = [];
    for (const entry of this.mappedEntries()) {
      for (const p of entry.timeline) {
        allCoords.push([p.lat, p.lng]);
      }
    }
    if (allCoords.length > 0) {
      this.map.fitBounds(L.latLngBounds(allCoords), {
        padding: [40, 40],
        maxZoom: 15,
      });
    }
  }

  private renderMapLayers(
    entries: Array<{ report: LostPetReport; timeline: MovementTimelinePoint[] }>,
    showPaths: boolean,
    selectedId: string | null,
  ): void {
    if (!this.map || !this.markersLayer || !this.pathsLayer) return;

    this.markersLayer.clearLayers();
    this.pathsLayer.clearLayers();
    this.markersByReportId.clear();

    for (const { report, timeline } of entries) {
      const latest = timeline[timeline.length - 1];
      const meta = getMapPinMeta(report.type, report.status);
      const isSelected = selectedId === report.id;

      // Movement polyline + numbered sighting pins when enabled or focused
      if ((showPaths || isSelected) && timeline.length >= 2) {
        const latLngs: L.LatLngExpression[] = timeline.map((p) => [p.lat, p.lng]);
        L.polyline(latLngs, {
          color: meta.colorHex,
          weight: isSelected ? 4 : 2.5,
          opacity: isSelected ? 0.95 : 0.55,
          dashArray: '6 7',
        }).addTo(this.pathsLayer);

        timeline.slice(0, -1).forEach((pt) => {
          const stepIcon = L.divIcon({
            className: 'huellitas-pin-wrapper',
            html: createCustomPinHtml(report.type, report.status, pt.stepLabel),
            iconSize: [28, 36],
            iconAnchor: [14, 34],
            popupAnchor: [0, -30],
          });
          L.marker([pt.lat, pt.lng], { icon: stepIcon })
            .bindTooltip(`${pt.stepLabel}: ${pt.locationText}`)
            .addTo(this.pathsLayer!);
        });
      }

      const mainIcon = L.divIcon({
        className: 'huellitas-pin-wrapper',
        html: createCustomPinHtml(report.type, report.status),
        iconSize: [38, 46],
        iconAnchor: [19, 44],
        popupAnchor: [0, -40],
      });

      const marker = L.marker([latest.lat, latest.lng], { icon: mainIcon })
        .bindPopup(() => this.buildSafePopupElement(report, meta.label, meta.colorHex, timeline.length))
        .on('click', () => {
          this.ngZone.run(() => this.selectedReportId.set(report.id));
        })
        .addTo(this.markersLayer);

      this.markersByReportId.set(report.id, marker);
    }
  }

  /**
   * Builds popup content using DOM APIs + event listener (no inline onclick handlers,
   * compliant with strict CSP `script-src 'self'` and safe against XSS).
   */
  private buildSafePopupElement(
    report: LostPetReport,
    badgeLabel: string,
    colorHex: string,
    pointsCount: number,
  ): HTMLElement {
    const container = document.createElement('div');
    container.style.minWidth = '200px';
    container.style.maxWidth = '240px';
    container.style.fontSize = '12px';
    container.style.lineHeight = '1.35';

    const safePhoto = sanitizeImageSrc(report.photos?.[0]);
    if (safePhoto) {
      const img = document.createElement('img');
      img.src = safePhoto;
      img.alt = report.petName || 'Publicación';
      img.style.width = '100%';
      img.style.height = '104px';
      img.style.objectFit = 'cover';
      img.style.borderRadius = '10px';
      img.style.marginBottom = '6px';
      container.appendChild(img);
    }

    const badge = document.createElement('span');
    badge.textContent = badgeLabel;
    badge.style.display = 'inline-block';
    badge.style.padding = '2px 8px';
    badge.style.borderRadius = '9999px';
    badge.style.fontSize = '10px';
    badge.style.fontWeight = '800';
    badge.style.color = '#ffffff';
    badge.style.background = colorHex;
    badge.style.marginBottom = '4px';
    container.appendChild(badge);

    const title = document.createElement('div');
    title.textContent = report.petName || report.species || 'Mascota comunitaria';
    title.style.fontWeight = '900';
    title.style.fontSize = '13px';
    title.style.marginBottom = '2px';
    container.appendChild(title);

    const loc = document.createElement('div');
    loc.textContent = `${report.colonia?.name ? report.colonia.name + ' · ' : ''}${report.lastSeenLocation || ''}`;
    loc.style.fontSize = '11px';
    loc.style.opacity = '0.82';
    container.appendChild(loc);

    if (pointsCount > 1) {
      const routeNote = document.createElement('div');
      routeNote.textContent = `${pointsCount} puntos en la ruta de avistamientos`;
      routeNote.style.fontSize = '10px';
      routeNote.style.fontWeight = '700';
      routeNote.style.color = '#059669';
      routeNote.style.marginTop = '4px';
      container.appendChild(routeNote);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Ver ficha completa →';
    btn.style.marginTop = '8px';
    btn.style.width = '100%';
    btn.style.padding = '6px 10px';
    btn.style.borderRadius = '10px';
    btn.style.border = 'none';
    btn.style.background = '#10b981';
    btn.style.color = '#022c22';
    btn.style.fontSize = '11px';
    btn.style.fontWeight = '900';
    btn.style.cursor = 'pointer';
    btn.addEventListener('click', () => {
      this.ngZone.run(() => {
        void this.router.navigate(['/publicacion', `lost-${report.id}`]);
      });
    });
    container.appendChild(btn);

    return container;
  }
}
