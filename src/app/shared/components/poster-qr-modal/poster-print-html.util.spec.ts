import { buildPosterPrintHtml } from './poster-print-html.util';
import {
  PosterQrPayload,
  PosterRenderOptions,
  getPosterTheme,
} from './poster-qr.models';

describe('buildPosterPrintHtml', () => {
  const basePayload: PosterQrPayload = {
    id: 'rep-1',
    category: 'SE_BUSCA',
    petName: 'Toby <script>alert(1)</script>',
    species: 'Perro',
    gender: 'Macho',
    coloniaName: 'Centro',
    locationDetail: 'Jardín Principal',
    description: 'Beagle tricolor con collar rojo',
    photoUrl: 'https://cdn.example.com/toby.jpg',
    contactPhone: '4181234567',
    rewardOffered: true,
    rewardDetails: '$1,000',
    directUrl: 'https://huellitas-sand.vercel.app/publicacion/lost-rep-1',
    hasMapPin: true,
  };

  const baseOptions: PosterRenderOptions = {
    colorMode: 'COLOR',
    printLayout: 'SINGLE_TEAROFF',
    photoFit: 'cover',
    selectedPhotoUrl: 'https://cdn.example.com/toby.jpg',
    includePhone: true,
    showReward: true,
    customNote: 'Es tímido <img src=x onerror=alert(1)>',
    qrDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    formattedPhone: '418 123 4567',
    metaSummary: 'Perro · Macho',
    formattedDate: '28 dic 2026',
  };

  it('escapes untrusted text and contains zero inline scripts or onclick handlers', () => {
    const html = buildPosterPrintHtml(
      basePayload,
      getPosterTheme('SE_BUSCA'),
      baseOptions,
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onclick=');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('Con pin en mapa vía QR');
  });

  it('renders 6 tear-off tabs in SINGLE_TEAROFF mode and hides phone when privacy mode is on', () => {
    const html = buildPosterPrintHtml(
      basePayload,
      getPosterTheme('SE_BUSCA'),
      { ...baseOptions, includePhone: false, printLayout: 'SINGLE_TEAROFF' },
    );
    const tabs = html.match(/class="tear-tab"/g) || [];
    expect(tabs.length).toBe(6);
    expect(html).not.toContain('418 123 4567');
    expect(html).toContain('Contacto seguro en Huellitas vía QR');
  });

  it('renders 2 flyers side-by-side in landscape mode for TWO_UP_HALF and supports INK_SAVER mode', () => {
    const html = buildPosterPrintHtml(
      basePayload,
      getPosterTheme('ANIMAL_HERIDO'),
      { ...baseOptions, printLayout: 'TWO_UP_HALF', colorMode: 'INK_SAVER' },
    );
    const sheets = html.match(/class="sheet sheet--half sheet--bw"/g) || [];
    expect(sheets.length).toBe(2);
    expect(html).toContain('size: letter landscape');
    expect(html).toContain('Modo Ahorro de Tinta (B/N)');
  });
});
