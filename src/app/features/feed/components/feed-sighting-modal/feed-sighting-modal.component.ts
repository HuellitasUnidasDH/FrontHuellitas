import { Component, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LostPetReport, PetSighting } from '../../../../core/models/lost-pet.model';
import { AuthService } from '../../../../core/services/auth.service';
import { ImageUploadService } from '../../../../core/services/image-upload.service';
import { LostPetService } from '../../../../core/services/lost-pet.service';
import { ColoniaService } from '../../../../core/services/colonia.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { findProfanityMatch } from '../../../../core/utils/content-moderation.util';
import { CameraController } from '../../../../core/utils/camera-controller.util';
import { getSightingQuickChips } from '../../feed-mapper.util';
import { LocationPickerMapComponent } from '../../../../shared/components/location-picker-map/location-picker-map.component';

@Component({
  selector: 'app-feed-sighting-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, LocationPickerMapComponent],
  templateUrl: './feed-sighting-modal.component.html',
})
export class FeedSightingModalComponent implements OnDestroy {
  private readonly lostPetService = inject(LostPetService);
  private readonly coloniaService = inject(ColoniaService);
  private readonly authService = inject(AuthService);
  private readonly imageUploadService = inject(ImageUploadService);
  private readonly notify = inject(NotificationService);

  report = input.required<LostPetReport>();
  closed = output<void>();
  sightingCreated = output<PetSighting>();

  readonly camera = new CameraController();
  readonly isSubmitting = signal(false);
  readonly attempted = signal(false);
  readonly photoSource = signal<'FILE' | 'CAMERA' | 'URL'>('FILE');
  readonly photoPreview = signal<string | null>(null);
  readonly selectedFile = signal<File | null>(null);
  readonly detectedAddressHint = signal<string | null>(null);
  private lastAutoFilledLocation = '';
  private reverseGeocodeTimer: ReturnType<typeof setTimeout> | null = null;

  readonly quickChips = computed(() => getSightingQuickChips(this.report().type));

  form = {
    locationDescription: '',
    latitude: null as number | null,
    longitude: null as number | null,
    photoUrl: '',
    additionalNotes: '',
  };

  onCoordinatesChange(coords: {
    latitude: number | null;
    longitude: number | null;
  }): void {
    this.form.latitude = coords.latitude;
    this.form.longitude = coords.longitude;

    if (this.reverseGeocodeTimer) {
      clearTimeout(this.reverseGeocodeTimer);
      this.reverseGeocodeTimer = null;
    }

    if (coords.latitude === null || coords.longitude === null) {
      this.detectedAddressHint.set(null);
      return;
    }

    const lat = coords.latitude;
    const lng = coords.longitude;
    this.reverseGeocodeTimer = setTimeout(() => {
      if (typeof this.coloniaService.reverseGeocode !== 'function') return;
      this.coloniaService.reverseGeocode(lat, lng).subscribe({
        next: (res) => {
          if (!res) return;
          const label = [res.street, res.coloniaName || res.rawColonia]
            .filter(Boolean)
            .join(', ');
          if (!label) return;
          this.detectedAddressHint.set(label);
          const current = this.form.locationDescription.trim();
          if (!current || current === this.lastAutoFilledLocation) {
            this.form.locationDescription = label;
            this.lastAutoFilledLocation = label;
          }
        },
        error: () => {},
      });
    }, 350);
  }

  ngOnDestroy(): void {
    if (this.reverseGeocodeTimer) {
      clearTimeout(this.reverseGeocodeTimer);
      this.reverseGeocodeTimer = null;
    }
    this.camera.stop();
    this.revokeBlobPreview();
  }

  close(): void {
    this.camera.stop();
    this.revokeBlobPreview();
    this.closed.emit();
  }

  selectQuickChip(chip: string): void {
    this.form.locationDescription = chip;
  }

  setPhotoSource(source: 'FILE' | 'CAMERA' | 'URL'): void {
    if (source !== 'CAMERA') {
      this.camera.stop();
    }
    this.photoSource.set(source);
    if (source === 'CAMERA') {
      void this.startCamera();
    }
  }

  startCamera(): Promise<void> {
    return this.camera.start(
      'sightingCameraVideo',
      'Tu navegador no permite vista previa en vivo. Usa el botón "Abrir cámara del teléfono" de abajo.',
    );
  }

  async captureFromCamera(): Promise<void> {
    const file = await this.camera.captureToFile('sightingCameraVideo', 'avistamiento');
    if (!file) {
      this.notify.warning('La cámara aún se está iniciando, intenta en un segundo.');
      return;
    }
    this.selectedFile.set(file);
    const preview = await this.imageUploadService.fileToDataUrl(file);
    this.revokeBlobPreview();
    this.photoPreview.set(preview);
    this.notify.success('Foto de evidencia capturada');
    this.camera.stop();
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;
    this.selectedFile.set(file);
    void this.imageUploadService.fileToDataUrl(file).then((preview) => {
      this.revokeBlobPreview();
      this.photoPreview.set(preview);
    });
  }

  submit(): void {
    this.attempted.set(true);
    const report = this.report();
    if (!this.form.locationDescription.trim()) {
      this.notify.warning(
        'Completa el campo obligatorio',
        'Indica dónde viste a la mascota o el apoyo que deseas ofrecer.',
      );
      return;
    }
    if (
      findProfanityMatch(this.form.locationDescription) ||
      findProfanityMatch(this.form.additionalNotes)
    ) {
      this.notify.warning(
        'Lenguaje no permitido',
        'Por favor mantén un lenguaje respetuoso en tu reporte de bitácora.',
      );
      return;
    }

    this.isSubmitting.set(true);

    const executeSighting = (photoUrl?: string) => {
      const payload = {
        locationDescription: this.form.locationDescription.trim().slice(0, 245),
        latitude: this.form.latitude,
        longitude: this.form.longitude,
        photoUrl: photoUrl || undefined,
        additionalNotes: this.form.additionalNotes.trim() || undefined,
      };

      this.lostPetService.addSighting(report.id, payload).subscribe({
        next: (createdSighting) => {
          this.isSubmitting.set(false);
          const currentUser = this.authService.currentUser();
          const enriched: PetSighting = {
            ...createdSighting,
            id: createdSighting?.id || `sighting-${Date.now()}`,
            reportId: report.id,
            notifierId: createdSighting?.notifierId || currentUser?.id,
            notifier: createdSighting?.notifier || currentUser || undefined,
            locationDescription:
              createdSighting?.locationDescription || payload.locationDescription,
            latitude: createdSighting?.latitude ?? payload.latitude,
            longitude: createdSighting?.longitude ?? payload.longitude,
            additionalNotes:
              createdSighting?.additionalNotes ?? payload.additionalNotes,
            photoUrl: createdSighting?.photoUrl ?? payload.photoUrl,
            createdAt: createdSighting?.createdAt || new Date().toISOString(),
          };
          this.camera.stop();
          this.revokeBlobPreview();
          this.sightingCreated.emit(enriched);
        },
        error: (err) => {
          this.isSubmitting.set(false);
          const msg =
            err?.error?.message ||
            'No se pudo guardar el reporte. Verifica tu sesión e intenta de nuevo.';
          this.notify.error(Array.isArray(msg) ? msg.join(', ') : msg);
        },
      });
    };

    const file = this.selectedFile();
    if ((this.photoSource() === 'FILE' || this.photoSource() === 'CAMERA') && file) {
      this.imageUploadService.uploadImage(file, 'sightings').subscribe({
        next: (uploadedUrl) => executeSighting(uploadedUrl),
        error: (err) => {
          if (err?.message?.includes('Formato o tamaño')) {
            this.isSubmitting.set(false);
            this.notify.warning('Imagen inválida', err.message);
            return;
          }
          executeSighting(this.photoPreview() || undefined);
        },
      });
    } else {
      const url = this.form.photoUrl?.trim() || this.photoPreview() || undefined;
      executeSighting(url);
    }
  }

  private revokeBlobPreview(): void {
    const preview = this.photoPreview();
    if (preview && preview.startsWith('blob:') && typeof URL !== 'undefined') {
      try {
        URL.revokeObjectURL(preview);
      } catch {
        // ignore
      }
    }
  }
}
