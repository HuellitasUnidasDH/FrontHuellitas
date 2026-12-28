import { LostPetReport, LostPetStatus, LostPetType } from '../../core/models/lost-pet.model';
import { escapeHtml } from '../../core/utils/app-helpers.util';

export const DOLORES_HIDALGO_CENTER = {
  lat: 21.1561,
  lng: -100.9344,
  zoom: 14,
} as const;

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

export type NormalizedMapCategory =
  | 'ANIMAL_HERIDO'
  | 'SE_BUSCA'
  | 'EN_RESGUARDO'
  | 'CAMPANA_COMUNITARIA';

export interface MapCoordinates {
  lat: number;
  lng: number;
}

export interface MapPinMeta {
  category: NormalizedMapCategory | 'RESUELTO';
  label: string;
  colorHex: string;
  badgeBgClass: string;
  pulse: boolean;
  svgInner: string;
}

export interface MovementTimelinePoint {
  id: string;
  kind: 'REPORT' | 'SIGHTING';
  stepLabel: string;
  lat: number;
  lng: number;
  locationText: string;
  notes?: string;
  timestamp: string;
  photoUrl?: string;
  notifierName?: string;
}

/**
 * Normalizes legacy LostPetType aliases into canonical map filter categories.
 */
export function normalizeReportMapCategory(
  type?: LostPetType | string,
): NormalizedMapCategory {
  if (type === 'ANIMAL_HERIDO') return 'ANIMAL_HERIDO';
  if (type === 'EN_RESGUARDO' || type === 'ENCONTRADA_EN_CALLE') {
    return 'EN_RESGUARDO';
  }
  if (type === 'CAMPANA_COMUNITARIA') return 'CAMPANA_COMUNITARIA';
  return 'SE_BUSCA';
}

/**
 * Validates and rounds a latitude/longitude pair (returns null if incomplete or out of range).
 */
export function toValidCoords(
  lat?: number | string | null,
  lng?: number | string | null,
): MapCoordinates | null {
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return null;
  }
  const numLat = typeof lat === 'number' ? lat : Number(lat);
  const numLng = typeof lng === 'number' ? lng : Number(lng);
  if (
    !Number.isFinite(numLat) ||
    !Number.isFinite(numLng) ||
    numLat < -90 ||
    numLat > 90 ||
    numLng < -180 ||
    numLng > 180
  ) {
    return null;
  }
  return {
    lat: Math.round(numLat * 1e6) / 1e6,
    lng: Math.round(numLng * 1e6) / 1e6,
  };
}

/**
 * Returns visual metadata (color, label, pulse, and inline SVG icon) for each report type.
 */
export function getMapPinMeta(
  type?: LostPetType | string,
  status?: LostPetStatus | string,
): MapPinMeta {
  if (status === 'REENCONTRADA' || status === 'CERRADO') {
    return {
      category: 'RESUELTO',
      label: 'Caso resuelto',
      colorHex: '#10b981',
      badgeBgClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
      pulse: false,
      svgInner: '<path d="M20 6 9 17l-5-5"/>',
    };
  }

  switch (normalizeReportMapCategory(type)) {
    case 'ANIMAL_HERIDO':
      return {
        category: 'ANIMAL_HERIDO',
        label: 'Animal herido',
        colorHex: '#e11d48',
        badgeBgClass: 'bg-rose-600/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
        pulse: true,
        svgInner: '<path d="M12 5v14"/><path d="M5 12h14"/>',
      };
    case 'EN_RESGUARDO':
      return {
        category: 'EN_RESGUARDO',
        label: 'Encontrado / Resguardo',
        colorHex: '#f59e0b',
        badgeBgClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40',
        pulse: false,
        svgInner: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
      };
    case 'CAMPANA_COMUNITARIA':
      return {
        category: 'CAMPANA_COMUNITARIA',
        label: 'Campaña comunitaria',
        colorHex: '#7c3aed',
        badgeBgClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40',
        pulse: false,
        svgInner: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
      };
    case 'SE_BUSCA':
    default:
      return {
        category: 'SE_BUSCA',
        label: 'Se busca / Perdido',
        colorHex: '#ec4899',
        badgeBgClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/40',
        pulse: false,
        svgInner: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>',
      };
  }
}

/**
 * Generates safe HTML markup for a Leaflet divIcon (no inline handlers).
 */
export function createCustomPinHtml(
  type?: LostPetType | string,
  status?: LostPetStatus | string,
  badgeText?: string,
): string {
  const meta = getMapPinMeta(type, status);
  const pulseClass = meta.pulse ? ' huellitas-map-pin--pulse' : '';
  const sizeClass = badgeText ? ' huellitas-map-pin--sm' : '';
  const inner = badgeText
    ? escapeHtml(badgeText)
    : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${meta.svgInner}</svg>`;

  return `<div class="huellitas-map-pin${sizeClass}${pulseClass}" style="background:${meta.colorHex};--pin-color:${meta.colorHex};">${inner}</div>`;
}

/**
 * Builds an ordered chronological timeline of valid map points for a report:
 * initial report location ("Inicio") followed by sightings ("#1", "#2", ...).
 */
export function buildMovementTimeline(report: LostPetReport): MovementTimelinePoint[] {
  const points: MovementTimelinePoint[] = [];

  const rootCoords = toValidCoords(report.latitude, report.longitude);
  if (rootCoords) {
    points.push({
      id: `report-${report.id}`,
      kind: 'REPORT',
      stepLabel: 'Inicio',
      lat: rootCoords.lat,
      lng: rootCoords.lng,
      locationText: report.lastSeenLocation || report.colonia?.name || 'Ubicación inicial',
      notes: report.distinctiveFeatures || undefined,
      timestamp: report.createdAt || report.incidentDate,
      photoUrl: report.photos?.[0] || undefined,
      notifierName: report.reporter?.fullName || undefined,
    });
  }

  const sightingsWithCoords = (report.sightings || [])
    .map((s) => ({ sighting: s, coords: toValidCoords(s.latitude, s.longitude) }))
    .filter((entry): entry is { sighting: NonNullable<typeof report.sightings>[number]; coords: MapCoordinates } => entry.coords !== null)
    .sort((a, b) => {
      const ta = new Date(a.sighting.sightingDate || a.sighting.createdAt || 0).getTime();
      const tb = new Date(b.sighting.sightingDate || b.sighting.createdAt || 0).getTime();
      return ta - tb;
    });

  sightingsWithCoords.forEach(({ sighting, coords }, idx) => {
    points.push({
      id: sighting.id,
      kind: 'SIGHTING',
      stepLabel: `#${idx + 1}`,
      lat: coords.lat,
      lng: coords.lng,
      locationText: sighting.locationDescription || 'Avistamiento registrado',
      notes: sighting.additionalNotes || undefined,
      timestamp: sighting.sightingDate || sighting.createdAt,
      photoUrl: sighting.photoUrl || undefined,
      notifierName: sighting.notifier?.fullName || undefined,
    });
  });

  return points;
}

/**
 * Builds a safe external Google Maps link pointing to the provided coordinates.
 */
export function buildGoogleMapsUrl(lat: number, lng: number): string {
  const valid = toValidCoords(lat, lng);
  if (!valid) return 'https://www.google.com/maps?q=21.1561,-100.9344';
  return `https://www.google.com/maps?q=${encodeURIComponent(`${valid.lat},${valid.lng}`)}`;
}

/**
 * Computes approximate great-circle distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(a: MapCoordinates, b: MapCoordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
}
