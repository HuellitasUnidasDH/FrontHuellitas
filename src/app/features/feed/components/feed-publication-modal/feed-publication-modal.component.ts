import {
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Colonia } from '../../../../core/models/colonia.model';
import { LostPetReport, LostPetType } from '../../../../core/models/lost-pet.model';
import { EnergyLevel, PetSize } from '../../../../core/models/pet.model';
import { AuthService } from '../../../../core/services/auth.service';
import { ColoniaService } from '../../../../core/services/colonia.service';
import { ImageUploadService } from '../../../../core/services/image-upload.service';
import { LostPetService } from '../../../../core/services/lost-pet.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { PetService } from '../../../../core/services/pet.service';
import { BRAND_CONFIG } from '../../../../core/constants/brand.constants';
import {
  buildWhatsAppUrl,
  hasMinimumLevel1Verification,
  normalizeSearchText,
} from '../../../../core/utils/app-helpers.util';
import { findProfanityMatch } from '../../../../core/utils/content-moderation.util';
import { CameraController } from '../../../../core/utils/camera-controller.util';
import {
  AVAILABLE_TEMPERAMENT_TAGS,
  FeedPost,
  FormCategoryConfig,
} from '../../feed.models';
import {
  buildFeedPosts,
  getCategoryFormConfig,
  getPostTypeMetadata,
  normalizePhotosList,
} from '../../feed-mapper.util';
import { LocationPickerMapComponent } from '../../../../shared/components/location-picker-map/location-picker-map.component';

@Component({
  selector: 'app-feed-publication-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LocationPickerMapComponent],
  templateUrl: './feed-publication-modal.component.html',
})
export class FeedPublicationModalComponent implements OnDestroy {
  readonly brand = BRAND_CONFIG;
  readonly authService = inject(AuthService);
  private readonly petService = inject(PetService);
  private readonly lostPetService = inject(LostPetService);
  private readonly coloniaService = inject(ColoniaService);
  private readonly imageUploadService = inject(ImageUploadService);
  private readonly notify = inject(NotificationService);

  isOpen = input<boolean>(false);
  initialType = input<LostPetType>('ANIMAL_HERIDO');
  editingReport = input<LostPetReport | null>(null);
  colonias = input<Colonia[]>([]);

  postUpserted = output<{ mode: 'created' | 'updated'; post: FeedPost; closeModal: boolean }>();
  openPosterForReport = output<LostPetReport>();
  closed = output<void>();

  readonly isReportLostModalOpen = this.isOpen;
  readonly camera = new CameraController();
  readonly isCameraActive = this.camera.isActive;
  readonly cameraError = this.camera.error;
  readonly activeCameraTarget = signal<'REPORT' | null>(null);

  readonly editingReportId = signal<string | null>(null);
  readonly reportLostSuccess = signal<LostPetReport | null>(null);
  readonly isSubmittingReportLost = signal<boolean>(false);
  readonly modalStep = signal<1 | 2>(1);
  readonly reportLostStep1Attempted = signal<boolean>(false);
  readonly reportLostAttempted = signal<boolean>(false);
  readonly modalPostalFilter = signal<string>('');
  readonly streetSuggestions = signal<string[]>([]);
  readonly showStreetDropdown = signal<boolean>(false);
  readonly isLoadingStreets = signal<boolean>(false);
  readonly isResolvingAddress = signal<boolean>(false);
  readonly addressSyncMessage = signal<string | null>(null);
  readonly reportLostPhotoSource = signal<'FILE' | 'CAMERA' | 'URL'>('FILE');
  readonly reportLostPhotosList = signal<
    Array<{ previewUrl: string; file?: File; existingUrl?: string }>
  >([]);

  readonly availableTemperamentTags = AVAILABLE_TEMPERAMENT_TAGS;
  private streetSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private reverseGeocodeTimer: ReturnType<typeof setTimeout> | null = null;

  reportLostForm = {
    type: 'ANIMAL_HERIDO' as LostPetType,
    species: '',
    petName: '',
    gender: '',
    coloniaId: '',
    lastSeenLocation: '',
    latitude: null as number | null,
    longitude: null as number | null,
    incidentDate: new Date().toISOString().split('T')[0],
    distinctiveFeatures: '',
    approximateAge: '',
    breed: '',
    size: '' as PetSize | '',
    color: '',
    specialMarks: '',
    isDewormed: false,
    vaccinesText: '',
    energyLevel: '' as EnergyLevel | '',
    goodWithKids: null as boolean | null,
    goodWithOtherPets: null as boolean | null,
    contactPhone: '',
    rewardOffered: false,
    rewardDetails: '',
    photoUrl: '',
    isInjured: false,
    temperamentTags: [] as string[],
  };

  get currentCategoryConfig(): FormCategoryConfig {
    return getCategoryFormConfig(this.reportLostForm.type);
  }

  readonly hasLevel1 = computed(() =>
    hasMinimumLevel1Verification(this.authService.currentUser()),
  );

  readonly filteredModalColonias = computed(() => {
    const q = normalizeSearchText(this.modalPostalFilter());
    const all = this.colonias();
    if (!q) return all;
    return all.filter(
      (c) =>
        normalizeSearchText(c.name).includes(q) ||
        (c.postalCode || '').includes(q),
    );
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const rep = this.editingReport();
      const defaultType = this.initialType();
      if (!open) {
        untracked(() => this.cleanupResources());
        return;
      }
      untracked(() => {
        this.initializeForm(rep, defaultType);
      });
    });
  }

  ngOnDestroy(): void {
    this.cleanupResources();
  }

  private initializeForm(rep: LostPetReport | null, defaultType: LostPetType): void {
    this.modalStep.set(1);
    this.reportLostStep1Attempted.set(false);
    this.reportLostAttempted.set(false);
    this.showStreetDropdown.set(false);
    this.reportLostSuccess.set(null);
    this.reportLostPhotoSource.set('FILE');
    this.modalPostalFilter.set('');
    this.addressSyncMessage.set(null);
    this.isResolvingAddress.set(false);

    if (rep) {
      this.editingReportId.set(rep.id);
      Object.assign(this.reportLostForm, {
        type: rep.type,
        petName: rep.petName || '',
        species: rep.species && rep.species !== 'Comunidad' ? rep.species : '',
        gender: rep.gender || '',
        coloniaId: rep.coloniaId || '',
        lastSeenLocation: rep.lastSeenLocation || '',
        latitude: rep.latitude ?? null,
        longitude: rep.longitude ?? null,
        distinctiveFeatures: rep.distinctiveFeatures || '',
        energyLevel: '',
        goodWithKids: rep.goodWithKids ?? null,
        goodWithOtherPets: rep.goodWithOtherPets ?? null,
        contactPhone: rep.contactPhone || '',
        rewardOffered: !!rep.rewardOffered,
        rewardDetails: rep.rewardDetails || '',
        isInjured: !!rep.isInjured,
        temperamentTags: [...(rep.temperamentTags || [])],
        photoUrl: '',
      });
      const existingPhotos = rep.photos?.length ? rep.photos : [];
      this.reportLostPhotosList.set(
        existingPhotos.map((url) => ({ previewUrl: url, existingUrl: url })),
      );
      this.loadStreetSuggestions(rep.lastSeenLocation || '');
    } else {
      this.editingReportId.set(null);
      this.revokeObjectUrls(this.reportLostPhotosList());
      this.reportLostPhotosList.set([]);
      Object.assign(this.reportLostForm, {
        petName: '',
        species: '',
        gender: '',
        coloniaId: '',
        lastSeenLocation: '',
        latitude: null,
        longitude: null,
        incidentDate: new Date().toISOString().split('T')[0],
        distinctiveFeatures: '',
        approximateAge: '',
        breed: '',
        size: '',
        color: '',
        specialMarks: '',
        isDewormed: false,
        vaccinesText: '',
        energyLevel: '',
        goodWithKids: null,
        goodWithOtherPets: null,
        rewardOffered: false,
        rewardDetails: '',
        photoUrl: '',
        temperamentTags: [],
        contactPhone: this.authService.currentUser()?.phone || '',
      });
      this.setModalPublicationType(defaultType || 'ANIMAL_HERIDO');
      this.loadStreetSuggestions('');
    }
  }

  private cleanupResources(): void {
    this.stopCameraStream();
    if (this.streetSearchTimer) {
      clearTimeout(this.streetSearchTimer);
      this.streetSearchTimer = null;
    }
    if (this.reverseGeocodeTimer) {
      clearTimeout(this.reverseGeocodeTimer);
      this.reverseGeocodeTimer = null;
    }
    this.isResolvingAddress.set(false);
    this.revokeObjectUrls(this.reportLostPhotosList());
  }

  closeReportLostModal(): void {
    this.cleanupResources();
    this.reportLostSuccess.set(null);
    this.reportLostPhotosList.set([]);
    this.modalPostalFilter.set('');
    this.modalStep.set(1);
    this.reportLostStep1Attempted.set(false);
    this.reportLostAttempted.set(false);
    this.showStreetDropdown.set(false);
    this.closed.emit();
  }

  openPosterModalForReport(report: LostPetReport): void {
    this.openPosterForReport.emit(report);
  }

  onLocationCoordinatesChange(coords: {
    latitude: number | null;
    longitude: number | null;
  }): void {
    this.reportLostForm.latitude = coords.latitude;
    this.reportLostForm.longitude = coords.longitude;

    if (this.reverseGeocodeTimer) {
      clearTimeout(this.reverseGeocodeTimer);
      this.reverseGeocodeTimer = null;
    }

    if (coords.latitude === null || coords.longitude === null) {
      this.isResolvingAddress.set(false);
      this.addressSyncMessage.set(null);
      return;
    }

    if (this.reportLostForm.type === 'EN_ADOPCION') {
      return;
    }

    const lat = coords.latitude;
    const lng = coords.longitude;
    this.isResolvingAddress.set(true);
    this.addressSyncMessage.set('Detectando calle y colonia desde el mapa…');

    this.reverseGeocodeTimer = setTimeout(() => {
      if (typeof this.coloniaService.reverseGeocode !== 'function') {
        this.isResolvingAddress.set(false);
        this.addressSyncMessage.set(null);
        return;
      }
      this.coloniaService.reverseGeocode(lat, lng).subscribe({
        next: (res) => {
          this.isResolvingAddress.set(false);
          if (!res) {
            this.addressSyncMessage.set(
              'No se pudo detectar la calle automáticamente — puedes escribirla manualmente.',
            );
            return;
          }
          const updatedParts: string[] = [];
          if (res.coloniaId) {
            this.modalPostalFilter.set('');
            this.reportLostForm.coloniaId = res.coloniaId;
            updatedParts.push(`colonia ${res.coloniaName || ''}`.trim());
          }
          if (res.street) {
            this.reportLostForm.lastSeenLocation = res.street;
            updatedParts.push(`calle "${res.street}"`);
          }
          if (updatedParts.length > 0) {
            this.addressSyncMessage.set(
              `Autocompletado desde el mapa: ${updatedParts.join(' · ')}. Puedes editarlo si deseas mayor referencia.`,
            );
          } else {
            this.addressSyncMessage.set(
              'Pin fijado. Escribe la calle o colonia más cercana para complementar.',
            );
          }
        },
        error: () => {
          this.isResolvingAddress.set(false);
          this.addressSyncMessage.set(
            'No se pudo detectar la calle automáticamente — puedes escribirla manualmente.',
          );
        },
      });
    }, 350);
  }

  setModalPublicationType(type: LostPetType): void {
    if (type === 'EN_ADOPCION' && !this.hasLevel1()) {
      this.notify.warning(
        'Para dar en adopción se requiere Nivel 1',
        'Agrega un teléfono válido (10 dígitos) en Mi Perfil para habilitar el protocolo oficial de adopción en tus publicaciones.',
      );
      this.reportLostForm.type = 'EN_RESGUARDO';
      this.reportLostForm.isInjured = false;
      return;
    }
    const prevType = this.reportLostForm.type;
    this.reportLostForm.type = type;

    if (type === 'ANIMAL_HERIDO') {
      this.reportLostForm.isInjured = true;
      if (prevType === 'CAMPANA_COMUNITARIA') {
        if (this.reportLostForm.petName === 'Campaña Comunitaria') this.reportLostForm.petName = '';
        if (this.reportLostForm.species === 'Otro' || this.reportLostForm.species === 'Comunidad') this.reportLostForm.species = '';
        if (this.reportLostForm.gender === 'Desconocido') this.reportLostForm.gender = '';
      }
    } else if (type === 'CAMPANA_COMUNITARIA') {
      this.reportLostForm.isInjured = false;
      this.reportLostForm.species = '';
      this.reportLostForm.gender = '';
      this.reportLostForm.temperamentTags = [];
      this.reportLostForm.rewardOffered = false;
      this.reportLostForm.rewardDetails = '';
      if (['Peludito comunitario', 'Campaña Comunitaria'].includes(this.reportLostForm.petName)) {
        this.reportLostForm.petName = '';
      }
    } else {
      if (type === 'EN_ADOPCION' || type === 'EN_RESGUARDO') {
        this.reportLostForm.isInjured = false;
        this.reportLostForm.rewardOffered = false;
        this.reportLostForm.rewardDetails = '';
      }
      if (this.reportLostForm.petName === 'Campaña Comunitaria') this.reportLostForm.petName = '';
    }
  }

  toggleTemperamentTag(tag: string): void {
    const idx = this.reportLostForm.temperamentTags.indexOf(tag);
    if (idx > -1) this.reportLostForm.temperamentTags.splice(idx, 1);
    else this.reportLostForm.temperamentTags.push(tag);
  }

  isTagSelected(tag: string): boolean {
    return this.reportLostForm.temperamentTags.includes(tag);
  }

  setModalStep(step: 1 | 2): void {
    if (step === 2) {
      this.reportLostStep1Attempted.set(true);
      if (!this.reportLostForm.petName.trim()) {
        this.notify.warning('Indica el nombre o título para continuar al paso 2');
        return;
      }
      if (this.currentCategoryConfig.showSpeciesAndGender && !this.reportLostForm.species) {
        this.notify.warning('Selecciona la especie antes de continuar al paso 2');
        return;
      }
      if (!this.reportLostForm.lastSeenLocation.trim()) {
        this.notify.warning('Indica la calle, esquina o referencia para continuar al paso 2');
        return;
      }
      this.reportLostStep1Attempted.set(false);
    }
    this.showStreetDropdown.set(false);
    this.modalStep.set(step);
  }

  openStreetSuggestions(): void {
    this.showStreetDropdown.set(true);
    this.loadStreetSuggestions(this.reportLostForm.lastSeenLocation);
  }

  onStreetInputChange(value: string): void {
    this.reportLostForm.lastSeenLocation = value;
    this.showStreetDropdown.set(true);
    if (this.streetSearchTimer) clearTimeout(this.streetSearchTimer);
    this.streetSearchTimer = setTimeout(() => this.loadStreetSuggestions(value), 180);
  }

  selectStreetSuggestion(street: string): void {
    this.reportLostForm.lastSeenLocation = street;
    this.showStreetDropdown.set(false);
  }

  closeStreetDropdownDelayed(): void {
    setTimeout(() => this.showStreetDropdown.set(false), 180);
  }

  private loadStreetSuggestions(query?: string): void {
    this.isLoadingStreets.set(true);
    this.coloniaService
      .searchStreets(query, this.reportLostForm.coloniaId || undefined)
      .subscribe({
        next: (list) => {
          this.streetSuggestions.set(list);
          this.isLoadingStreets.set(false);
        },
        error: () => this.isLoadingStreets.set(false),
      });
  }

  setReportLostPhotoSource(source: 'FILE' | 'CAMERA' | 'URL'): void {
    if (source !== 'CAMERA') this.stopCameraStream();
    this.reportLostPhotoSource.set(source);
    if (source === 'CAMERA') void this.startCameraStream('REPORT');
  }

  async startCameraStream(target: 'REPORT'): Promise<void> {
    this.activeCameraTarget.set(target);
    await this.camera.start(
      'reportCameraVideo',
      'Tu navegador no permite vista previa en vivo. Usa el botón "Abrir cámara del teléfono" de abajo.',
    );
  }

  stopCameraStream(): void {
    this.camera.stop();
    this.activeCameraTarget.set(null);
  }

  toggleCameraFacingMode(_target: 'REPORT'): void {
    this.camera.toggleFacingMode('reportCameraVideo');
  }

  async capturePhotoFromStream(_target: 'REPORT'): Promise<void> {
    const file = await this.camera.captureToFile('reportCameraVideo', 'camara');
    if (!file) {
      this.notify.warning('La cámara aún se está iniciando, intenta en un segundo.');
      return;
    }
    const maxAllowed = this.authService.maxPhotosAllowed();
    if (this.reportLostPhotosList().length >= maxAllowed) {
      this.notify.warning(`Has alcanzado el límite de ${maxAllowed} fotos.`);
      this.stopCameraStream();
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    this.reportLostPhotosList.update((list) => [...list, { previewUrl, file }].slice(0, maxAllowed));
    this.notify.success('Foto capturada y agregada a la publicación');
    if (this.reportLostPhotosList().length >= maxAllowed) this.stopCameraStream();
  }

  onReportLostFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    if (!inputEl.files?.length) return;
    const maxAllowed = this.authService.maxPhotosAllowed();
    const remaining = maxAllowed - this.reportLostPhotosList().length;
    if (remaining <= 0) {
      this.notify.warning(`Has alcanzado el límite máximo de ${maxAllowed} fotos para tu cuenta.`);
      inputEl.value = '';
      return;
    }
    const selectedFiles = Array.from(inputEl.files);
    if (selectedFiles.length > remaining) {
      this.notify.info(
        `Solo se agregaron ${remaining} foto(s) para respetar el límite de ${maxAllowed} fotos según tu rol.`,
      );
    }
    const newEntries = selectedFiles.slice(0, remaining).map((file) => ({
      previewUrl: typeof URL !== 'undefined' ? URL.createObjectURL(file) : '',
      file,
    }));
    this.reportLostPhotosList.update((list) => [...list, ...newEntries].slice(0, maxAllowed));
    inputEl.value = '';
  }

  addPhotoUrlToList(): void {
    const url = (this.reportLostForm.photoUrl || '').trim();
    if (!url) return;
    const maxAllowed = this.authService.maxPhotosAllowed();
    if (this.reportLostPhotosList().length >= maxAllowed) {
      this.notify.warning(`Solo puedes adjuntar hasta ${maxAllowed} fotos.`);
      return;
    }
    this.reportLostPhotosList.update((list) => [...list, { previewUrl: url, existingUrl: url }]);
    this.reportLostForm.photoUrl = '';
  }

  removeReportLostPhoto(index: number): void {
    const removed = this.reportLostPhotosList()[index];
    if (removed) this.revokeObjectUrls([removed]);
    this.reportLostPhotosList.update((list) => list.filter((_, idx) => idx !== index));
  }

  private revokeObjectUrls(items: Array<{ previewUrl: string; file?: File }>): void {
    if (typeof URL === 'undefined' || !URL.revokeObjectURL) return;
    for (const item of items) {
      if (item.file && item.previewUrl?.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(item.previewUrl);
        } catch {
          // ignore
        }
      }
    }
  }

  getLostBroadcastWhatsAppUrl(report: LostPetReport): string {
    const prefix =
      report.type === 'EXTRAVIADA'
        ? '🚨 ¡URGENTE! SE BUSCA A ESTA MASCOTA'
        : '📍 PELUDITO ENCONTRADO EN CALLE';
    const msg = `${prefix}\n🐾 Nombre: ${report.petName || 'Sin identificar'}\n📍 Lugar: ${report.lastSeenLocation} (Dolores Hidalgo)\n🔍 Señas: ${report.distinctiveFeatures}\n📲 Contacto: ${report.contactPhone}\n\nAyúdanos a compartir en grupos de Dolores Hidalgo a través de ${this.brand.name}.`;
    return buildWhatsAppUrl(undefined, msg);
  }

  submitReportLost(): void {
    this.reportLostAttempted.set(true);
    const missingSpecies =
      this.currentCategoryConfig.showSpeciesAndGender && !this.reportLostForm.species;
    if (
      !this.reportLostForm.petName.trim() ||
      missingSpecies ||
      !this.reportLostForm.lastSeenLocation.trim()
    ) {
      this.reportLostStep1Attempted.set(true);
    }
    if (
      !this.reportLostForm.petName.trim() ||
      missingSpecies ||
      !this.reportLostForm.lastSeenLocation.trim() ||
      !this.reportLostForm.distinctiveFeatures.trim()
    ) {
      this.notify.warning(
        this.reportLostForm.type === 'CAMPANA_COMUNITARIA'
          ? 'Por favor ingresa el título de la campaña, la sede y la descripción/requisitos.'
          : 'Por favor indica el nombre/apodo, la especie, la ubicación y las señas particulares.',
      );
      return;
    }

    const offensiveField = [
      { label: 'nombre o título', value: this.reportLostForm.petName },
      { label: 'ubicación', value: this.reportLostForm.lastSeenLocation },
      { label: 'señas o descripción', value: this.reportLostForm.distinctiveFeatures },
      { label: 'detalles de recompensa', value: this.reportLostForm.rewardDetails },
    ].find((f) => Boolean(findProfanityMatch(f.value)));
    if (offensiveField) {
      this.notify.warning(
        'Lenguaje no permitido',
        `Por favor revisa el campo "${offensiveField.label}" y mantén un ambiente respetuoso en Huellitas.`,
      );
      return;
    }

    if (
      this.reportLostPhotoSource() === 'URL' &&
      this.reportLostForm.photoUrl.trim() &&
      this.reportLostPhotosList().length < this.authService.maxPhotosAllowed()
    ) {
      this.addPhotoUrlToList();
    }

    const photoItems = this.reportLostPhotosList().slice(0, this.authService.maxPhotosAllowed());
    this.isSubmittingReportLost.set(true);

    const executeCreation = (finalPhotos: string[]) => {
      const editId = this.editingReportId();
      const primaryPhoto = finalPhotos[0] || undefined;
      const isCampana = this.reportLostForm.type === 'CAMPANA_COMUNITARIA';
      const payload = {
        type: this.reportLostForm.type,
        species: isCampana ? 'Comunidad' : this.reportLostForm.species.trim(),
        petName: this.reportLostForm.petName.trim() || undefined,
        gender: isCampana ? undefined : this.reportLostForm.gender.trim() || undefined,
        coloniaId: this.reportLostForm.coloniaId || undefined,
        lastSeenLocation: this.reportLostForm.lastSeenLocation.trim(),
        latitude: isCampana || this.reportLostForm.type !== 'EN_ADOPCION'
          ? this.reportLostForm.latitude
          : null,
        longitude: isCampana || this.reportLostForm.type !== 'EN_ADOPCION'
          ? this.reportLostForm.longitude
          : null,
        incidentDate:
          this.reportLostForm.incidentDate || new Date().toISOString().split('T')[0],
        distinctiveFeatures: this.reportLostForm.distinctiveFeatures.trim(),
        contactPhone: this.reportLostForm.contactPhone.trim() || undefined,
        rewardOffered: this.reportLostForm.rewardOffered,
        rewardDetails: this.reportLostForm.rewardDetails.trim() || undefined,
        photos: finalPhotos,
        isInjured: this.reportLostForm.isInjured,
        temperamentTags: this.reportLostForm.temperamentTags,
        goodWithKids:
          this.reportLostForm.goodWithKids !== null
            ? this.reportLostForm.goodWithKids
            : undefined,
        goodWithOtherPets:
          this.reportLostForm.goodWithOtherPets !== null
            ? this.reportLostForm.goodWithOtherPets
            : undefined,
      };

      if (editId) {
        this.lostPetService.update(editId, payload).subscribe({
          next: (updatedReport) => {
            this.isSubmittingReportLost.set(false);
            const meta = getPostTypeMetadata(updatedReport);
            const updatedPhotos = normalizePhotosList(
              updatedReport.photos?.[0],
              updatedReport.photos,
            );
            const [mapped] = buildFeedPosts([], [
              {
                ...updatedReport,
                reporter: updatedReport.reporter || this.authService.currentUser() || undefined,
                colonia:
                  updatedReport.colonia ||
                  this.colonias().find((c) => c.id === updatedReport.coloniaId),
              },
            ]);
            const updatedPost: FeedPost = {
              ...mapped,
              title: meta.title,
              typeBadge: meta.typeBadge,
              badgeClass: meta.badgeClass,
              photoUrl: updatedPhotos[0] || mapped.photoUrl,
              photos: updatedPhotos.length > 0 ? updatedPhotos : mapped.photos,
              activePhotoIndex: 0,
            };
            this.notify.success('¡Publicación actualizada correctamente!');
            this.postUpserted.emit({ mode: 'updated', post: updatedPost, closeModal: true });
          },
          error: (err) => {
            this.isSubmittingReportLost.set(false);
            this.notify.error(err.error?.message || 'Error al actualizar la publicación');
          },
        });
        return;
      }

      if (this.reportLostForm.type === 'EN_ADOPCION') {
        const parsedVaccines = this.reportLostForm.vaccinesText
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean);
        const mappedGender =
          this.reportLostForm.gender === 'Hembra'
            ? 'FEMALE'
            : this.reportLostForm.gender === 'Macho'
              ? 'MALE'
              : undefined;
        const petPayload: Record<string, unknown> = {
          name: this.reportLostForm.petName.trim(),
          species: this.reportLostForm.species,
          breed: this.reportLostForm.breed.trim() || undefined,
          approximateAge: this.reportLostForm.approximateAge.trim() || undefined,
          gender: mappedGender,
          size: this.reportLostForm.size || undefined,
          energyLevel: this.reportLostForm.energyLevel || undefined,
          color: this.reportLostForm.color.trim() || undefined,
          specialMarks: this.reportLostForm.specialMarks.trim() || undefined,
          status: 'DISPONIBLE',
          coloniaId: this.reportLostForm.coloniaId || undefined,
          photoUrl: primaryPhoto,
          photos: finalPhotos,
          rescueStory: `${this.reportLostForm.distinctiveFeatures.trim()} (Ubicación: ${this.reportLostForm.lastSeenLocation.trim()})`,
          temperamentTags: this.reportLostForm.temperamentTags,
          isSterilized: this.reportLostForm.temperamentTags.includes('Esterilizado(a)'),
          isDewormed: !!this.reportLostForm.isDewormed,
          vaccinesList: parsedVaccines.length > 0 ? parsedVaccines : undefined,
          goodWithKids:
            this.reportLostForm.goodWithKids !== null
              ? this.reportLostForm.goodWithKids
              : undefined,
          goodWithOtherPets:
            this.reportLostForm.goodWithOtherPets !== null
              ? this.reportLostForm.goodWithOtherPets
              : undefined,
        };

        this.petService.create(petPayload as any).subscribe({
          next: (createdPet) => {
            this.isSubmittingReportLost.set(false);
            const [newAdoptionPost] = buildFeedPosts(
              [
                {
                  ...createdPet,
                  owner: createdPet.owner || this.authService.currentUser() || undefined,
                  colonia:
                    createdPet.colonia ||
                    this.colonias().find((c) => c.id === createdPet.coloniaId),
                },
              ],
              [],
            );
            this.notify.success('¡Mascota publicada en Adopción con Protocolo de Solicitud activo!');
            this.postUpserted.emit({ mode: 'created', post: newAdoptionPost, closeModal: true });
          },
          error: (err) => {
            this.isSubmittingReportLost.set(false);
            this.notify.error(err.error?.message || 'No se pudo publicar la mascota en adopción');
          },
        });
        return;
      }

      this.lostPetService.create(payload).subscribe({
        next: (newReport) => {
          this.isSubmittingReportLost.set(false);
          this.reportLostSuccess.set(newReport);
          const [newPost] = buildFeedPosts([], [
            {
              ...newReport,
              reporter: newReport.reporter || this.authService.currentUser() || undefined,
              colonia:
                newReport.colonia ||
                this.colonias().find((c) => c.id === newReport.coloniaId),
            },
          ]);
          this.postUpserted.emit({ mode: 'created', post: newPost, closeModal: false });
        },
        error: (err) => {
          this.isSubmittingReportLost.set(false);
          this.notify.error(
            err.error?.message || 'No se pudo registrar la publicación. Por favor intenta de nuevo.',
          );
        },
      });
    };

    const filesToUpload = photoItems.filter((item) => !!item.file).map((item) => item.file!);
    if (filesToUpload.length > 0) {
      this.imageUploadService.uploadMultipleImages(filesToUpload, 'lost-pets').subscribe({
        next: (uploadedUrls) => {
          let uploadIdx = 0;
          const finalUrls: string[] = [];
          for (const item of photoItems) {
            if (item.file) {
              const url = uploadedUrls[uploadIdx++] || item.previewUrl;
              if (url) finalUrls.push(url);
            } else if (item.existingUrl) {
              finalUrls.push(item.existingUrl);
            }
          }
          executeCreation(finalUrls);
        },
        error: (err) => {
          if (err?.message?.includes('Formato o tamaño')) {
            this.isSubmittingReportLost.set(false);
            this.notify.warning('Imagen inválida', err.message);
            return;
          }
          const fallbackUrls = photoItems
            .map((item) => item.existingUrl || item.previewUrl)
            .filter(Boolean);
          executeCreation(fallbackUrls);
        },
      });
    } else {
      executeCreation(
        photoItems.map((item) => item.existingUrl || item.previewUrl).filter(Boolean),
      );
    }
  }
}
