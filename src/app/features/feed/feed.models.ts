import { Pet } from '../../core/models/pet.model';
import {
  LostPetReport,
  LostPetType,
  PetSighting,
  PublicationComment,
} from '../../core/models/lost-pet.model';

export type FeedFilterType =
  | 'ALL'
  | 'ANIMAL_HERIDO'
  | 'EN_RESGUARDO'
  | 'EN_ADOPCION'
  | 'SE_BUSCA'
  | 'CAMPANA_COMUNITARIA'
  | 'RESUELTAS'
  | 'ADOPTION'
  | 'LOST'
  | 'FOUND';

export interface FormCategoryConfig {
  titleLabel: string;
  titlePlaceholder: string;
  showSpeciesAndGender: boolean;
  locationLabel: string;
  locationPlaceholder: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;
  showTemperamentTags: boolean;
  showInjuredCheckbox: boolean;
  isInjuredLocked: boolean;
  showRewardOption: boolean;
  photoLabel: string;
  photoPlaceholder: string;
  submitButtonText: string;
  submitButtonGradient: string;
  submitButtonIcon: string;
}

export interface FeedPost {
  id: string;
  kind: 'PET_ADOPTION' | 'LOST_PET';
  postType?: LostPetType;
  title: string;
  authorId?: string;
  authorName: string;
  authorPhotoUrl?: string;
  authorRole: string;
  authorColonia: string;
  isResolved?: boolean;
  createdAt: string;
  timeAgo: string;
  typeBadge: string;
  badgeClass: string;
  description: string;
  photoUrl: string;
  photos: string[];
  species: string;
  breed?: string;
  approxAge?: string;
  size?: string;
  gender?: string;
  coloniaName?: string;
  temperamentTags?: string[];
  // Adoption specifics
  isSterilized?: boolean;
  isVaccinated?: boolean;
  goodWithKids?: boolean | null;
  goodWithOtherPets?: boolean | null;
  petData?: Pet;
  // Lost / community post specifics
  lostData?: LostPetReport;
  lastSeenLocation?: string;
  contactPhone?: string;
  rewardOffered?: boolean;
  rewardDetails?: string;
  isInjured?: boolean;
  reportsCount?: number;
  sightings?: PetSighting[];
  comments?: PublicationComment[];
  showComments?: boolean;
  newCommentText?: string;
  isSubmittingComment?: boolean;
  activePhotoIndex?: number;
}

export const AVAILABLE_TEMPERAMENT_TAGS: string[] = [
  'Bueno con niños',
  'Sociable con perros',
  'Convive con gatos',
  'Tranquilo / Calmo',
  'Juguetón / Activo',
  'Protector / Guardián',
  'Tímido / Requiere paciencia',
  'Apto para departamento',
  'Requiere patio o jardín',
  'Esterilizado(a)',
  'Vacunado(a)',
  'Acostumbrado a pasear con correa',
  'Entrenado para hacer afuera',
];
