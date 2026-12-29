export interface DisplayNameValidationResult {
  valid: boolean;
  reason?: string;
}

export type ValidationResult = DisplayNameValidationResult;

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

const PROFANITY_SINGLE_WORDS: readonly string[] = [
  'pinche',
  'pinches',
  'cabron',
  'cabrona',
  'cabrones',
  'cabronas',
  'pendejo',
  'pendeja',
  'pendejos',
  'pendejas',
  'pendejada',
  'chingar',
  'chinga',
  'chingado',
  'chingada',
  'chingados',
  'chingadas',
  'chingatumadre',
  'chingadera',
  'chingon',
  'verga',
  'vergas',
  'vergazo',
  'puto',
  'puta',
  'putos',
  'putas',
  'putiza',
  'putamadre',
  'mierda',
  'culero',
  'culera',
  'culeros',
  'culeras',
  'maricon',
  'marica',
  'joto',
  'jotos',
  'pito',
  'pitos',
  'mames',
  'mamon',
  'mamona',
  'mamada',
  'mamadas',
  'webon',
  'huevon',
  'guey',
  'wey',
  'ojete',
  'ojetes',
  'bastardo',
  'bastarda',
  'malparido',
  'malparida',
  'zorra',
  'zorras',
  'idiota',
  'idiotas',
  'imbecil',
  'imbeciles',
  'estupido',
  'estupida',
  'estupidos',
  'estupidas',
  'tarado',
  'tarada',
  'cagada',
  'cagar',
  'cojer',
  'carajo',
  'joder',
  'gilipollas',
  'fuck',
  'fucking',
  'shit',
  'bitch',
  'asshole',
  'motherfucker',
  'hdp',
  'hdtpm',
  'hdspm',
  'hdptm',
  'ptm',
  'ctm',
  'ctmre',
  'alv',
  'vtlv',
  'nmms',
  'wtf',
  'stfu',
  'gtfo',
  'chinguesumadre',
  'valemadres',
  'valemadrismo',
  'desmadre',
  'desmadroso',
  'desmadrosa',
  'desmadrar',
  'cagapalos',
  'chupapitos',
  'chupavergas',
  'chupamela',
  'mamamela',
  'pelamela',
  'pajero',
  'pajera',
  'pajeros',
  'pajeras',
  'punetas',
  'punetero',
  'punetera',
  'puneteros',
  'puneton',
  'cogelon',
  'cogelona',
  'cogedora',
  'prostituta',
  'prostituto',
  'prostitutas',
  'ramera',
  'rameras',
  'qliao',
  'culiao',
  'culiado',
  'culiada',
  'culiados',
  'conchatumadre',
  'conchetumadre',
  'boludo',
  'boluda',
  'pelotudo',
  'pelotuda',
  'sorete',
  'gonorrea',
  'hijueputa',
  'hijodeputa',
  'hijadeputa',
  'hijosdeputa',
  'malnacido',
  'malnacida',
  'desgraciado',
  'desgraciada',
  'naco',
  'naca',
  'nacos',
  'nacas',
  'soplapollas',
  'chingaquedito',
  'verguero',
  'verguiza',
];

const PROFANITY_STEM_PATTERNS: readonly RegExp[] = [
  /^(?:re|super|hiper|archi|ultra)?cabron[a-z]{0,12}$/,
  /^(?:a|re|super|hiper|ultra)?pendej[a-z]{0,12}$/,
  /^(?:re|super|hiper|a|en)?ching(?:a|o|u|e|i)[a-z]{0,14}$/,
  /^(?:re|super|hiper|ultra)?put(?:o|a|os|as|ito|ita|itos|itas|illo|illa|illos|illas|ote|ota|otes|otas|azo|azos|ada|adas|ear|eo|ea|ean|eando|eado|eada|ero|era|eros|eras|eria|erias|isimo|isima|isimos|isimas|sisimo|sisima|sisimos|sisimas|iza|izas|on|ona|ones|onas|amadre|madre)$/,
  /^(?:re|super|hiper|a)?verg(?:a|as|azo|azos|uiza|uizas|uero|ueros|udo|uda|udos|udas|on|ona|ones|onas|ita|itas|ota|otas|isima|isimo|isimas|isimos|uear|ueando)$/,
  /^(?:re|super|hiper)?pinch(?:e|es|isimo|isima|isimos|isimas|ito|ita|itos|itas|ote|ota|otes|otas)$/,
  /^(?:re|super|hiper)?culer[a-z]{0,10}$/,
  /^(?:re|super)?cul(?:o|os|ito|itos|ote|otes|on|ona|ones|onas|azo|azos|iado|iada|iados|iadas|iao|iaos|isimo|isima|isimos|isimas)$/,
  /^(?:re|super|hiper)?mierd[a-z]{0,10}$/,
  /^(?:re|super)?jot(?:o|os|ito|itos|on|ona|ones|onas|eria|erias|isimo|isimos|ear|eando)$/,
  /^(?:re|super)?maric(?:a|as|on|ona|ones|onas|oncito|oncita|oncitos|onada|onadas|onisimo|onisimos|onazo|onear)$/,
  /^(?:re|super)?ojet[a-z]{0,10}$/,
  /^(?:re|super)?mamon[a-z]{0,10}$/,
  /^(?:re|super)?mamad(?:a|as|ita|itas|ota|otas|isima|isimo)$/,
  /^mam(?:es|en|aste|andosela|amela|amelo)$/,
  /^co[gj](?:er|es|e|en|ia|ias|ian|io|ieron|imos|iendo|ido|ida|ete|ela|elo|elas|elos|erme|erte|erlo|erla|erlos|erlas|erselo|ersela|erselos|erselas|elon|elona|elones|edora|edor)$/,
  /^(?:re|super)?cag(?:ar|ada|adas|ado|ados|on|ona|ones|onas|adero|azon|apalos|uetear|isimo|isima)$/,
  /^pito(?:s|te|tes|cito|citos)$/,
  /^panoch[a-z]{0,8}$/,
  /^punet(?:a|as|ero|era|eros|eras|on|ona|azo|azos)$/,
  /^(?:re|super)?idiot(?:a|as|isimo|isima|isimos|isimas|ez|eces|izado)$/,
  /^(?:re|super)?imbecil[a-z]{0,10}$/,
  /^(?:re|super)?estupid(?:o|a|os|as|ez|eces|isimo|isima|isimos|isimas)$/,
  /^(?:re|super)?tarad(?:o|a|os|as|ito|ita|isimo|isima|isimos|isimas)$/,
  /^(?:re|super)?bastard(?:o|a|os|as|ito|ita|isimo|isima|isimos|isimas)$/,
  /^(?:re|super)?malparid(?:o|a|os|as|isimo|isima|isimos|isimas)$/,
  /^(?:re|super)?(?:huevon|webon)[a-z]{0,10}$/,
  /^(?:re|super)?(?:guey|wey)(?:es|cito|citos|ote|otes)?$/,
  /^(?:re|super)?zorr(?:a|as|ita|itas|ota|otas|isima|isimas)$/,
  /^(?:re|super)?naqu(?:isimo|isima|isimos|isimas|ito|ita|itos|itas)$/,
  /^fuck[a-z]{0,10}$/,
  /^shit[a-z]{0,8}$/,
  /^bitch[a-z]{0,8}$/,
  /^asshol[a-z]{0,6}$/,
];

const CENSORED_PROFANITY_PATTERNS: readonly RegExp[] = [
  /\b(?:p[*#x]t[oa]s?|c[*#x]br[o0]n[a-z]*|p[*#x]nd[e3]j[a-z]*|ch[*#x]ng[a-z]*|v[*#x]rg[a-z]*|m[*#x]erd[a-z]*|c[*#x]ler[a-z]*)\b/i,
];

const EMAIL_EMBEDDED_PROFANITY: readonly string[] = [
  'cabron',
  'pendej',
  'chinga',
  'chingo',
  'chingu',
  'mierda',
  'culero',
  'culera',
  'maricon',
  'putamadre',
  'putiza',
  'putisimo',
  'putisima',
  'hijodeputa',
  'hijodeperra',
  'verguiza',
  'ojete',
  'malparid',
  'motherfucker',
  'porno',
  'violador',
  'pedofilo',
];

const PROFANITY_PHRASES: readonly string[] = [
  'hijo de perra',
  'hija de perra',
  'hijo de puta',
  'hija de puta',
  'hijos de puta',
  'hijos de perra',
  'hijos de la chingada',
  'hijo de la chingada',
  'hija de la chingada',
  'hijos de la verga',
  'hijo de la verga',
  'hija de la verga',
  'hijos de la gran puta',
  'hijo de la gran puta',
  'su puta madre',
  'tu puta madre',
  'su reputa madre',
  'su reputisima madre',
  'tu reputisima madre',
  'a la chingada',
  'vete a la chingada',
  'me lleva la chingada',
  'me la pelas',
  'me la pela',
  'te vale verga',
  'les vale verga',
  'me vale verga',
  'valen verga',
  'a chingar a su madre',
  'chinga a tu madre',
  'chingue a su madre',
  'chinguen a su madre',
  'chinga tu madre',
  'chingue su madre',
  'vete a la verga',
  'a la verga',
  'vales verga',
  'vale verga',
  'no mames',
  'me vale madre',
  'vale madre',
  'puta madre',
  'tu madre',
  'se los va a coger',
  'te voy a coger',
  'me los voy a coger',
  'pinche viejo',
  'viejo cabron',
  'perro sarnoso',
  'maldito perro',
  'maldita perra',
  'ojala se muera',
  'ojala lo atropellen',
  'que se mueran',
  'matenlo',
  'matenla',
  'matenlos',
  'matenlas',
  'envenenenlo',
  'envenenenla',
  'envenenenlos',
  'pateenlo',
];

const INAPPROPRIATE_DISPLAY_NAME_WORDS: readonly string[] = [
  'vago',
  'vaga',
  'rata',
  'ratas',
  'basura',
  'escoria',
  'asqueroso',
  'asquerosa',
  'maldito',
  'maldita',
  'perra',
  'perras',
  'cerdo',
  'cerda',
  'puerca',
  'puerco',
  'tonto',
  'tonta',
  'baboso',
  'babosa',
  'lacra',
  'sicario',
  'narco',
  'violador',
  'asesino',
  'pedofilo',
  'hitler',
  'porn',
  'porno',
  'xxx',
  'sexo',
  'anonimo',
  'anonymous',
  'troll',
  'hack',
  'hacker',
  'estafa',
  'estafador',
];

const RESERVED_ADMIN_NAME_PATTERNS: readonly RegExp[] = [
  /\badmin\b/i,
  /\badministrador(?:a)?\b/i,
  /\bmoderador(?:a)?\b/i,
  /\bsoporte\s+oficial\b/i,
  /\bhuellitas\s+oficial\b/i,
  /\bstaff\s+huellitas\b/i,
];

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function replaceLeet(value: string): string {
  return value.replace(/[013457@$!]/g, (ch) => LEET_MAP[ch] ?? ch);
}

function collapseRepeats(value: string): string {
  return value.replace(/([a-z])\1{2,}/g, '$1').replace(/([a-z])\1+/g, '$1');
}

function normalizeForMatch(raw: string): string {
  return replaceLeet(stripAccents(raw.toLowerCase()))
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseSpacedSingleLetters(raw: string): string {
  const replaced = replaceLeet(stripAccents(raw.toLowerCase())).replace(
    /[^a-z\s._\-*]/g,
    ' ',
  );
  const dePunctuated = replaced
    .replace(/\b(?:[a-z][._\-*]+){2,}[a-z]\b/g, (m) => m.replace(/[._\-*]+/g, ''))
    .replace(/[._\-*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return dePunctuated.replace(/\b(?:[a-z]\s+){3,}[a-z]\b/g, (m) =>
    m.replace(/\s+/g, ''),
  );
}

const SINGLE_WORD_SET = new Set(PROFANITY_SINGLE_WORDS);
const SINGLE_WORD_COLLAPSED_SET = new Set(PROFANITY_SINGLE_WORDS.map(collapseRepeats));
const NAME_EXTRA_WORD_SET = new Set(INAPPROPRIATE_DISPLAY_NAME_WORDS);
const NAME_EXTRA_COLLAPSED_SET = new Set(
  INAPPROPRIATE_DISPLAY_NAME_WORDS.map(collapseRepeats),
);
const NORMALIZED_PHRASES = PROFANITY_PHRASES.map(normalizeForMatch);

function matchesStemPattern(token: string): boolean {
  return PROFANITY_STEM_PATTERNS.some((re) => re.test(token));
}

export function findProfanityMatch(text?: string | null): string | null {
  if (!text || typeof text !== 'string') return null;

  const rawLower = text.toLowerCase();
  if (/\bcoño\b/i.test(rawLower)) {
    return 'coño';
  }

  const rawNoAccents = stripAccents(rawLower);
  for (const pattern of CENSORED_PROFANITY_PATTERNS) {
    const censoredMatch = rawNoAccents.match(pattern);
    if (censoredMatch) {
      return censoredMatch[0];
    }
  }

  const normalized = normalizeForMatch(text);
  const deobfuscated = collapseSpacedSingleLetters(text);

  for (const phrase of NORMALIZED_PHRASES) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(normalized) || re.test(deobfuscated)) {
      return phrase;
    }
  }

  const tokens = `${normalized} ${deobfuscated}`.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (SINGLE_WORD_SET.has(token) || matchesStemPattern(token)) return token;
    const collapsed = collapseRepeats(token);
    if (
      collapsed.length >= 4 &&
      (SINGLE_WORD_COLLAPSED_SET.has(collapsed) || matchesStemPattern(collapsed))
    ) {
      return collapsed;
    }
  }

  return null;
}

export function validateEmailModeration(
  rawEmail?: string | null,
): DisplayNameValidationResult {
  const localPart = (rawEmail || '').trim().toLowerCase().split('@')[0] || '';
  if (!localPart) {
    return { valid: true };
  }

  const deSeparated = localPart.replace(/[0-9._\-+]+/g, ' ');
  const leetSeparated = replaceLeet(stripAccents(localPart)).replace(
    /[._\-+]+/g,
    ' ',
  );
  const alphaOnly = replaceLeet(stripAccents(localPart)).replace(/[^a-z]/g, '');

  const hasMatch =
    Boolean(findProfanityMatch(localPart)) ||
    Boolean(findProfanityMatch(deSeparated)) ||
    Boolean(findProfanityMatch(leetSeparated)) ||
    EMAIL_EMBEDDED_PROFANITY.some((stem) => alphaOnly.includes(stem));

  if (hasMatch) {
    return {
      valid: false,
      reason:
        'El correo electrónico contiene lenguaje ofensivo o inapropiado no permitido en Huellitas.',
    };
  }

  return { valid: true };
}

export function validatePhoneNumber(
  rawPhone?: string | null,
  options?: { required?: boolean },
): DisplayNameValidationResult {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) {
    return options?.required
      ? {
          valid: false,
          reason: 'El teléfono celular de 10 dígitos es obligatorio.',
        }
      : { valid: true };
  }

  if (digits.length !== 10) {
    return {
      valid: false,
      reason: 'El teléfono debe contener exactamente 10 dígitos numéricos.',
    };
  }

  if (/^(\d)\1{9}$/.test(digits)) {
    return {
      valid: false,
      reason:
        'Ingresa un número telefónico válido (no puede tener los 10 dígitos iguales).',
    };
  }

  if (
    ['0123456789', '1234567890', '9876543210', '0987654321'].includes(digits)
  ) {
    return {
      valid: false,
      reason:
        'Ingresa un número telefónico real, no una secuencia numérica completa.',
    };
  }

  if (digits[0] === '0' || digits[0] === '1') {
    return {
      valid: false,
      reason:
        'En México ningún número de 10 dígitos inicia con 0 o 1 (usa tu LADA, ej. 4181234567).',
    };
  }

  return { valid: true };
}

export function validateDisplayName(
  rawName?: string | null,
  options?: { allowAdminLabel?: boolean },
): DisplayNameValidationResult {
  const clean = (rawName || '').trim().replace(/\s+/g, ' ');
  if (clean.length < 3) {
    return { valid: false, reason: 'El nombre completo debe tener al menos 3 caracteres.' };
  }
  if (clean.length > 100) {
    return { valid: false, reason: 'El nombre completo no puede exceder 100 caracteres.' };
  }
  if (!/[a-záéíóúüñ]/i.test(clean)) {
    return { valid: false, reason: 'El nombre debe contener letras válidas.' };
  }
  if (/https?:\/\/|www\.|@/i.test(clean)) {
    return { valid: false, reason: 'El nombre no puede incluir enlaces web ni correos electrónicos.' };
  }
  if (/([a-zñáéíóúü])\1{4,}/i.test(clean)) {
    return { valid: false, reason: 'Ingresa un nombre real sin caracteres repetidos en exceso.' };
  }

  if (findProfanityMatch(clean)) {
    return {
      valid: false,
      reason: 'El nombre ingresado contiene lenguaje ofensivo o inapropiado no permitido en Huellitas.',
    };
  }

  const tokens = `${normalizeForMatch(clean)} ${collapseSpacedSingleLetters(clean)}`
    .split(/\s+/)
    .filter(Boolean);
  for (const token of tokens) {
    if (NAME_EXTRA_WORD_SET.has(token)) {
      return {
        valid: false,
        reason: 'El nombre ingresado contiene términos inapropiados. Por favor usa tu nombre real o el de tu refugio.',
      };
    }
    const collapsed = collapseRepeats(token);
    if (collapsed.length >= 4 && NAME_EXTRA_COLLAPSED_SET.has(collapsed)) {
      return {
        valid: false,
        reason: 'El nombre ingresado contiene términos inapropiados. Por favor usa tu nombre real o el de tu refugio.',
      };
    }
  }

  if (!options?.allowAdminLabel) {
    const plainNoAccents = stripAccents(clean.toLowerCase());
    for (const pattern of RESERVED_ADMIN_NAME_PATTERNS) {
      if (pattern.test(plainNoAccents)) {
        return {
          valid: false,
          reason: 'Ese nombre está reservado para el equipo oficial de administración o moderación.',
        };
      }
    }
  }

  return { valid: true };
}
