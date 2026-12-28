import {
  buildFacebookShareUrl,
  buildWhatsAppUrl,
  decodeJwtClaims,
  escapeHtml,
  formatActorRoleLabel,
  formatExactDateTime,
  formatMessageDateDivider,
  formatPetEnergyLabel,
  formatPetGenderLabel,
  formatPetSizeLabel,
  formatRelativeTimeShort,
  getMaxPhotosForRole,
  getMessageDayKey,
  hasMinimumLevel1Verification,
  isApiRequestUrl,
  isPrivilegedRescuerRole,
  normalizeSearchText,
  sanitizeBase64RasterDataUrl,
  sanitizeCsvCell,
  sanitizeHttpUrl,
  sanitizeImageSrc,
  sanitizeInternalPath,
  sanitizeTelHref,
} from './app-helpers.util';

describe('app-helpers.util', () => {
  describe('isApiRequestUrl', () => {
    it('matches configured API base URL and relative /api/v1 paths only', () => {
      const apiBase = 'https://backhuellitas.onrender.com/api/v1';
      expect(isApiRequestUrl(`${apiBase}/pets/public`, apiBase)).toBe(true);
      expect(isApiRequestUrl(`${apiBase}?page=1`, apiBase)).toBe(true);
      expect(isApiRequestUrl('/api/v1/users/me', apiBase)).toBe(true);

      expect(
        isApiRequestUrl('https://evil.example.com/api/v1/steal-token', apiBase),
      ).toBe(false);
      expect(isApiRequestUrl('https://backhuellitas.onrender.com.evil.com/api/v1', apiBase)).toBe(
        false,
      );
    });
  });

  describe('sanitizeInternalPath', () => {
    it('allows single-slash in-app paths and blocks open redirects', () => {
      expect(sanitizeInternalPath('/adopciones/123?tab=info')).toBe(
        '/adopciones/123?tab=info',
      );
      expect(sanitizeInternalPath('//evil.com')).toBe('/');
      expect(sanitizeInternalPath('/\\evil.com')).toBe('/');
      expect(sanitizeInternalPath('https://evil.com')).toBe('/');
      expect(sanitizeInternalPath('javascript:alert(1)')).toBe('/');
    });
  });

  describe('sanitizeHttpUrl & sanitizeImageSrc & sanitizeBase64RasterDataUrl', () => {
    it('blocks dangerous javascript: and SVG data URLs while keeping safe raster/HTTP(S)/blob URLs', () => {
      expect(sanitizeHttpUrl('https://huellitas-sand.vercel.app/adopciones')).toBe(
        'https://huellitas-sand.vercel.app/adopciones',
      );
      expect(sanitizeHttpUrl('javascript:alert(1)')).toBeNull();
      expect(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();

      expect(sanitizeImageSrc('https://cdn.example.com/pet.jpg')).toBe(
        'https://cdn.example.com/pet.jpg',
      );
      expect(sanitizeImageSrc('blob:https://huellitas-sand.vercel.app/abc')).toBe(
        'blob:https://huellitas-sand.vercel.app/abc',
      );
      expect(sanitizeImageSrc('data:image/png;base64,iVBORw0KGgo=')).toBe(
        'data:image/png;base64,iVBORw0KGgo=',
      );
      expect(
        sanitizeImageSrc('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+'),
      ).toBeNull();
      expect(
        sanitizeBase64RasterDataUrl('data:image/svg+xml;base64,PHN2Zy8+'),
      ).toBeNull();
    });
  });

  describe('escapeHtml & sanitizeCsvCell', () => {
    it('escapes HTML entities and neutralizes spreadsheet formula prefixes', () => {
      expect(escapeHtml('<script>"alert"</script>')).toBe(
        '&lt;script&gt;&quot;alert&quot;&lt;/script&gt;',
      );
      expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
      expect(sanitizeCsvCell(' +SUM(1,2)')).toBe('"\' +SUM(1,2)"');
      expect(sanitizeCsvCell('Luna "La Güera"')).toBe('"Luna ""La Güera"""');
    });
  });

  describe('buildWhatsAppUrl & buildFacebookShareUrl & formatters', () => {
    it('normalizes 10-digit Mexican numbers without duplicating country code 52', () => {
      expect(buildWhatsAppUrl('4181234567', 'Hola')).toBe(
        'https://wa.me/524181234567?text=Hola',
      );
      expect(buildWhatsAppUrl('+52 418 123 4567', 'Hola')).toBe(
        'https://wa.me/524181234567?text=Hola',
      );
      expect(buildWhatsAppUrl(undefined, 'Compartir')).toBe(
        'https://wa.me/?text=Compartir',
      );
    });

    it('builds safe Facebook share URL and maps role/date formats cleanly', () => {
      const share = buildFacebookShareUrl('https://huellitas-sand.vercel.app/adopciones/1', 'Adopt');
      expect(share).toContain('https://www.facebook.com/sharer/sharer.php?');
      expect(share).toContain('u=https%3A%2F%2Fhuellitas-sand.vercel.app%2Fadopciones%2F1');
      expect(formatActorRoleLabel('RESCATISTA_VERIFICADO')).toBe('Rescatista Verificado');
      expect(formatActorRoleLabel('UNKNOWN', 'Comunidad DH')).toBe('Comunidad DH');
      expect(formatExactDateTime('2026-11-14T18:00:00Z')).toContain('2026');
    });
  });

  describe('chat date dividers & pet label formatters', () => {
    it('computes calendar day keys and formats Hoy, Ayer and explicit dates', () => {
      const ref = new Date(2026, 10, 14, 15, 30, 0);
      const todayIso = new Date(2026, 10, 14, 9, 5, 0).toISOString();
      const yesterdayIso = new Date(2026, 10, 13, 21, 0, 0).toISOString();
      const olderSameYearIso = new Date(2026, 9, 2, 12, 0, 0).toISOString();
      const lastYearIso = new Date(2025, 11, 20, 12, 0, 0).toISOString();

      expect(getMessageDayKey(todayIso)).toBe('2026-11-14');
      expect(getMessageDayKey('invalid')).toBe('');
      expect(formatMessageDateDivider(todayIso, ref)).toBe('Hoy');
      expect(formatMessageDateDivider(yesterdayIso, ref)).toBe('Ayer');
      expect(formatMessageDateDivider(olderSameYearIso, ref)).toContain('2');
      expect(formatMessageDateDivider(lastYearIso, ref)).toContain('2025');
      expect(formatMessageDateDivider(null, ref)).toBe('');
    });

    it('formats pet gender, size and energy cleanly without fabricating defaults', () => {
      expect(formatPetGenderLabel('FEMALE')).toBe('Hembra');
      expect(formatPetGenderLabel('MALE')).toBe('Macho');
      expect(formatPetGenderLabel('UNKNOWN')).toBe('Desconocido');
      expect(formatPetGenderLabel(null)).toBe('No especificado');
      expect(formatPetSizeLabel('CHICO')).toBe('Chico');
      expect(formatPetSizeLabel(undefined)).toBe('No especificado');
      expect(formatPetEnergyLabel('ALTO')).toBe('Alto · Activo');
      expect(formatPetEnergyLabel('')).toBe('No especificado');
    });
  });

  describe('security, role, phone, relative time & JWT helpers', () => {
    it('normalizes accented search text cleanly', () => {
      expect(normalizeSearchText('  Perro Cariñoso · La Cañada ')).toBe(
        'perro carinoso · la canada',
      );
      expect(normalizeSearchText(null)).toBe('');
    });

    it('evaluates privileged roles, photo quotas, and Level 1 verification', () => {
      expect(isPrivilegedRescuerRole('ADMIN')).toBe(true);
      expect(isPrivilegedRescuerRole('RESCATISTA_VERIFICADO')).toBe(true);
      expect(isPrivilegedRescuerRole('ALBERGUE')).toBe(true);
      expect(isPrivilegedRescuerRole('USUARIO_GENERAL')).toBe(false);

      expect(getMaxPhotosForRole('ADMIN')).toBe(6);
      expect(getMaxPhotosForRole('CLINICA_ALIADA')).toBe(6);
      expect(getMaxPhotosForRole('USUARIO_GENERAL')).toBe(3);

      expect(hasMinimumLevel1Verification({ role: 'ALBERGUE' })).toBe(true);
      expect(hasMinimumLevel1Verification({ phone: '418-123-4567' })).toBe(true);
      expect(hasMinimumLevel1Verification({ phone: '12345' })).toBe(false);
      expect(hasMinimumLevel1Verification(null)).toBe(false);
    });

    it('sanitizes tel: links and rejects malicious schemes', () => {
      expect(sanitizeTelHref('+52 (418) 123-4567')).toBe('tel:+524181234567');
      expect(sanitizeTelHref('4181234567')).toBe('tel:4181234567');
      expect(sanitizeTelHref('javascript:alert(1)')).toBe('');
      expect(sanitizeTelHref('123')).toBe('');
    });

    it('formats compact and verbose relative timestamps', () => {
      const base = new Date('2026-12-28T18:00:00Z').getTime();
      expect(formatRelativeTimeShort('2026-12-28T17:59:30Z', 'compact', base)).toBe('Ahora');
      expect(formatRelativeTimeShort('2026-12-28T17:59:30Z', 'verbose', base)).toBe('Justo ahora');
      expect(formatRelativeTimeShort('2026-12-28T17:50:00Z', 'compact', base)).toBe('10m');
      expect(formatRelativeTimeShort('2026-12-28T17:50:00Z', 'verbose', base)).toBe('Hace 10 min');
      expect(formatRelativeTimeShort('2026-12-27T17:00:00Z', 'verbose', base)).toBe('Ayer');
    });

    it('decodes valid JWT claims safely and rejects malformed tokens', () => {
      const encode = (obj: object) =>
        btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const token = `${encode({ alg: 'HS256' })}.${encode({ sub: 'u-123', role: 'ADMIN', exp: 1999999999 })}.sig`;
      expect(decodeJwtClaims(token)).toEqual({ sub: 'u-123', role: 'ADMIN', exp: 1999999999 });
      expect(decodeJwtClaims('not-a-jwt')).toBeNull();
      expect(decodeJwtClaims(null)).toBeNull();
    });
  });
});
