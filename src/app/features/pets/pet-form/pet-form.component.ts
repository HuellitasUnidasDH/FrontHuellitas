import { Component, OnInit, OnDestroy, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PetService } from '../../../core/services/pet.service';
import { GroupService } from '../../../core/services/group.service';
import { ColoniaService } from '../../../core/services/colonia.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ImageUploadService } from '../../../core/services/image-upload.service';
import { AuthService } from '../../../core/services/auth.service';
import { NavigationHistoryService } from '../../../core/services/navigation-history.service';
import { AdoptionStatus, EnergyLevel, PetGender, PetSize } from '../../../core/models/pet.model';
import { Colonia } from '../../../core/models/colonia.model';
import { UserRole } from '../../../core/models/user.model';
import { PetGroup } from '../../../core/models/group.model';
import { CameraController } from '../../../core/utils/camera-controller.util';
import { hasMinimumLevel1Verification } from '../../../core/utils/app-helpers.util';

@Component({
  selector: 'app-pet-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './pet-form.component.html',
})
export class PetFormComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private petService = inject(PetService);
  private groupService = inject(GroupService);
  private coloniaService = inject(ColoniaService);
  private notification = inject(NotificationService);
  private imageUploadService = inject(ImageUploadService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  public navHistory = inject(NavigationHistoryService);

  goBack(): void {
    this.navHistory.goBack(['/pets']);
  }

  PetGender = PetGender;

  readonly commonTemperamentTags = [
    'Cariñoso(a)',
    'Juguetón(a)',
    'Tranquilo(a)',
    'Protector(a)',
    'Bueno con niños',
    'Sociable con perros',
    'Convive con gatos',
    'Aprende rápido',
  ];

  isEditMode = signal(false);
  isSubmitting = signal(false);
  petId = signal<string | null>(null);
  availableGroups = signal<PetGroup[]>([]);
  colonias = signal<Colonia[]>([]);
  galleryPhotos = signal<string[]>([]);
  isUploadingExtraPhoto = signal(false);
  selectedTemperamentTags = signal<string[]>([]);

  photoSource = signal<'FILE' | 'CAMERA' | 'URL'>('FILE');
  photoPreview = signal<string | null>(null);
  selectedPhotoFile = signal<File | null>(null);
  readonly camera = new CameraController();
  isCameraActive = this.camera.isActive;
  cameraError = this.camera.error;
  private loadedPetStatus?: AdoptionStatus;

  hasMinimumLevel1 = computed(() =>
    hasMinimumLevel1Verification(this.authService.currentUser()),
  );

  maxPhotosAllowed = this.authService.maxPhotosAllowed;

  canToggleAdoption = computed(() => {
    if (this.loadedPetStatus === 'ADOPTADA' || this.loadedPetStatus === 'EN_SEGUIMIENTO') {
      return false;
    }
    return this.hasMinimumLevel1() || this.loadedPetStatus === 'DISPONIBLE' || this.loadedPetStatus === 'EN_PROCESO';
  });

  petForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
    species: ['', [Validators.required]],
    breed: [''],
    gender: [null as PetGender | null],
    groupId: [null as string | null],
    coloniaId: [''],
    photoUrl: [''],
    birthDate: [''],
    approximateAge: [''],
    size: [null as PetSize | null],
    energyLevel: [null as EnergyLevel | null],
    weightKg: [null as number | null],
    color: [''],
    specialMarks: [''],
    microchipNumber: [''],
    isSterilized: [false],
    isDewormed: [false],
    goodWithKids: [null as boolean | null],
    goodWithOtherPets: [null as boolean | null],
    vaccinesText: [''],
    isForAdoption: [false],
    rescueStory: [''],
    notes: [''],
  });

  ngOnInit(): void {
    this.loadGroups();
    this.coloniaService.getAll().subscribe({
      next: (cols) => this.colonias.set(cols || []),
      error: () => {},
    });

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.isEditMode.set(true);
      this.petId.set(id);
      this.loadPetData(id);
    }

    if (!this.hasMinimumLevel1()) {
      this.petForm.get('isForAdoption')?.disable({ emitEvent: false });
    }
  }

  loadGroups(): void {
    this.groupService.getAll().subscribe({
      next: (groups) => this.availableGroups.set(groups),
      error: () => {},
    });
  }

  loadPetData(id: string): void {
    this.petService.getById(id).subscribe({
      next: (pet) => {
        const user = this.authService.currentUser();
        const canEdit = user && (user.role === 'ADMIN' || pet.ownerId === user.id);
        if (!canEdit) {
          this.notification.error(
            'Acceso denegado',
            'Solo el dueño registrado o un administrador pueden editar los datos de esta mascota',
          );
          this.router.navigate(['/pets']);
          return;
        }

        this.loadedPetStatus = pet.status;
        this.petForm.patchValue({
          name: pet.name,
          species: pet.species,
          breed: pet.breed || '',
          gender: (pet.gender as PetGender) ?? null,
          groupId: pet.groupId || null,
          coloniaId: pet.coloniaId || '',
          photoUrl: pet.photoUrl || '',
          birthDate: pet.birthDate ? pet.birthDate.substring(0, 10) : '',
          approximateAge: pet.approximateAge || '',
          size: pet.size ?? null,
          energyLevel: pet.energyLevel ?? null,
          weightKg: pet.weightKg ? Number(pet.weightKg) : null,
          color: pet.color || '',
          specialMarks: pet.specialMarks || '',
          microchipNumber: pet.microchipNumber || '',
          isSterilized: pet.isSterilized,
          isDewormed: !!pet.isDewormed,
          goodWithKids: pet.goodWithKids ?? null,
          goodWithOtherPets: pet.goodWithOtherPets ?? null,
          vaccinesText: (pet.vaccinesList || []).join(', '),
          isForAdoption: pet.status === 'DISPONIBLE' || pet.status === 'EN_PROCESO',
          rescueStory: pet.rescueStory || '',
          notes: pet.notes || '',
        });

        this.selectedTemperamentTags.set(pet.temperamentTags || []);
        const existingGallery = (pet.photos && pet.photos.length > 0 ? pet.photos : pet.photoUrl ? [pet.photoUrl] : []).filter(Boolean);
        this.galleryPhotos.set(existingGallery);

        if (this.canToggleAdoption()) {
          this.petForm.get('isForAdoption')?.enable({ emitEvent: false });
        } else {
          this.petForm.get('isForAdoption')?.disable({ emitEvent: false });
        }

        if (pet.photoUrl) {
          this.photoPreview.set(pet.photoUrl);
          this.photoSource.set('URL');
        }
      },
      error: () => {
        this.router.navigate(['/pets']);
      },
    });
  }

  toggleTemperamentTag(tag: string): void {
    this.selectedTemperamentTags.update((curr) =>
      curr.includes(tag) ? curr.filter((t) => t !== tag) : [...curr, tag],
    );
  }

  onAddGalleryPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.notification.warning('Archivo no válido', 'Selecciona una imagen JPG, PNG o WEBP.');
      return;
    }

    this.isUploadingExtraPhoto.set(true);
    this.imageUploadService.uploadImage(file, 'pets').subscribe({
      next: (url) => {
        this.isUploadingExtraPhoto.set(false);
        this.galleryPhotos.update((prev) =>
          prev.length < this.maxPhotosAllowed() ? [...prev, url] : prev,
        );
      },
      error: () => {
        this.isUploadingExtraPhoto.set(false);
        this.notification.error('No se pudo subir la foto adicional');
      },
    });
  }

  removeGalleryPhoto(index: number): void {
    this.galleryPhotos.update((prev) => prev.filter((_, i) => i !== index));
  }

  onPhotoFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.selectedPhotoFile.set(file);
      this.imageUploadService.fileToDataUrl(file).then((preview) => {
        this.photoPreview.set(preview);
      });
    }
  }

  setPhotoSource(source: 'FILE' | 'CAMERA' | 'URL'): void {
    if (source !== 'CAMERA') {
      this.stopCameraStream();
    }
    this.photoSource.set(source);
    if (source === 'CAMERA') {
      void this.startCameraStream();
    }
  }

  async startCameraStream(): Promise<void> {
    return this.camera.start(
      'petFormCameraVideo',
      'Tu navegador no permite vista previa en vivo. Usa el botón "Abrir cámara del teléfono".',
    );
  }

  stopCameraStream(): void {
    this.camera.stop();
  }

  toggleCameraFacingMode(): void {
    this.camera.toggleFacingMode('petFormCameraVideo');
  }

  async capturePhotoFromCamera(): Promise<void> {
    const file = await this.camera.captureToFile(
      'petFormCameraVideo',
      'mascota-camara',
    );
    if (!file) {
      this.notification.warning('Espera un momento', 'La cámara aún se está iniciando.');
      return;
    }
    this.selectedPhotoFile.set(file);
    void this.imageUploadService.fileToDataUrl(file).then((preview) => {
      this.photoPreview.set(preview);
    });
    this.notification.success('Foto capturada', 'La imagen se tomó correctamente desde tu cámara.');
    this.camera.stop();
  }

  ngOnDestroy(): void {
    this.stopCameraStream();
  }

  onSubmit(): void {
    if (this.petForm.invalid) {
      this.petForm.markAllAsTouched();
      this.notification.warning('Falta completar datos obligatorios', 'Revisa los campos resaltados antes de guardar.');
      return;
    }

    this.isSubmitting.set(true);
    const formVal = this.petForm.getRawValue();

    const finalizeSubmission = (finalPhotoUrl?: string) => {
      const parsedVaccines = (formVal.vaccinesText || '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);

      const resolvedStatus: AdoptionStatus =
        this.isEditMode() &&
        this.loadedPetStatus &&
        this.loadedPetStatus !== 'DISPONIBLE' &&
        this.loadedPetStatus !== 'NO_EN_ADOPCION'
          ? this.loadedPetStatus
          : formVal.isForAdoption && this.hasMinimumLevel1()
            ? 'DISPONIBLE'
            : 'NO_EN_ADOPCION';

      const combinedPhotos = Array.from(
        new Set(
          [
            ...(finalPhotoUrl ? [finalPhotoUrl] : []),
            ...this.galleryPhotos(),
          ].filter(Boolean),
        ),
      ).slice(0, this.maxPhotosAllowed());

      const payload: any = {
        name: formVal.name!,
        species: formVal.species!,
        breed: formVal.breed || undefined,
        gender: formVal.gender ?? null,
        size: formVal.size ?? null,
        energyLevel: formVal.energyLevel ?? null,
        groupId: formVal.groupId || null,
        coloniaId: formVal.coloniaId || undefined,
        photoUrl: finalPhotoUrl || combinedPhotos[0] || undefined,
        photos: combinedPhotos.length > 0 ? combinedPhotos : undefined,
        birthDate: formVal.birthDate || undefined,
        approximateAge: formVal.approximateAge?.trim() || undefined,
        weightKg: formVal.weightKg ? Number(formVal.weightKg) : undefined,
        color: formVal.color || undefined,
        specialMarks: formVal.specialMarks?.trim() || undefined,
        microchipNumber: formVal.microchipNumber || undefined,
        isSterilized: !!formVal.isSterilized,
        isDewormed: !!formVal.isDewormed,
        goodWithKids: formVal.goodWithKids ?? null,
        goodWithOtherPets: formVal.goodWithOtherPets ?? null,
        temperamentTags: this.selectedTemperamentTags(),
        vaccinesList: parsedVaccines.length > 0 ? parsedVaccines : undefined,
        status: resolvedStatus,
        rescueStory: formVal.rescueStory?.trim() || undefined,
        notes: formVal.notes || undefined,
      };

      const navigateAfterSave = (savedId: string) => {
        if (resolvedStatus === 'DISPONIBLE' || resolvedStatus === 'EN_PROCESO') {
          this.router.navigate(['/panel-rescatista'], { queryParams: { tab: 'publications' } });
        } else {
          this.router.navigate(['/pets', savedId]);
        }
      };

      if (this.isEditMode() && this.petId()) {
        this.petService.update(this.petId()!, payload).subscribe({
          next: () => {
            this.isSubmitting.set(false);
            this.notification.success('Actualizado', 'Datos de la mascota actualizados exitosamente');
            navigateAfterSave(this.petId()!);
          },
          error: () => this.isSubmitting.set(false),
        });
      } else {
        this.petService.create(payload).subscribe({
          next: (created) => {
            this.isSubmitting.set(false);
            this.notification.success('Registrado', 'Mascota registrada correctamente');
            navigateAfterSave(created.id);
          },
          error: () => this.isSubmitting.set(false),
        });
      }
    };

    if ((this.photoSource() === 'FILE' || this.photoSource() === 'CAMERA') && this.selectedPhotoFile()) {
      this.imageUploadService.uploadImage(this.selectedPhotoFile()!, 'pets').subscribe({
        next: (uploadedUrl) => {
          finalizeSubmission(uploadedUrl);
        },
        error: () => {
          // Fallback to data preview if any network issue
          finalizeSubmission(this.photoPreview() || undefined);
        },
      });
    } else {
      const url = formVal.photoUrl?.trim() || this.photoPreview() || undefined;
      finalizeSubmission(url);
    }
  }
}

