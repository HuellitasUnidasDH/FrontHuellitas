export type PosterQrCategory =
  | 'SE_BUSCA'
  | 'EXTRAVIADA'
  | 'ANIMAL_HERIDO'
  | 'EN_RESGUARDO'
  | 'ENCONTRADA_EN_CALLE'
  | 'EN_ADOPCION'
  | 'CAMPANA_COMUNITARIA';

export type PosterColorMode = 'COLOR' | 'INK_SAVER';
export type PosterPrintLayout = 'SINGLE_FULL' | 'SINGLE_TEAROFF' | 'TWO_UP_HALF';
export type PosterPngFormat = 'POSTER_HD' | 'STORY_9_16';
export type PosterPhotoFit = 'cover' | 'contain';

export interface PosterQrPayload {
  id: string;
  category: PosterQrCategory;
  petName: string;
  species?: string;
  gender?: string;
  approxAge?: string;
  coloniaName?: string;
  locationDetail?: string;
  description: string;
  photoUrl?: string;
  photos?: string[];
  incidentDate?: string;
  hasMapPin?: boolean;
  contactPhone?: string;
  rewardOffered?: boolean;
  rewardDetails?: string;
  directUrl: string;
  city?: string;
  brandName?: string;
}

export interface PosterTheme {
  bannerLabel: string;
  subtitleLabel: string;
  shortLabel: string;
  accentHex: string;
  accentDarkHex: string;
  softBgHex: string;
  badgeBgClass: string;
  headerGradientClass: string;
  borderClass: string;
}

export interface PosterRenderOptions {
  colorMode: PosterColorMode;
  printLayout: PosterPrintLayout;
  photoFit: PosterPhotoFit;
  selectedPhotoUrl: string;
  includePhone: boolean;
  showReward: boolean;
  customNote: string;
  qrDataUrl: string;
  formattedPhone: string;
  metaSummary: string;
  formattedDate: string;
}

export function getPosterTheme(category: PosterQrCategory): PosterTheme {
  switch (category) {
    case 'ANIMAL_HERIDO':
      return {
        bannerLabel: 'Alerta de Auxilio',
        subtitleLabel: 'Animal Herido en Vía Pública',
        shortLabel: 'AUXILIO',
        accentHex: '#e11d48',
        accentDarkHex: '#be123c',
        softBgHex: '#fff1f2',
        badgeBgClass: 'bg-rose-50 text-rose-800 border-rose-200',
        headerGradientClass: 'from-rose-600 to-red-700',
        borderClass: 'border-rose-500/50',
      };
    case 'EN_RESGUARDO':
    case 'ENCONTRADA_EN_CALLE':
      return {
        bannerLabel: 'Peludito Encontrado',
        subtitleLabel: 'En Resguardo Temporal',
        shortLabel: 'ENCONTRADO',
        accentHex: '#d97706',
        accentDarkHex: '#b45309',
        softBgHex: '#fffbeb',
        badgeBgClass: 'bg-amber-50 text-amber-800 border-amber-200',
        headerGradientClass: 'from-amber-500 to-orange-600',
        borderClass: 'border-amber-500/50',
      };
    case 'EN_ADOPCION':
      return {
        bannerLabel: 'Busco Hogar',
        subtitleLabel: 'Adopción Responsable',
        shortLabel: 'ADOPCIÓN',
        accentHex: '#059669',
        accentDarkHex: '#047857',
        softBgHex: '#ecfdf5',
        badgeBgClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        headerGradientClass: 'from-emerald-600 to-teal-600',
        borderClass: 'border-emerald-500/50',
      };
    case 'CAMPANA_COMUNITARIA':
      return {
        bannerLabel: 'Aviso Comunitario',
        subtitleLabel: 'Jornada y Difusión Local',
        shortLabel: 'CAMPAÑA',
        accentHex: '#0f766e',
        accentDarkHex: '#115e59',
        softBgHex: '#f0fdfa',
        badgeBgClass: 'bg-teal-50 text-teal-800 border-teal-200',
        headerGradientClass: 'from-teal-600 to-slate-800',
        borderClass: 'border-teal-500/50',
      };
    case 'SE_BUSCA':
    case 'EXTRAVIADA':
    default:
      return {
        bannerLabel: 'Se Busca',
        subtitleLabel: 'Mascota Extraviada',
        shortLabel: 'SE BUSCA',
        accentHex: '#dc2626',
        accentDarkHex: '#991b1b',
        softBgHex: '#fef2f2',
        badgeBgClass: 'bg-rose-50 text-rose-800 border-rose-200',
        headerGradientClass: 'from-red-600 to-rose-700',
        borderClass: 'border-red-500/50',
      };
  }
}

export function getQuickNotesForCategory(category: PosterQrCategory): string[] {
  switch (category) {
    case 'ANIMAL_HERIDO':
      return [
        'Requiere atención veterinaria urgente.',
        'No moverlo brusco; puede estar lastimado.',
        'Avisa si puedes apoyar con traslado o resguardo.',
      ];
    case 'EN_RESGUARDO':
    case 'ENCONTRADA_EN_CALLE':
      return [
        'Se solicita comprobar propiedad con foto o carnet.',
        'Está a salvo; buscamos urgentemente a su familia.',
        'Si nadie lo reclama en días, buscará hogar responsable.',
      ];
    case 'EN_ADOPCION':
      return [
        'Se entrega con seguimiento y compromiso de cuidado.',
        'Convive bien y está listo para un hogar amoroso.',
        'Adopción responsable con entrevista previa en Huellitas.',
      ];
    case 'CAMPANA_COMUNITARIA':
      return [
        'Cupo limitado — confirma requisitos escaneando el QR.',
        'Lleva tu mascota con correa o transportadora segura.',
        'Comparte este aviso con vecinos y grupos de tu colonia.',
      ];
    case 'SE_BUSCA':
    case 'EXTRAVIADA':
    default:
      return [
        'Es asustadizo, no intentar atraparlo corriendo.',
        'Toma foto si lo ves y escanea el QR para ubicarlo.',
        'Responde a su nombre y suele acercarse con comida.',
      ];
  }
}

export function formatPosterPhone(rawPhone?: string): string {
  const raw = (rawPhone || '').replace(/\D/g, '');
  if (!raw) return '';
  if (raw.length === 10) {
    return `${raw.slice(0, 3)} ${raw.slice(3, 6)} ${raw.slice(6)}`;
  }
  return rawPhone || '';
}

export function resolvePosterPhotos(payload: PosterQrPayload): string[] {
  const list = [payload.photoUrl, ...(payload.photos || [])]
    .map((u) => (u || '').trim())
    .filter(Boolean);
  return Array.from(new Set(list));
}

export function formatPosterDateLabel(dateStr?: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getDefaultPrintLayoutForCategory(
  category: PosterQrCategory,
): PosterPrintLayout {
  if (category === 'EN_ADOPCION' || category === 'CAMPANA_COMUNITARIA') {
    return 'SINGLE_FULL';
  }
  return 'SINGLE_TEAROFF';
}
