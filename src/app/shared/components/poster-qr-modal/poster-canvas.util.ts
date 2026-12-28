import {
  PosterPngFormat,
  PosterQrPayload,
  PosterRenderOptions,
  PosterTheme,
} from './poster-qr.models';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawFittedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fit: 'cover' | 'contain',
): void {
  const imgRatio = img.width / img.height;
  const boxRatio = dw / dh;

  if (fit === 'contain') {
    let rw = dw;
    let rh = dh;
    if (imgRatio > boxRatio) {
      rh = dw / imgRatio;
    } else {
      rw = dh * imgRatio;
    }
    const rx = dx + (dw - rw) / 2;
    const ry = dy + (dh - rh) / 2;
    ctx.drawImage(img, rx, ry, rw, rh);
    return;
  }

  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(trimmed + '…').width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed + '…';
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    lines[maxLines - 1] = truncateCanvasText(ctx, lines[maxLines - 1], maxWidth);
  }
  return lines;
}

function decodeHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadImageForCanvas(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  if (src.startsWith('data:') || src.startsWith('blob:')) {
    return decodeHtmlImage(src);
  }
  try {
    const response = await fetch(src, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      return await decodeHtmlImage(objUrl);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

/**
 * Renders the poster in high resolution for social media sharing:
 * - POSTER_HD: 1080×1520 px (feed/print friendly)
 * - STORY_9_16: 1080×1920 px (WhatsApp/Instagram/Facebook Stories)
 */
export async function renderPosterToPngBlob(
  payload: PosterQrPayload,
  theme: PosterTheme,
  options: PosterRenderOptions,
  format: PosterPngFormat,
): Promise<Blob> {
  const isStory = format === 'STORY_9_16';
  const isInkSaver = options.colorMode === 'INK_SAVER';
  const width = 1080;
  const height = isStory ? 1920 : 1520;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // 1. Header Banner
  const headerH = isStory ? 230 : 188;
  if (isInkSaver) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, headerH);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, headerH - 8, width, 8);
  } else {
    const headerGrad = ctx.createLinearGradient(0, 0, width, headerH);
    headerGrad.addColorStop(0, theme.accentHex);
    headerGrad.addColorStop(1, theme.accentDarkHex);
    ctx.fillStyle = headerGrad;
    ctx.fillRect(0, 0, width, headerH);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = isInkSaver ? '#000000' : '#ffffff';
  ctx.font = `900 ${isStory ? 84 : 72}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillText(theme.bannerLabel.toUpperCase(), width / 2, isStory ? 124 : 102);

  ctx.font = `700 ${isStory ? 28 : 24}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillStyle = isInkSaver ? '#111827' : 'rgba(255,255,255,0.92)';
  ctx.fillText(
    `${theme.subtitleLabel.toUpperCase()} · ${(payload.city || 'Dolores Hidalgo, Gto.').toUpperCase()}`,
    width / 2,
    isStory ? 178 : 152,
  );

  // 2. Location Strip
  const locY = headerH;
  const locH = isStory ? 122 : 102;
  ctx.fillStyle = isInkSaver ? '#f8fafc' : '#0f172a';
  ctx.fillRect(0, locY, width, locH);
  if (isInkSaver) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, locY + locH - 4, width, 4);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = isInkSaver ? '#000000' : '#34d399';
  ctx.font = '800 22px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('UBICACIÓN / COLONIA:', 56, locY + 40);

  ctx.fillStyle = isInkSaver ? '#000000' : '#ffffff';
  ctx.font = '800 30px system-ui, -apple-system, Segoe UI, sans-serif';
  const locLine = [payload.coloniaName || 'Dolores Hidalgo', payload.locationDetail]
    .filter(Boolean)
    .join(' · ');
  ctx.fillText(truncateCanvasText(ctx, locLine, 968), 56, locY + (isStory ? 90 : 80));

  // 3. Pet Photo Frame
  const photoX = 56;
  const photoY = locY + locH + 34;
  const photoW = 968;
  const photoH = isStory ? 810 : 580;

  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 24);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();

  if (options.selectedPhotoUrl) {
    const img = await loadImageForCanvas(options.selectedPhotoUrl);
    if (img) {
      ctx.save();
      drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 24);
      ctx.clip();
      drawFittedImage(ctx, img, photoX, photoY, photoW, photoH, options.photoFit);
      ctx.restore();
    }
  }

  drawRoundedRect(ctx, photoX, photoY, photoW, photoH, 24);
  ctx.strokeStyle = isInkSaver ? '#000000' : '#cbd5e1';
  ctx.lineWidth = isInkSaver ? 4 : 2;
  ctx.stroke();

  if (options.showReward && payload.rewardOffered) {
    const rewardText = `SE OFRECE RECOMPENSA${payload.rewardDetails ? ': ' + payload.rewardDetails : ''}`.toUpperCase();
    ctx.fillStyle = isInkSaver ? '#000000' : '#facc15';
    drawRoundedRect(ctx, photoX + 20, photoY + photoH - 72, photoW - 40, 52, 14);
    ctx.fill();
    ctx.fillStyle = isInkSaver ? '#ffffff' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = '900 24px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(
      truncateCanvasText(ctx, rewardText, photoW - 80),
      width / 2,
      photoY + photoH - 38,
    );
  }

  // 4. Title, Metadata & Description
  let cursorY = photoY + photoH + (isStory ? 72 : 58);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = `900 ${isStory ? 56 : 48}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillText(
    truncateCanvasText(ctx, payload.petName || 'Peludito Comunitario', 968),
    56,
    cursorY,
  );
  cursorY += 44;

  const metaLine = [options.metaSummary, options.formattedDate]
    .filter(Boolean)
    .join(' · ');
  if (metaLine) {
    ctx.fillStyle = isInkSaver ? '#111827' : '#475569';
    ctx.font = '700 26px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, metaLine, 968), 56, cursorY);
    cursorY += 42;
  }

  ctx.fillStyle = isInkSaver ? '#000000' : '#334155';
  ctx.font = '500 26px system-ui, -apple-system, Segoe UI, sans-serif';
  const descLines = wrapTextLines(ctx, payload.description || '', 968, isStory ? 4 : 3);
  for (const line of descLines) {
    ctx.fillText(line, 56, cursorY);
    cursorY += 35;
  }

  if (options.customNote.trim()) {
    cursorY += 12;
    ctx.fillStyle = isInkSaver ? '#ffffff' : theme.softBgHex;
    drawRoundedRect(ctx, 56, cursorY - 26, 968, 50, 12);
    ctx.fill();
    ctx.strokeStyle = isInkSaver ? '#000000' : theme.accentHex;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 23px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(truncateCanvasText(ctx, options.customNote.trim(), 930), 74, cursorY + 7);
  }

  // 5. QR & Contact Dock at Bottom
  const footerY = height - 295;
  ctx.strokeStyle = isInkSaver ? '#000000' : '#cbd5e1';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(56, footerY - 22);
  ctx.lineTo(width - 56, footerY - 22);
  ctx.stroke();
  ctx.setLineDash([]);

  if (options.qrDataUrl) {
    const qrImg = await loadImageForCanvas(options.qrDataUrl);
    if (qrImg) {
      drawRoundedRect(ctx, 56, footerY, 240, 240, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = isInkSaver ? '#000000' : '#cbd5e1';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.drawImage(qrImg, 68, footerY + 12, 216, 216);
    }
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 28px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('ESCANEA EL CÓDIGO QR', 324, footerY + 42);

  ctx.fillStyle = isInkSaver ? '#000000' : '#475569';
  ctx.font = '600 22px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(
    payload.hasMapPin
      ? 'Ve fotos, mapa con pin exacto y reporta avistamientos'
      : 'Ve fotos, colonia, actualizaciones y reporta avistamientos',
    324,
    footerY + 82,
  );
  ctx.fillText('al instante desde tu celular:', 324, footerY + 112);

  if (options.includePhone && options.formattedPhone) {
    ctx.fillStyle = isInkSaver ? '#000000' : '#0f172a';
    drawRoundedRect(ctx, 324, footerY + 138, 460, 62, 16);
    ctx.fill();
    ctx.fillStyle = isInkSaver ? '#e2e8f0' : '#34d399';
    ctx.font = '800 20px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText('TEL / WHATSAPP:', 348, footerY + 176);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(options.formattedPhone, 534, footerY + 177);
  } else {
    ctx.fillStyle = isInkSaver ? '#ffffff' : '#ecfdf5';
    drawRoundedRect(ctx, 324, footerY + 138, 660, 56, 14);
    ctx.fill();
    ctx.strokeStyle = isInkSaver ? '#000000' : '#6ee7b7';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = isInkSaver ? '#000000' : '#065f46';
    ctx.font = '800 22px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(
      `Contacto directo y seguro en ${payload.brandName || 'Huellitas'} vía QR`,
      346,
      footerY + 174,
    );
  }

  ctx.fillStyle = isInkSaver ? '#334155' : '#94a3b8';
  ctx.font = '600 18px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(truncateCanvasText(ctx, payload.directUrl, 690), 324, footerY + 234);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo generar la imagen PNG'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1,
    );
  });
}
