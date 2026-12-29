export interface DisplayNameValidationResult {
  valid: boolean;
  reason?: string;
}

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
];

const PROFANITY_PHRASES: readonly string[] = [
  'hijo de perra',
  'hija de perra',
  'hijo de puta',
  'hija de puta',
  'hijos de puta',
  'hijos de perra',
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
  'pinche viejo',
  'viejo cabron',
  'perro sarnoso',
  'maldito perro',
  'maldita perra',
  'ojala se muera',
  'ojala lo atropellen',
  'matenlo',
  'matenla',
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

export function findProfanityMatch(text?: string | null): string | null {
  if (!text || typeof text !== 'string') return null;

  if (/\bcoño\b/i.test(text.toLowerCase())) {
    return 'coño';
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
    if (SINGLE_WORD_SET.has(token)) return token;
    const collapsed = collapseRepeats(token);
    if (collapsed.length >= 4 && SINGLE_WORD_COLLAPSED_SET.has(collapsed)) {
      return collapsed;
    }
  }

  return null;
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
