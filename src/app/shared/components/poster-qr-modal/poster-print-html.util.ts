import {
  escapeHtml,
  sanitizeBase64RasterDataUrl,
  sanitizeImageSrc,
} from '../../../core/utils/app-helpers.util';
import {
  PosterQrPayload,
  PosterRenderOptions,
  PosterTheme,
} from './poster-qr.models';

function buildFlyerCardHtml(
  payload: PosterQrPayload,
  theme: PosterTheme,
  options: PosterRenderOptions,
  safeQrUrl: string,
  safePhotoUrl: string | null,
  variant: 'full' | 'tearoff' | 'half',
): string {
  const esc = escapeHtml;
  const isInkSaver = options.colorMode === 'INK_SAVER';
  const showPhone = options.includePhone && Boolean(options.formattedPhone);
  const fitClass = options.photoFit === 'contain' ? 'fit-contain' : 'fit-cover';

  const contactHtml = showPhone
    ? `<div class="phone-badge">TEL / WHATSAPP: ${esc(options.formattedPhone)}</div>`
    : `<div class="privacy-badge">Contacto seguro en ${esc(payload.brandName || 'Huellitas')} vía QR</div>`;

  const rewardHtml =
    options.showReward && payload.rewardOffered
      ? `<div class="reward">★ Se ofrece recompensa${payload.rewardDetails ? ': ' + esc(payload.rewardDetails) : ''}</div>`
      : '';

  const noteHtml = options.customNote.trim()
    ? `<div class="custom-note">${esc(options.customNote.trim())}</div>`
    : '';

  const metaParts = [options.metaSummary, options.formattedDate]
    .filter(Boolean)
    .map((item) => esc(item));

  const mapBadgeHtml = payload.hasMapPin
    ? `<span class="map-pill">📍 Con pin en mapa vía QR</span>`
    : '';

  const photoHtml = safePhotoUrl
    ? `<img src="${esc(safePhotoUrl)}" alt="${esc(payload.petName)}" class="hero-img ${fitClass}" />`
    : `<div class="hero-empty">Sin fotografía adjunta</div>`;

  const tearOffHtml =
    variant === 'tearoff'
      ? `<div class="tearoff-strip">
          ${Array.from({ length: 6 })
            .map(
              () => `<div class="tear-tab">
                <span class="tear-cut">✂</span>
                <span class="tear-tag">${esc(theme.shortLabel)}</span>
                <span class="tear-name">${esc((payload.petName || 'Huellitas').slice(0, 16))}</span>
                <span class="tear-phone">${esc(showPhone ? options.formattedPhone : 'Escanea QR')}</span>
                <span class="tear-brand">${esc(payload.brandName || 'Huellitas')}</span>
              </div>`,
            )
            .join('')}
        </div>`
      : '';

  return `
    <article class="sheet sheet--${variant} ${isInkSaver ? 'sheet--bw' : 'sheet--color'}">
      <header class="banner">
        <h1>${esc(theme.bannerLabel)}</h1>
        <p>${esc(theme.subtitleLabel)} · ${esc(payload.city || 'Dolores Hidalgo, Gto.')}</p>
      </header>
      <div class="location">
        <div class="loc-main">📍 ${esc(payload.coloniaName || 'Dolores Hidalgo')}</div>
        ${payload.locationDetail ? `<div class="loc-sub">${esc(payload.locationDetail)}</div>` : ''}
      </div>
      <div class="content">
        <div class="hero-wrap">
          ${photoHtml}
          ${rewardHtml}
        </div>
        <div class="title-row">
          <h2 class="pet-title">${esc(payload.petName || 'Peludito Comunitario')}</h2>
          ${mapBadgeHtml}
        </div>
        ${metaParts.length > 0 ? `<p class="meta">${metaParts.join(' · ')}</p>` : ''}
        <p class="desc">${esc(payload.description || '')}</p>
        ${noteHtml}
        <footer class="footer">
          <img src="${esc(safeQrUrl)}" alt="Código QR" class="qr" />
          <div class="footer-info">
            <h3>Escanea con tu cámara</h3>
            <p>Ve la ficha en vivo, mapa, actualizaciones y reporta avistamientos al instante.</p>
            ${contactHtml}
            <div class="url">${esc(payload.directUrl)}</div>
          </div>
        </footer>
      </div>
      ${tearOffHtml}
    </article>
  `;
}

/**
 * Generates a self-contained, CSP-safe (no inline scripts or event handlers)
 * print-ready HTML document for Letter paper in 3 layouts and 2 color modes.
 */
export function buildPosterPrintHtml(
  payload: PosterQrPayload,
  theme: PosterTheme,
  options: PosterRenderOptions,
): string {
  const safeQrUrl = sanitizeBase64RasterDataUrl(options.qrDataUrl);
  if (!safeQrUrl) return '';

  const esc = escapeHtml;
  const isInkSaver = options.colorMode === 'INK_SAVER';
  const safeAccentHex = /^#[0-9a-fA-F]{6}$/.test(theme.accentHex)
    ? theme.accentHex
    : '#059669';
  const safeSoftBgHex = /^#[0-9a-fA-F]{6}$/.test(theme.softBgHex)
    ? theme.softBgHex
    : '#ecfdf5';
  const safePhotoUrl = sanitizeImageSrc(options.selectedPhotoUrl);

  const isTwoUp = options.printLayout === 'TWO_UP_HALF';
  const isTearOff = options.printLayout === 'SINGLE_TEAROFF';

  const pageCss = isTwoUp
    ? '@page { size: letter landscape; margin: 7mm; }'
    : isTearOff
      ? '@page { size: letter portrait; margin: 7mm; }'
      : '@page { size: letter portrait; margin: 9mm; }';

  const layoutLabel = isTwoUp
    ? '2 volantes Media Carta (Horizontal)'
    : isTearOff
      ? 'Cartel Carta con 6 tiras recortables'
      : 'Cartel Carta página completa';

  const bodyContent = isTwoUp
    ? `<main class="two-up-grid">
        ${buildFlyerCardHtml(payload, theme, options, safeQrUrl, safePhotoUrl, 'half')}
        <div class="cut-divider" aria-hidden="true"><span>✂</span></div>
        ${buildFlyerCardHtml(payload, theme, options, safeQrUrl, safePhotoUrl, 'half')}
      </main>`
    : `<main class="single-wrap">
        ${buildFlyerCardHtml(payload, theme, options, safeQrUrl, safePhotoUrl, isTearOff ? 'tearoff' : 'full')}
      </main>`;

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Cartel Huellitas - ${esc(payload.petName)}</title>
  <style>
    ${pageCss}
    * { box-sizing: border-box; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
    html, body { margin: 0; padding: 0; background: #e2e8f0; color: #0f172a; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .toolbar { position: sticky; top: 0; z-index: 20; background: #0f172a; color: #f8fafc; padding: 10px 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; box-shadow: 0 4px 16px rgba(15,23,42,.25); }
    .toolbar-title { font-size: 13px; font-weight: 800; }
    .toolbar-sub { font-size: 11px; color: #94a3b8; font-weight: 600; }
    .toolbar-actions { display: flex; align-items: center; gap: 8px; }
    .btn { border: none; border-radius: 10px; padding: 8px 14px; font-size: 12px; font-weight: 800; cursor: pointer; }
    .btn-primary { background: #10b981; color: #022c22; }
    .btn-secondary { background: #334155; color: #f8fafc; }

    .single-wrap { padding: 14px; display: flex; justify-content: center; }
    .two-up-grid { padding: 12px; display: grid; grid-template-columns: 1fr auto 1fr; gap: 10px; align-items: stretch; max-width: 1120px; margin: 0 auto; }
    .cut-divider { width: 1px; border-left: 2px dashed #64748b; position: relative; display: flex; align-items: center; justify-content: center; }
    .cut-divider span { background: #e2e8f0; color: #475569; font-size: 14px; padding: 4px 0; transform: rotate(90deg); }

    .sheet { background: #fff; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; break-inside: avoid; page-break-inside: avoid; box-shadow: 0 12px 30px rgba(15,23,42,.15); }
    .sheet--full { width: 100%; max-width: 730px; }
    .sheet--tearoff { width: 100%; max-width: 730px; }
    .sheet--half { width: 100%; }

    .sheet--color { border: 3px solid ${isInkSaver ? '#0f172a' : safeAccentHex}; }
    .sheet--bw { border: 3px solid #000; }

    .banner { text-align: center; padding: 14px 16px; }
    .sheet--color .banner { background: ${safeAccentHex}; color: #fff; }
    .sheet--bw .banner { background: #fff; color: #000; border-bottom: 4px solid #000; }
    .banner h1 { margin: 0; font-size: 36px; font-weight: 900; letter-spacing: -0.02em; text-transform: uppercase; line-height: 1; }
    .banner p { margin: 4px 0 0; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.95; }
    .sheet--half .banner { padding: 10px 12px; }
    .sheet--half .banner h1 { font-size: 24px; }
    .sheet--half .banner p { font-size: 10px; }

    .location { padding: 9px 16px; }
    .sheet--color .location { background: #0f172a; color: #fff; }
    .sheet--bw .location { background: #f8fafc; color: #000; border-bottom: 2px solid #000; }
    .loc-main { font-size: 15px; font-weight: 900; }
    .loc-sub { font-size: 12px; font-weight: 600; opacity: 0.88; margin-top: 1px; }
    .sheet--half .location { padding: 6px 12px; }
    .sheet--half .loc-main { font-size: 12px; }
    .sheet--half .loc-sub { font-size: 10px; }

    .content { padding: 14px 16px 12px; display: flex; flex-direction: column; flex: 1; }
    .sheet--half .content { padding: 10px 12px; }
    .sheet--tearoff .content { padding: 12px 16px 10px; }

    .hero-wrap { position: relative; border-radius: 10px; overflow: hidden; border: 1.5px solid #cbd5e1; background: #f8fafc; }
    .sheet--bw .hero-wrap { border: 2px solid #000; }
    .hero-img { width: 100%; display: block; }
    .fit-cover { object-fit: cover; }
    .fit-contain { object-fit: contain; background: #f8fafc; }
    .sheet--full .hero-img { height: 390px; }
    .sheet--tearoff .hero-img { height: 300px; }
    .sheet--half .hero-img { height: 225px; }
    .hero-empty { height: 220px; display: flex; align-items: center; justify-content: center; color: #64748b; font-weight: 700; font-size: 13px; }
    .sheet--half .hero-empty { height: 180px; }

    .reward { text-align: center; font-weight: 900; font-size: 14px; padding: 7px 10px; text-transform: uppercase; letter-spacing: 0.03em; }
    .sheet--color .reward { background: #facc15; color: #0f172a; }
    .sheet--bw .reward { background: #000; color: #fff; }
    .sheet--half .reward { font-size: 11px; padding: 5px 8px; }

    .title-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
    .pet-title { margin: 0; font-size: 28px; font-weight: 900; line-height: 1.1; }
    .sheet--half .pet-title { font-size: 20px; }
    .map-pill { font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 9999px; border: 1.5px solid #059669; color: #065f46; background: #ecfdf5; white-space: nowrap; }
    .sheet--bw .map-pill { border-color: #000; color: #000; background: #fff; }

    .meta { margin: 4px 0 6px; font-size: 13px; font-weight: 700; color: #475569; }
    .sheet--bw .meta { color: #000; }
    .sheet--half .meta { font-size: 11px; }

    .desc { margin: 0; font-size: 14px; line-height: 1.4; color: #1e293b; }
    .sheet--bw .desc { color: #000; }
    .sheet--half .desc { font-size: 11px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }

    .custom-note { margin-top: 9px; padding: 7px 10px; border-radius: 8px; font-weight: 800; font-size: 12px; }
    .sheet--color .custom-note { background: ${safeSoftBgHex}; border: 1.5px solid ${safeAccentHex}; color: #0f172a; }
    .sheet--bw .custom-note { background: #fff; border: 2px dashed #000; color: #000; }
    .sheet--half .custom-note { font-size: 10px; padding: 5px 8px; margin-top: 6px; }

    .footer { margin-top: auto; padding-top: 12px; border-top: 2px dashed #94a3b8; display: flex; align-items: center; gap: 14px; }
    .sheet--bw .footer { border-top-color: #000; }
    .sheet--half .footer { padding-top: 8px; gap: 10px; }
    .qr { width: 126px; height: 126px; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 4px; background: #fff; flex-shrink: 0; }
    .sheet--half .qr { width: 92px; height: 92px; }
    .footer-info { min-width: 0; flex: 1; }
    .footer-info h3 { margin: 0 0 3px; font-size: 14px; font-weight: 900; text-transform: uppercase; }
    .footer-info p { margin: 0 0 7px; font-size: 12px; color: #334155; line-height: 1.3; }
    .sheet--bw .footer-info p { color: #000; }
    .sheet--half .footer-info h3 { font-size: 11px; }
    .sheet--half .footer-info p { font-size: 10px; margin-bottom: 5px; }

    .phone-badge { display: inline-block; padding: 6px 12px; border-radius: 8px; font-weight: 900; font-size: 15px; }
    .sheet--color .phone-badge { background: #0f172a; color: #fff; }
    .sheet--bw .phone-badge { background: #000; color: #fff; }
    .sheet--half .phone-badge { font-size: 12px; padding: 4px 8px; }

    .privacy-badge { display: inline-block; padding: 6px 10px; border-radius: 8px; font-weight: 800; font-size: 12px; background: #ecfdf5; color: #065f46; border: 1.5px solid #6ee7b7; }
    .sheet--bw .privacy-badge { background: #fff; color: #000; border-color: #000; }
    .sheet--half .privacy-badge { font-size: 10px; padding: 4px 7px; }

    .url { margin-top: 5px; font-size: 10px; color: #64748b; word-break: break-all; }
    .sheet--half .url { font-size: 8.5px; }

    .tearoff-strip { display: grid; grid-template-columns: repeat(6, 1fr); border-top: 2px dashed #0f172a; background: #f8fafc; }
    .sheet--bw .tearoff-strip { background: #fff; border-top-color: #000; }
    .tear-tab { padding: 8px 3px 10px; border-right: 1.5px dashed #64748b; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; text-align: center; min-height: 122px; }
    .tear-tab:last-child { border-right: none; }
    .tear-cut { font-size: 11px; color: #64748b; }
    .tear-tag { font-size: 8px; font-weight: 900; letter-spacing: 0.06em; color: ${isInkSaver ? '#000' : safeAccentHex}; writing-mode: vertical-rl; transform: rotate(180deg); }
    .tear-name { font-size: 9.5px; font-weight: 900; color: #0f172a; writing-mode: vertical-rl; transform: rotate(180deg); max-height: 58px; overflow: hidden; }
    .tear-phone { font-size: 10px; font-weight: 900; color: #0f172a; writing-mode: vertical-rl; transform: rotate(180deg); }
    .tear-brand { font-size: 7.5px; font-weight: 700; color: #64748b; writing-mode: vertical-rl; transform: rotate(180deg); }

    @media print {
      html, body { background: #fff !important; }
      .no-print { display: none !important; }
      .single-wrap, .two-up-grid { padding: 0 !important; margin: 0 auto !important; max-width: none !important; }
      .sheet { box-shadow: none !important; max-width: none !important; }
      .cut-divider span { background: #fff !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <div>
      <div class="toolbar-title">Vista previa de impresión · ${esc(payload.petName || 'Cartel Huellitas')}</div>
      <div class="toolbar-sub">${esc(layoutLabel)} · ${isInkSaver ? 'Modo Ahorro de Tinta (B/N)' : 'Modo Color de Impacto'}</div>
    </div>
    <div class="toolbar-actions">
      <button type="button" id="btn-print-poster" class="btn btn-primary">Imprimir / Guardar PDF</button>
      <button type="button" id="btn-close-poster" class="btn btn-secondary">Cerrar</button>
    </div>
  </div>
  ${bodyContent}
</body>
</html>`;
}
