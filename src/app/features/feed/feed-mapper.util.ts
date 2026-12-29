import { Pet } from '../../core/models/pet.model';
import { LostPetReport, LostPetType } from '../../core/models/lost-pet.model';
import {
  formatExactDateTime,
  formatPetGenderLabel,
  formatPetSizeLabel,
  normalizeSearchText,
} from '../../core/utils/app-helpers.util';
import { FeedFilterType, FeedPost, FormCategoryConfig } from './feed.models';

export function getCategoryFormConfig(type: LostPetType): FormCategoryConfig {
  switch (type) {
    case 'ANIMAL_HERIDO':
      return {
        titleLabel: 'Apodo o referencia del animal herido',
        titlePlaceholder: 'Ej: Cachorrito atropellado, Gato lastimado...',
        showSpeciesAndGender: true,
        locationLabel: 'Ubicación exacta donde se encuentra el animal *',
        locationPlaceholder:
          'Ej: Av. José Alfredo Jiménez, esquina con C. Guanajuato (frente a la gasolinera)...',
        descriptionLabel: 'Descripción de la emergencia y lesiones visibles *',
        descriptionPlaceholder:
          'Ej: Tiene herida visible en patita, no puede caminar, requiere auxilio veterinario urgente...',
        showTemperamentTags: false,
        showInjuredCheckbox: true,
        isInjuredLocked: true,
        showRewardOption: false,
        photoLabel: 'Fotografía de la urgencia (Muy recomendada para ubicarlo)',
        photoPlaceholder:
          'Foto del animalito para que los rescatistas lo reconozcan rápidamente',
        submitButtonText: 'Publicar Alerta de Urgencia',
        submitButtonGradient:
          'from-rose-600 via-red-600 to-rose-700 hover:from-rose-500 hover:to-red-500 shadow-rose-600/30',
        submitButtonIcon: '',
      };
    case 'EN_RESGUARDO':
      return {
        titleLabel: 'Nombre o apodo temporal del animal',
        titlePlaceholder: 'Ej: Canelo, Manchas, Güero...',
        showSpeciesAndGender: true,
        locationLabel: 'Calle, esquina o referencia exacta *',
        locationPlaceholder:
          'Ej: Calle Hidalgo #45, esquina con Puebla (o escribe cualquier referencia)...',
        descriptionLabel:
          'Señas particulares para identificar a su dueño o adoptante *',
        descriptionPlaceholder:
          'Ej: Traía collar rojo sin placa, pecho blanco, ojos miel, tamaño mediano...',
        showTemperamentTags: true,
        showInjuredCheckbox: true,
        isInjuredLocked: false,
        showRewardOption: false,
        photoLabel: 'Fotografía del animal bajo resguardo',
        photoPlaceholder: 'Foto clara para que su familia o adoptante lo reconozca',
        submitButtonText: 'Publicar Animal en Resguardo',
        submitButtonGradient:
          'from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-amber-500/30',
        submitButtonIcon: '',
      };
    case 'EN_ADOPCION':
      return {
        titleLabel: 'Nombre de la mascota en adopción *',
        titlePlaceholder: 'Ej: Rocky, Luna, Milo...',
        showSpeciesAndGender: true,
        locationLabel: 'Calle, esquina o zona de referencia *',
        locationPlaceholder: 'Ej: Calle Guanajuato, cerca de La Alameda...',
        descriptionLabel: 'Historia de la mascota y requisitos de adopción *',
        descriptionPlaceholder:
          'Ej: Rescatado hace un mes, sociable, cariñoso, busca hogar amoroso y responsable con espacio seguro...',
        showTemperamentTags: true,
        showInjuredCheckbox: false,
        isInjuredLocked: false,
        showRewardOption: false,
        photoLabel: 'Fotografía de la mascota (Indispensable para adopción)',
        photoPlaceholder:
          'Sube una foto bonita donde se aprecie su carita y cuerpo completo',
        submitButtonText: 'Publicar en Adopción',
        submitButtonGradient:
          'from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-600/30',
        submitButtonIcon: '',
      };
    case 'CAMPANA_COMUNITARIA':
      return {
        titleLabel: 'Título de la campaña, evento o aviso comunitario *',
        titlePlaceholder: 'Ej: Campaña de Esterilización Gratuita en La Morera',
        showSpeciesAndGender: false,
        locationLabel: 'Lugar, sede o dirección del evento *',
        locationPlaceholder:
          'Ej: Centro Comunitario La Alameda, Calle Hidalgo #123...',
        descriptionLabel: 'Descripción, fechas, horarios y requisitos del evento *',
        descriptionPlaceholder:
          'Ej: Sábado 15 de Noviembre a las 9:00 AM. Requisitos: 8 horas de ayuno previo, traer manta limpia, cuota de recuperación de $150 para insumos...',
        showTemperamentTags: false,
        showInjuredCheckbox: false,
        isInjuredLocked: false,
        showRewardOption: false,
        photoLabel: 'Afiche, volante o imagen informativa del evento',
        photoPlaceholder: 'Cartel promocional o fotografía informativa del evento',
        submitButtonText: 'Publicar Campaña o Aviso',
        submitButtonGradient:
          'from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-500 hover:to-indigo-500 shadow-purple-600/30',
        submitButtonIcon: '',
      };
    case 'SE_BUSCA':
    default:
      return {
        titleLabel: 'Nombre de tu mascota extraviada *',
        titlePlaceholder: 'Ej: Bobby, Milaneso, Nube...',
        showSpeciesAndGender: true,
        locationLabel:
          'Lugar exacto o punto donde se extravió / vio por última vez *',
        locationPlaceholder:
          'Ej: Se salió de la casa en Col. La Presita, visto por última vez cerca del Parque...',
        descriptionLabel: 'Señas particulares para reconocerlo *',
        descriptionPlaceholder:
          'Ej: Collar café con cascabel, cicatriz en oreja izquierda, mancha negra en el lomo, es tímido...',
        showTemperamentTags: true,
        showInjuredCheckbox: true,
        isInjuredLocked: false,
        showRewardOption: true,
        photoLabel: 'Fotografía reciente de tu mascota',
        photoPlaceholder:
          'Foto clara donde se aprecien sus señas para que los vecinos lo identifiquen',
        submitButtonText: 'Publicar Alerta de Búsqueda',
        submitButtonGradient:
          'from-rose-500 via-pink-600 to-rose-600 hover:from-rose-400 hover:to-pink-500 shadow-rose-500/30',
        submitButtonIcon: '',
      };
  }
}

export function getPostTypeMetadata(rep: LostPetReport): {
  title: string;
  authorRole: string;
  typeBadge: string;
  badgeClass: string;
} {
  switch (rep.type) {
    case 'ANIMAL_HERIDO':
      return {
        title: `Animal Herido / Emergencia: ${rep.petName || 'En peligro'}`,
        authorRole: 'Alerta Ciudadana',
        typeBadge: 'Animal Herido',
        badgeClass:
          'bg-rose-600/20 text-rose-600 dark:text-rose-400 border-rose-600/40',
      };
    case 'EN_RESGUARDO':
      return {
        title: `Encontrado y En Resguardo: ${rep.petName || 'Peludito'}`,
        authorRole: 'Hogar de Paso Temporal',
        typeBadge: 'En Resguardo',
        badgeClass:
          'bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30',
      };
    case 'EN_ADOPCION':
      return {
        title: `En Adopción Responsable: ${rep.petName || 'Peludito'}`,
        authorRole: 'Rescatista / Ciudadano',
        typeBadge: 'En Adopción',
        badgeClass:
          'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
      };
    case 'SE_BUSCA':
    case 'EXTRAVIADA':
      return {
        title: `Se Busca a ${rep.petName || 'Mascota'} (Extraviado)`,
        authorRole: 'Familia en Búsqueda',
        typeBadge: 'Se Busca',
        badgeClass:
          'bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/30',
      };
    case 'CAMPANA_COMUNITARIA':
      return {
        title: `Campaña / Aviso Comunitario: ${rep.petName || 'Dolores Hidalgo'}`,
        authorRole: 'Rescatista / Difusión',
        typeBadge: 'Campaña',
        badgeClass:
          'bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500/30',
      };
    case 'ENCONTRADA_EN_CALLE':
    default:
      return {
        title: `Encontrado en calle: ${rep.petName || 'Peludito'}`,
        authorRole: 'Resguardo Temporal',
        typeBadge: 'Encontrado',
        badgeClass:
          'bg-sky-500/20 text-sky-600 dark:text-sky-400 border-sky-500/30',
      };
  }
}

export function getSightingQuickChips(type?: LostPetType): string[] {
  if (type === 'ANIMAL_HERIDO') {
    return [
      'Voy en camino a auxiliarlo',
      'Puedo apoyar con traslado a veterinaria',
      'Ofrezco resguardo temporal',
      'Sigue en la ubicación reportada',
    ];
  }
  if (type === 'EN_RESGUARDO') {
    return [
      'Es mi mascota; quiero coordinar para recogerla',
      'Puedo brindarle hogar temporal',
      'Apoyo con alimento o insumos',
    ];
  }
  return [
    'Lo acabo de ver hace unos minutos',
    'Lo tengo resguardado temporalmente',
    'Iba caminando por esta calle',
  ];
}

export function normalizePhotosList(
  primaryUrl?: string | null,
  photosArr?: string[],
): string[] {
  const set = new Set<string>();
  if (primaryUrl && primaryUrl.trim()) set.add(primaryUrl.trim());
  if (Array.isArray(photosArr)) {
    for (const p of photosArr) {
      if (p && p.trim()) set.add(p.trim());
    }
  }
  return Array.from(set);
}

export function isFeedPostResolved(post: FeedPost): boolean {
  if (post.kind === 'PET_ADOPTION') {
    const status = post.petData?.status;
    return status === 'ADOPTADA' || status === 'EN_SEGUIMIENTO';
  }
  const status = post.lostData?.status;
  return status === 'REENCONTRADA' || status === 'CERRADO';
}

export function buildFeedPosts(
  pets: Pet[],
  reports: LostPetReport[],
  previousPosts: FeedPost[] = [],
): FeedPost[] {
  const existingMap = new Map<string, FeedPost>();
  for (const oldPost of previousPosts) {
    existingMap.set(oldPost.id, oldPost);
  }

  const petPosts: FeedPost[] = (pets || []).map((pet) => {
    const id = `pet-${pet.id}`;
    const prev = existingMap.get(id);
    const photos = normalizePhotosList(pet.photoUrl, pet.photos);
    const isResolved =
      pet.status === 'ADOPTADA' || pet.status === 'EN_SEGUIMIENTO';
    return {
      id,
      kind: 'PET_ADOPTION',
      postType: 'EN_ADOPCION',
      title: `${pet.name} busca una familia amorosa`,
      authorId: pet.ownerId || pet.owner?.id,
      authorName: pet.owner?.fullName || 'Rescatista Huellitas',
      authorPhotoUrl: pet.owner?.profilePhotoUrl,
      authorRole: 'Rescatista Verificado',
      authorColonia: pet.colonia?.name || 'Dolores Hidalgo',
      isResolved,
      createdAt: pet.createdAt,
      timeAgo: formatExactDateTime(pet.createdAt),
      temperamentTags: pet.temperamentTags || [],
      typeBadge: 'En Adopción',
      badgeClass:
        'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
      description: pet.rescueStory?.trim() || '',
      photoUrl: photos[0] || '',
      photos,
      activePhotoIndex: prev?.activePhotoIndex || 0,
      species: pet.species,
      breed: pet.breed || undefined,
      approxAge: pet.approximateAge || undefined,
      size: pet.size ? formatPetSizeLabel(pet.size, '') || undefined : undefined,
      gender: pet.gender ? formatPetGenderLabel(pet.gender, '') || undefined : undefined,
      coloniaName: pet.colonia?.name,
      isSterilized: pet.isSterilized,
      isVaccinated: Boolean(pet.vaccinesList && pet.vaccinesList.length > 0),
      goodWithKids: pet.goodWithKids,
      goodWithOtherPets: pet.goodWithOtherPets,
      petData: pet,
      comments: pet.comments || prev?.comments || [],
      showComments: prev?.showComments ?? false,
      newCommentText: prev?.newCommentText ?? '',
      isSubmittingComment: prev?.isSubmittingComment ?? false,
    };
  });

  const lostPosts: FeedPost[] = (reports || []).map((rep) => {
    const id = `lost-${rep.id}`;
    const prev = existingMap.get(id);
    const meta = getPostTypeMetadata(rep);
    const photos = normalizePhotosList(rep.photos?.[0], rep.photos);
    const isResolved =
      rep.status === 'REENCONTRADA' || rep.status === 'CERRADO';
    return {
      id,
      kind: 'LOST_PET',
      postType: rep.type,
      title: meta.title,
      authorId: rep.reporterId || rep.reporter?.id,
      authorName: rep.reporter?.fullName || 'Ciudadano Solidario',
      authorPhotoUrl: rep.reporter?.profilePhotoUrl,
      authorRole: meta.authorRole,
      authorColonia: rep.colonia?.name || 'Dolores Hidalgo',
      isResolved,
      createdAt: rep.createdAt,
      timeAgo: formatExactDateTime(rep.createdAt),
      temperamentTags: rep.temperamentTags || [],
      typeBadge: meta.typeBadge,
      badgeClass: meta.badgeClass,
      description:
        rep.distinctiveFeatures ||
        `Visto en ${rep.lastSeenLocation}. Por favor ayuda compartiendo este reporte.`,
      photoUrl: photos[0] || '',
      photos,
      activePhotoIndex: prev?.activePhotoIndex || 0,
      species: rep.species,
      gender: rep.gender,
      coloniaName: rep.colonia?.name,
      lostData: rep,
      lastSeenLocation: rep.lastSeenLocation,
      contactPhone: rep.contactPhone,
      rewardOffered: rep.rewardOffered,
      rewardDetails: rep.rewardDetails,
      isInjured: rep.isInjured,
      reportsCount:
        rep.reportsCount || (rep.sightings ? rep.sightings.length : 1),
      sightings: rep.sightings || [],
      comments: rep.comments || prev?.comments || [],
      showComments: prev?.showComments ?? false,
      newCommentText: prev?.newCommentText ?? '',
      isSubmittingComment: prev?.isSubmittingComment ?? false,
    };
  });

  return [...petPosts, ...lostPosts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export interface FeedFilterCriteria {
  singlePostModeId: string | null;
  filter: FeedFilterType;
  searchQuery: string;
  coloniaId: string;
  species: string;
  goodWithKids: boolean;
  goodWithPets: boolean;
}

export function filterFeedPosts(
  postsInput: FeedPost[],
  criteria: FeedFilterCriteria,
): FeedPost[] {
  let posts = postsInput;
  const singleId = criteria.singlePostModeId;
  if (singleId) {
    const cleanId = singleId.trim();
    return posts.filter(
      (p) =>
        p.id === cleanId ||
        p.id === `lost-${cleanId}` ||
        p.id === `pet-${cleanId}` ||
        p.lostData?.id === cleanId ||
        p.petData?.id === cleanId,
    );
  }

  const filter = criteria.filter;
  const query = normalizeSearchText(criteria.searchQuery);
  const coloniaId = criteria.coloniaId;
  const species = normalizeSearchText(criteria.species);

  if (filter === 'RESUELTAS') {
    posts = posts.filter((p) => isFeedPostResolved(p));
  } else {
    posts = posts.filter((p) => !isFeedPostResolved(p));
  }

  if (filter === 'ANIMAL_HERIDO') {
    posts = posts.filter(
      (p) =>
        p.postType === 'ANIMAL_HERIDO' ||
        (p.kind === 'LOST_PET' && p.isInjured),
    );
  } else if (filter === 'EN_RESGUARDO') {
    posts = posts.filter(
      (p) =>
        p.postType === 'EN_RESGUARDO' || p.postType === 'ENCONTRADA_EN_CALLE',
    );
  } else if (filter === 'EN_ADOPCION' || filter === 'ADOPTION') {
    posts = posts.filter(
      (p) => p.kind === 'PET_ADOPTION' || p.postType === 'EN_ADOPCION',
    );
  } else if (filter === 'SE_BUSCA' || filter === 'LOST') {
    posts = posts.filter(
      (p) => p.postType === 'SE_BUSCA' || p.postType === 'EXTRAVIADA',
    );
  } else if (filter === 'CAMPANA_COMUNITARIA') {
    posts = posts.filter((p) => p.postType === 'CAMPANA_COMUNITARIA');
  } else if (filter === 'FOUND') {
    posts = posts.filter(
      (p) =>
        p.postType === 'EN_RESGUARDO' || p.postType === 'ENCONTRADA_EN_CALLE',
    );
  }

  if (query) {
    posts = posts.filter((p) => {
      const haystack = [
        p.title,
        p.description,
        p.species,
        p.breed,
        p.coloniaName,
        p.lastSeenLocation,
        p.authorName,
        ...(p.temperamentTags || []),
      ]
        .map((item) => normalizeSearchText(item))
        .join(' ');
      return haystack.includes(query);
    });
  }

  if (coloniaId) {
    posts = posts.filter((p) =>
      p.kind === 'PET_ADOPTION'
        ? p.petData?.coloniaId === coloniaId
        : p.lostData?.coloniaId === coloniaId,
    );
  }

  if (species) {
    posts = posts.filter((p) => normalizeSearchText(p.species) === species);
  }

  if (criteria.goodWithKids) {
    posts = posts.filter(
      (p) =>
        p.goodWithKids === true ||
        (p.temperamentTags || []).some((t) =>
          normalizeSearchText(t).includes('ninos'),
        ),
    );
  }

  if (criteria.goodWithPets) {
    posts = posts.filter(
      (p) =>
        p.goodWithOtherPets === true ||
        (p.temperamentTags || []).some((t) => {
          const norm = normalizeSearchText(t);
          return (
            norm.includes('perros') ||
            norm.includes('gatos') ||
            norm.includes('mascotas')
          );
        }),
    );
  }

  return posts;
}
