import { findProfanityMatch, validateDisplayName } from './content-moderation.util';

describe('content-moderation.util (frontend)', () => {
  it('blocks offensive display names and evasive profanity', () => {
    expect(validateDisplayName('El pinche viejo cabrón y vago').valid).toBe(false);
    expect(findProfanityMatch('p.i.n.c.h.e c4br0n')).not.toBeNull();
    expect(validateDisplayName('Moderador Oficial').valid).toBe(false);
  });

  it('allows normal names and legitimate pet descriptions', () => {
    expect(validateDisplayName('María José Hernández').valid).toBe(true);
    expect(findProfanityMatch('Perra mestiza negra con cola corta cerca del hospital')).toBeNull();
  });
});
