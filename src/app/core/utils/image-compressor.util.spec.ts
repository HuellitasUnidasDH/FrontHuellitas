import {
  INVALID_IMAGE_ERROR_MESSAGE,
  MAX_RAW_IMAGE_BYTES,
  validateRasterImageFile,
} from './image-compressor.util';

describe('validateRasterImageFile', () => {
  it('accepts a valid JPEG image', () => {
    const file = new File(['abc'], 'foto.jpg', { type: 'image/jpeg' });
    expect(validateRasterImageFile(file)).toBeNull();
  });

  it('accepts a mobile raster photo with empty MIME type based on extension', () => {
    const file = new File(['abc'], 'IMG_20261228.JPG', { type: '' });
    expect(validateRasterImageFile(file)).toBeNull();
  });

  it('rejects SVG files with explicit MIME or empty MIME', () => {
    const svgMime = new File(['<svg></svg>'], 'icon.svg', { type: 'image/svg+xml' });
    const svgEmpty = new File(['<svg></svg>'], 'icon.svg', { type: '' });
    expect(validateRasterImageFile(svgMime)).toBe(INVALID_IMAGE_ERROR_MESSAGE);
    expect(validateRasterImageFile(svgEmpty)).toBe(INVALID_IMAGE_ERROR_MESSAGE);
  });

  it('rejects empty files and files over 15 MB', () => {
    const empty = new File([], 'foto.jpg', { type: 'image/jpeg' });
    const oversized = {
      name: 'grande.jpg',
      type: 'image/jpeg',
      size: MAX_RAW_IMAGE_BYTES + 1,
    } as File;
    expect(validateRasterImageFile(empty)).toBe(INVALID_IMAGE_ERROR_MESSAGE);
    expect(validateRasterImageFile(oversized)).toBe(INVALID_IMAGE_ERROR_MESSAGE);
  });
});
