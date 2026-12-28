import {
  buildGoogleMapsUrl,
  buildMovementTimeline,
  createCustomPinHtml,
  getMapPinMeta,
  haversineDistanceKm,
  normalizeReportMapCategory,
  toValidCoords,
} from './map-helpers.util';
import { LostPetReport } from '../../core/models/lost-pet.model';

describe('map-helpers.util', () => {
  it('validates and rounds coordinate pairs safely', () => {
    expect(toValidCoords(21.15612345, -100.93441234)).toEqual({
      lat: 21.156123,
      lng: -100.934412,
    });
    expect(toValidCoords(21.1561, null)).toBeNull();
    expect(toValidCoords(95, -100)).toBeNull();
    expect(toValidCoords(21, -181)).toBeNull();
    expect(toValidCoords('not-a-number', -100)).toBeNull();
  });

  it('normalizes legacy report types and returns matching pin metadata', () => {
    expect(normalizeReportMapCategory('EXTRAVIADA')).toBe('SE_BUSCA');
    expect(normalizeReportMapCategory('ENCONTRADA_EN_CALLE')).toBe('EN_RESGUARDO');
    expect(normalizeReportMapCategory('ANIMAL_HERIDO')).toBe('ANIMAL_HERIDO');
    expect(normalizeReportMapCategory('CAMPANA_COMUNITARIA')).toBe('CAMPANA_COMUNITARIA');

    expect(getMapPinMeta('ANIMAL_HERIDO', 'BUSQUEDA_ACTIVA').pulse).toBe(true);
    expect(getMapPinMeta('SE_BUSCA', 'REENCONTRADA').category).toBe('RESUELTO');
  });

  it('escapes custom badge text in pin HTML without inline scripts', () => {
    const html = createCustomPinHtml('SE_BUSCA', 'BUSQUEDA_ACTIVA', '<script>x</script>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });

  it('builds chronological movement timeline with initial pin and ordered sightings', () => {
    const report: LostPetReport = {
      id: 'rep-1',
      reporterId: 'u-1',
      type: 'SE_BUSCA',
      species: 'Perro',
      petName: 'Toby',
      lastSeenLocation: 'Jardín Principal',
      latitude: 21.1561,
      longitude: -100.9344,
      incidentDate: '2026-12-20',
      distinctiveFeatures: 'Collar rojo',
      status: 'AVISTADA_RECIENTEMENTE',
      rewardOffered: false,
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T12:00:00.000Z',
      sightings: [
        {
          id: 's-late',
          reportId: 'rep-1',
          sightingDate: '2026-12-20T15:00:00.000Z',
          locationDescription: 'Alameda',
          latitude: 21.159,
          longitude: -100.93,
          createdAt: '2026-12-20T15:00:00.000Z',
        },
        {
          id: 's-no-coords',
          reportId: 'rep-1',
          sightingDate: '2026-12-20T13:00:00.000Z',
          locationDescription: 'Sin pin',
          createdAt: '2026-12-20T13:00:00.000Z',
        },
        {
          id: 's-early',
          reportId: 'rep-1',
          sightingDate: '2026-12-20T12:00:00.000Z',
          locationDescription: 'Calle Hidalgo',
          latitude: 21.1575,
          longitude: -100.932,
          createdAt: '2026-12-20T12:00:00.000Z',
        },
      ],
    };

    const timeline = buildMovementTimeline(report);
    expect(timeline.map((p) => p.stepLabel)).toEqual(['Inicio', '#1', '#2']);
    expect(timeline.map((p) => p.locationText)).toEqual([
      'Jardín Principal',
      'Calle Hidalgo',
      'Alameda',
    ]);
  });

  it('builds Google Maps URLs and calculates approximate distance', () => {
    expect(buildGoogleMapsUrl(21.1561, -100.9344)).toBe(
      'https://www.google.com/maps?q=21.1561%2C-100.9344',
    );
    const km = haversineDistanceKm(
      { lat: 21.1561, lng: -100.9344 },
      { lat: 21.1651, lng: -100.9344 },
    );
    expect(km).toBeGreaterThan(0.9);
    expect(km).toBeLessThan(1.1);
  });
});
