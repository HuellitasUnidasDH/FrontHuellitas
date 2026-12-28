/**
 * Client-Side Smart Image Compressor & Scaler
 * Prevents GPU saturation and mobile freezing by resizing massive camera photos (4000x3000px, 15MB)
 * down to optimal web resolution (max 1600px, ~200-350KB) before previewing or uploading.
 */
export const ALLOWED_RASTER_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_RASTER_EXTENSIONS_REGEX = /\.(?:jpe?g|png|webp|gif)$/i;

export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024;

export const INVALID_IMAGE_ERROR_MESSAGE =
  'Formato o tamaño de imagen no permitido. Usa JPG, PNG, WEBP o GIF de máximo 15 MB.';

export function validateRasterImageFile(file: File): string | null {
  if (!file || file.size <= 0 || file.size > MAX_RAW_IMAGE_BYTES) {
    return INVALID_IMAGE_ERROR_MESSAGE;
  }
  const mime = (file.type || '').trim().toLowerCase();
  if (mime) {
    return ALLOWED_RASTER_IMAGE_TYPES.has(mime)
      ? null
      : INVALID_IMAGE_ERROR_MESSAGE;
  }
  const name = (file.name || '').trim();
  return ALLOWED_RASTER_EXTENSIONS_REGEX.test(name)
    ? null
    : INVALID_IMAGE_ERROR_MESSAGE;
}

export async function compressAndResizeImage(
  file: File,
  maxWidth = 1600,
  maxHeight = 1600,
  quality = 0.82,
): Promise<{ file: File; objectUrl: string }> {
  const validationError = validateRasterImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  return new Promise((resolve) => {
    // Preserve animated GIFs without re-encoding them into static frames.
    if (file.type.toLowerCase() === 'image/gif') {
      resolve({ file, objectUrl: URL.createObjectURL(file) });
      return;
    }

    const img = new Image();
    const tempUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(tempUrl);

      let { width, height } = img;

      // Calculate proportional dimensions
      if (width > maxWidth || height > maxHeight) {
        if (width / maxWidth > height / maxHeight) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        } else {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        const fallbackUrl = URL.createObjectURL(file);
        resolve({ file, objectUrl: fallbackUrl });
        return;
      }

      // Smooth downsampling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      const outputFormat = 'image/jpeg';
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            const fallbackUrl = URL.createObjectURL(file);
            resolve({ file, objectUrl: fallbackUrl });
            return;
          }

          const newFileName = file.name.replace(/\.[^.]+$/, '.jpg');
          const compressedFile = new File([blob], newFileName, {
            type: outputFormat,
            lastModified: Date.now(),
          });

          const finalObjectUrl = URL.createObjectURL(blob);
          resolve({ file: compressedFile, objectUrl: finalObjectUrl });
        },
        outputFormat,
        quality,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(tempUrl);
      const fallbackUrl = URL.createObjectURL(file);
      resolve({ file, objectUrl: fallbackUrl });
    };

    img.src = tempUrl;
  });
}
