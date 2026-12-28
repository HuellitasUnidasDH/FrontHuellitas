import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { PetService } from '../../../core/services/pet.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ScrollLockService } from '../../../core/services/scroll-lock.service';
import { NavigationHistoryService } from '../../../core/services/navigation-history.service';
import { compressAndResizeImage } from '../../../core/utils/image-compressor.util';
import { Pet } from '../../../core/models/pet.model';
import { MedicalRecord } from '../../../core/models/medical-record.model';
import { PetMoment } from '../../../core/models/pet-moment.model';
import { UserRole } from '../../../core/models/user.model';
import { formatPetGenderLabel } from '../../../core/utils/app-helpers.util';

@Component({
  selector: 'app-pet-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, ReactiveFormsModule],
  templateUrl: './pet-detail.component.html',
})
export class PetDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);

  formatGender(gender?: string | null): string {
    return formatPetGenderLabel(gender, '');
  }
  private petService = inject(PetService);
  private notification = inject(NotificationService);
  private confirmService = inject(ConfirmService);
  private scrollLock = inject(ScrollLockService);
  navHistory = inject(NavigationHistoryService);
  authService = inject(AuthService);

  goBack(): void {
    this.navHistory.goBack(['/pets']);
  }

  pet = signal<Pet | null>(null);
  medicalRecords = signal<MedicalRecord[]>([]);
  moments = signal<PetMoment[]>([]);
  isLoading = signal(true);

  // Tabs
  activeTab = signal<'moments' | 'records'>('moments');

  // Modals & States
  showAddRecordModal = signal(false);
  showAddMomentModal = signal(false);
  isUploadingMoment = signal(false);
  isCompressingImage = signal(false);
  momentAttempted = signal(false);
  recordAttempted = signal(false);
  selectedMomentForLightbox = signal<PetMoment | null>(null);

  // Moment File Upload & Dual Source (File or URL)
  momentPhotoSource = signal<'FILE' | 'URL'>('FILE');
  momentUrlInput = signal<string>('');
  selectedFile = signal<File | null>(null);
  imagePreview = signal<string | null>(null);

  get isVetOrAdmin(): boolean {
    const role = this.authService.currentUser()?.role;
    return role === UserRole.VETERINARIAN || role === UserRole.ADMIN;
  }

  get canEditPet(): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;
    if (user.role === UserRole.ADMIN) return true;
    return this.pet()?.ownerId === user.id;
  }

  recordForm = this.fb.group({
    visitDate: [new Date().toISOString().substring(0, 10), [Validators.required]],
    reason: ['', [Validators.required]],
    diagnosis: ['', [Validators.required]],
    treatment: ['', [Validators.required]],
    prescriptions: [''],
    nextAppointmentDate: [''],
  });

  momentForm = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(100)]],
    momentDate: [new Date().toISOString().substring(0, 10), [Validators.required]],
    description: [''],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadPet(id);
    }
  }

  loadPet(id: string): void {
    this.isLoading.set(true);
    this.petService.getById(id).subscribe({
      next: (data) => {
        this.pet.set(data);
        this.loadRecords(id);
        this.loadMoments(id);
      },
      error: () => this.isLoading.set(false),
    });
  }

  loadRecords(petId: string): void {
    this.petService.getMedicalRecords(petId).subscribe({
      next: (records) => {
        this.medicalRecords.set(records);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  loadMoments(petId: string): void {
    this.petService.getMoments(petId).subscribe({
      next: (moments) => {
        this.moments.set(moments);
      },
      error: () => {},
    });
  }

  ngOnDestroy(): void {
    this.lockBodyScroll(false);
    if (this.imagePreview() && this.imagePreview()!.startsWith('blob:')) {
      URL.revokeObjectURL(this.imagePreview()!);
    }
  }

  private lockBodyScroll(locked: boolean): void {
    if (locked) {
      this.scrollLock.lock('pet-detail-modal');
    } else {
      this.scrollLock.unlock('pet-detail-modal');
    }
  }

  // ==========================================
  // MOMENTOS / RECUERDOS (Supabase Storage)
  // ==========================================

  openAddMomentModal(): void {
    this.momentAttempted.set(false);
    this.momentForm.reset({
      title: '',
      description: '',
      momentDate: new Date().toISOString().substring(0, 10),
    });
    this.removeSelectedFile();
    this.showAddMomentModal.set(true);
    this.lockBodyScroll(true);
  }

  closeAddMomentModal(): void {
    this.showAddMomentModal.set(false);
    this.lockBodyScroll(false);
    this.momentUrlInput.set('');
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const rawFile = input.files[0];

    // Validar tipo
    if (!rawFile.type.startsWith('image/')) {
      this.notification.error('Archivo no válido', 'Debes seleccionar una imagen (JPG, PNG, WEBP)');
      return;
    }

    // Validar tamaño inicial (máximo 25 MB antes de compresión)
    if (rawFile.size > 25 * 1024 * 1024) {
      this.notification.error('Imagen muy grande', 'El archivo no puede superar los 25 MB');
      return;
    }

    // Liberar URL anterior para evitar fugas de memoria
    if (this.imagePreview() && this.imagePreview()!.startsWith('blob:')) {
      URL.revokeObjectURL(this.imagePreview()!);
    }

    this.isCompressingImage.set(true);

    try {
      // Redimensionar y comprimir instantáneamente en el cliente a max 1600px y calidad 82%
      // Reduce fotos de 15MB a ~250KB con nitidez profesional, eliminando la saturación de GPU
      const result = await compressAndResizeImage(rawFile, 1600, 1600, 0.82);
      this.selectedFile.set(result.file);
      this.imagePreview.set(result.objectUrl);
    } catch (err) {
      console.error('Error optimizando imagen:', err);
      const fallbackUrl = URL.createObjectURL(rawFile);
      this.selectedFile.set(rawFile);
      this.imagePreview.set(fallbackUrl);
    } finally {
      this.isCompressingImage.set(false);
    }
  }

  removeSelectedFile(): void {
    if (this.imagePreview() && this.imagePreview()!.startsWith('blob:')) {
      URL.revokeObjectURL(this.imagePreview()!);
    }
    this.selectedFile.set(null);
    this.imagePreview.set(null);
  }

  onSubmitMoment(): void {
    this.momentAttempted.set(true);
    this.momentForm.markAllAsTouched();
    const isFileSource = this.momentPhotoSource() === 'FILE';
    const hasPhoto = isFileSource ? !!this.selectedFile() : !!this.momentUrlInput().trim();
    if (this.momentForm.invalid || !hasPhoto || !this.pet()) {
      this.notification.warning('Faltan datos del recuerdo', 'Adjunta la fotografía e indica el título y la fecha para guardar.');
      return;
    }

    const val = this.momentForm.value;
    const formData = new FormData();
    if (isFileSource && this.selectedFile()) {
      formData.append('file', this.selectedFile()!);
    } else {
      formData.append('photoUrl', this.momentUrlInput().trim());
    }
    formData.append('title', val.title!);
    formData.append('momentDate', val.momentDate!);
    if (val.description) {
      formData.append('description', val.description);
    }

    this.isUploadingMoment.set(true);
    this.petService.addMoment(this.pet()!.id, formData).subscribe({
      next: () => {
        this.notification.success('¡Momento Inmortalizado!', 'El recuerdo fotográfico se guardó exitosamente');
        this.closeAddMomentModal();
        this.isUploadingMoment.set(false);
        this.removeSelectedFile();
        this.momentUrlInput.set('');
        this.loadMoments(this.pet()!.id);
      },
      error: (err) => {
        this.isUploadingMoment.set(false);
        const msg = err.error?.message || 'No se pudo guardar la fotografía. Intenta de nuevo.';
        this.notification.error('Error al guardar', msg);
      },
    });
  }

  async onDeleteMoment(moment: PetMoment, event: Event): Promise<void> {
    event.stopPropagation();
    const confirmed = await this.confirmService.confirm({
      title: 'Eliminar recuerdo',
      message: `¿Estás seguro de que deseas eliminar el recuerdo "${moment.title}"?`,
      submessage: 'Esta fotografía y momento se eliminarán de la galería de tu mascota.',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    this.petService.deleteMoment(moment.id).subscribe({
      next: () => {
        this.notification.success('Recuerdo eliminado', 'Se ha eliminado de la galería');
        this.loadMoments(this.pet()!.id);
      },
      error: () => {
        this.notification.error('Error', 'No se pudo eliminar el recuerdo');
      },
    });
  }

  openLightbox(moment: PetMoment): void {
    this.selectedMomentForLightbox.set(moment);
    this.lockBodyScroll(true);
  }

  closeLightbox(): void {
    this.selectedMomentForLightbox.set(null);
    this.lockBodyScroll(false);
  }

  // ==========================================
  // EXPEDIENTE MÉDICO
  // ==========================================

  openAddRecordModal(): void {
    this.recordAttempted.set(false);
    this.showAddRecordModal.set(true);
    this.lockBodyScroll(true);
  }

  closeAddRecordModal(): void {
    this.showAddRecordModal.set(false);
    this.lockBodyScroll(false);
  }

  onSubmitRecord(): void {
    this.recordAttempted.set(true);
    this.recordForm.markAllAsTouched();
    if (this.recordForm.invalid || !this.pet()) {
      this.notification.warning('Campos obligatorios', 'Completa la fecha, motivo, diagnóstico y tratamiento de la consulta.');
      return;
    }

    const val = this.recordForm.value;
    const payload = {
      petId: this.pet()!.id,
      visitDate: val.visitDate!,
      reason: val.reason!,
      diagnosis: val.diagnosis!,
      treatment: val.treatment!,
      prescriptions: val.prescriptions || undefined,
      nextAppointmentDate: val.nextAppointmentDate || undefined,
    };

    this.petService.createMedicalRecord(payload).subscribe({
      next: () => {
        this.notification.success('Consulta Guardada', 'El expediente clínico fue actualizado');
        this.closeAddRecordModal();
        this.recordForm.reset({
          visitDate: new Date().toISOString().substring(0, 10),
        });
        this.loadRecords(this.pet()!.id);
      },
      error: () => {
        this.notification.error('Error', 'No se pudo registrar la consulta médica');
      },
    });
  }
}
