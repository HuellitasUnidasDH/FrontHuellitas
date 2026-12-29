import {
  findProfanityMatch,
  validateDisplayName,
  validateEmailModeration,
  validatePhoneNumber,
} from './content-moderation.util';

describe('content-moderation.util (frontend)', () => {
  it('blocks offensive display names, morphological evasions, and evasive profanity', () => {
    expect(validateDisplayName('El pinche viejo cabrón y vago').valid).toBe(false);
    expect(validateDisplayName('cabroncito').valid).toBe(false);
    expect(findProfanityMatch('p.i.n.c.h.e c4br0n')).not.toBeNull();
    expect(validateDisplayName('Moderador Oficial').valid).toBe(false);

    expect(
      findProfanityMatch(
        'hijos de la chingadatida s elos va a coger su reputisima madre cabronsisimos pendejisimos putisimos',
      ),
    ).not.toBeNull();

    for (const term of [
      'chingadatida',
      'coger',
      'reputisima',
      'cabronsisimos',
      'pendejisimos',
      'putisimos',
      'cabroncito',
      'p*to',
      'hdtpm',
      'alv',
    ]) {
      expect(findProfanityMatch(term)).not.toBeNull();
    }
  });

  it('blocks offensive emails while allowing legitimate ones', () => {
    expect(validateEmailModeration('cabron@gmail.com').valid).toBe(false);
    expect(validateEmailModeration('elcabron99@hotmail.com').valid).toBe(false);
    expect(validateEmailModeration('p3nd3j0_mx@gmail.com').valid).toBe(false);

    expect(validateEmailModeration('maria.garcia@gmail.com').valid).toBe(true);
    expect(validateEmailModeration('contacto@alberguehuellitas.org').valid).toBe(true);
    expect(validateEmailModeration('carlos.computacion@hotmail.com').valid).toBe(true);
    expect(validateEmailModeration('reputacion.legal@gmail.com').valid).toBe(true);
  });

  it('validates Mexican 10-digit phone numbers without false positives', () => {
    for (const fake of [
      '1111111111',
      '0000000000',
      '9999999999',
      '1234567890',
      '0123456789',
      '9876543210',
      '0441234567',
      '1551234567',
    ]) {
      expect(validatePhoneNumber(fake, { required: true }).valid).toBe(false);
    }

    for (const valid of [
      '4181234567',
      '4180000001',
      '5512345678',
      '3312345678',
      '4779876543',
      '418-123-4567',
    ]) {
      expect(validatePhoneNumber(valid, { required: true }).valid).toBe(true);
    }
  });

  it('allows normal names and legitimate pet descriptions without false positives', () => {
    expect(validateDisplayName('María José Hernández').valid).toBe(true);
    for (const cleanText of [
      'recoger',
      'acoger',
      'escoger',
      'encoger',
      'perrito cojo',
      'perrita coja',
      'camina cojeando',
      'pata amputada',
      'reputación',
      'computadora',
      'diputado',
      'vergüenza',
      'albergue',
      'pitbull',
      'hospital',
      'vehículo',
      'perra mestiza',
      'zorrito',
      'cono isabelino',
      'pájaro herido',
      'Perra mestiza negra con cola corta cerca del hospital',
    ]) {
      expect(findProfanityMatch(cleanText)).toBeNull();
    }
  });
});
