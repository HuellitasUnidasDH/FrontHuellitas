import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { UserService, UserPublications } from '../../core/services/user.service';
import { ColoniaService } from '../../core/services/colonia.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  validateDisplayName,
  validatePhoneNumber,
} from '../../core/utils/content-moderation.util';
import { ImageUploadService } from '../../core/services/image-upload.service';
import { PetService } from '../../core/services/pet.service';
import { LostPetService } from '../../core/services/lost-pet.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ScrollLockService } from '../../core/services/scroll-lock.service';
import { NavigationHistoryService } from '../../core/services/navigation-history.service';
import { User, UserRole } from '../../core/models/user.model';
import { Colonia } from '../../core/models/colonia.model';
import { formatExactDateTime as formatSharedExactDateTime } from '../../core/utils/app-helpers.util';
import { LostPetReport, LostPetStatus } from '../../core/models/lost-pet.model';
import { BRAND_CONFIG } from '../../core/constants/brand.constants';
import { getStageMeta } from '../adoptions/shared/adoption-helpers.util';
import { AdoptionRequestStatus } from '../../core/models/adoption.model';

type ProfileTab = 'PETS' | 'LOST' | 'ADOPTIONS';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './profile.component.html',
})
export class ProfileComponent implements OnInit, OnDestroy {
  brand = BRAND_CONFIG;
  authService = inject(AuthService);
  userService = inject(UserService);
  coloniaService = inject(ColoniaService);
  imageUploadService = inject(ImageUploadService);
  petService = inject(PetService);
  lostPetService = inject(LostPetService);
  notify = inject(NotificationService);
  confirmService = inject(ConfirmService);
  private scrollLock = inject(ScrollLockService);
  public navHistory = inject(NavigationHistoryService);

  user = signal<User | null>(null);
  publications = signal<UserPublications | null>(null);
  colonias = signal<Colonia[]>([]);
  isLoading = signal<boolean>(true);
  isSaving = signal<boolean>(false);

  activeTab = signal<ProfileTab>('PETS');

  isEditModalOpen = signal<boolean>(false);
  isPhotoModalOpen = signal<boolean>(false);
  profileAttempted = signal<boolean>(false);
  photoAttempted = signal<boolean>(false);

  quickPhotoSource = signal<'FILE' | 'URL'>('FILE');
  selectedQuickFile = signal<File | null>(null);
  quickPhotoPreview = signal<string | null>(null);
  quickPhotoUrl = '';

  editPhotoSource = signal<'FILE' | 'URL'>('FILE');
  selectedEditFile = signal<File | null>(null);
  editFormPhotoPreview = signal<string | null>(null);

  editForm = {
    fullName: '',
    phone: '',
    profilePhotoUrl: '',
    coloniaId: '',
  };

  verificationLevel = computed(() => this.user()?.verificationLevel ?? 0);

  isRescuerOrAdmin = computed(() => {
    const role = this.user()?.role;
    return (
      role === UserRole.ADMIN ||
      role === UserRole.RESCATISTA_VERIFICADO ||
      role === UserRole.ALBERGUE
    );
  });

  constructor() {
    effect(() => {
      const modalOpen = this.isEditModalOpen() || this.isPhotoModalOpen();
      this.scrollLock.setLocked('profile-modal', modalOpen);
    });
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isPhotoModalOpen()) {
      this.closePhotoModal();
    } else if (this.isEditModalOpen()) {
      this.closeEditModal();
    }
  }

  ngOnInit(): void {
    this.loadProfile();
    this.loadColonias();
    this.loadPublications();
  }

  goBack(): void {
    this.navHistory.goBack(['/']);
  }

  async confirmLogout(): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: 'Cerrar sesión',
      message: '¿Deseas cerrar tu sesión actual en este dispositivo?',
      confirmText: 'Cerrar sesión',
      cancelText: 'Seguir aquí',
      type: 'warning',
    });
    if (confirmed) {
      this.authService.logout();
    }
  }

  loadProfile(): void {
    this.userService.getProfile().subscribe({
      next: (u) => {
        this.user.set(u);
        this.editForm = {
          fullName: u.fullName || '',
          phone: u.phone || '',
          profilePhotoUrl: u.profilePhotoUrl || '',
          coloniaId: u.coloniaId || '',
        };
        this.quickPhotoUrl = u.profilePhotoUrl || '';
        this.quickPhotoPreview.set(u.profilePhotoUrl || null);
        this.editFormPhotoPreview.set(u.profilePhotoUrl || null);
      },
      error: () => {
        const u = this.authService.currentUser();
        this.user.set(u);
        if (u) {
          this.quickPhotoUrl = u.profilePhotoUrl || '';
          this.quickPhotoPreview.set(u.profilePhotoUrl || null);
        }
      },
    });
  }

  loadColonias(): void {
    this.coloniaService.getAll().subscribe({
      next: (cols) => this.colonias.set(cols),
      error: () => {},
    });
  }

  loadPublications(): void {
    this.isLoading.set(true);
    this.userService.getMyPublications().subscribe({
      next: (pubs) => {
        this.publications.set(pubs);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }

  openEditModal(): void {
    this.profileAttempted.set(false);
    const u = this.user();
    if (u) {
      this.editForm = {
        fullName: u.fullName || '',
        phone: u.phone || '',
        profilePhotoUrl: u.profilePhotoUrl || '',
        coloniaId: u.coloniaId || '',
      };
      this.selectedEditFile.set(null);
      this.editFormPhotoPreview.set(u.profilePhotoUrl || null);
    }
    this.isEditModalOpen.set(true);
  }

  closeEditModal(): void {
    this.isEditModalOpen.set(false);
  }

  openPhotoModal(): void {
    this.photoAttempted.set(false);
    const u = this.user();
    this.quickPhotoUrl = u?.profilePhotoUrl || '';
    this.quickPhotoPreview.set(u?.profilePhotoUrl || null);
    this.selectedQuickFile.set(null);
    this.isPhotoModalOpen.set(true);
  }

  closePhotoModal(): void {
    this.isPhotoModalOpen.set(false);
  }

  async onQuickPhotoFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];
    this.selectedQuickFile.set(file);
    const dataUrl = await this.imageUploadService.fileToDataUrl(file);
    this.quickPhotoPreview.set(dataUrl);
  }

  async onEditPhotoFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];
    this.selectedEditFile.set(file);
    const dataUrl = await this.imageUploadService.fileToDataUrl(file);
    this.editFormPhotoPreview.set(dataUrl);
  }

  editPhoneDigitsCount(): number {
    return (this.editForm.phone || '').replace(/\D/g, '').length;
  }

  fullNameModerationError(): string | null {
    if (!this.editForm.fullName.trim()) return null;
    const check = validateDisplayName(this.editForm.fullName, {
      allowAdminLabel: this.authService.isAdmin(),
    });
    return check.valid ? null : check.reason || 'Nombre no permitido.';
  }

  phoneValidationError(): string | null {
    const raw = (this.editForm.phone || '').trim();
    if (!raw) return null;
    const check = validatePhoneNumber(raw, { required: false });
    return check.valid ? null : check.reason || 'Teléfono inválido.';
  }

  isPhoneInvalid(): boolean {
    return Boolean(this.phoneValidationError());
  }

  saveProfile(): void {
    this.profileAttempted.set(true);
    if (!this.editForm.fullName.trim() || this.isPhoneInvalid()) {
      return;
    }

    const nameCheck = validateDisplayName(this.editForm.fullName, {
      allowAdminLabel: this.authService.isAdmin(),
    });
    if (!nameCheck.valid) {
      this.notify.warning('Nombre no permitido', nameCheck.reason || 'Usa un nombre apropiado.');
      return;
    }

    this.isSaving.set(true);
    const file = this.selectedEditFile();
    if (file && this.editPhotoSource() === 'FILE') {
      this.imageUploadService.uploadImage(file, 'profiles').subscribe({
        next: (uploadedUrl) => {
          this.editForm.profilePhotoUrl = uploadedUrl;
          this.executeSaveProfile();
        },
        error: () => {
          this.isSaving.set(false);
          this.notify.error('No se pudo procesar la fotografía de perfil');
        },
      });
    } else {
      this.executeSaveProfile();
    }
  }

  private executeSaveProfile(): void {
    const payload = {
      fullName: this.editForm.fullName.trim(),
      phone: this.editForm.phone.trim() || undefined,
      profilePhotoUrl: this.editForm.profilePhotoUrl.trim() || undefined,
      coloniaId: this.editForm.coloniaId || undefined,
    };

    this.userService.updateProfile(payload).subscribe({
      next: (updatedUser) => {
        this.isSaving.set(false);
        this.user.set(updatedUser);
        this.closeEditModal();
        this.notify.success('Perfil actualizado exitosamente');
        this.authService.updateCurrentUser(updatedUser);
      },
      error: (err) => {
        this.isSaving.set(false);
        this.notify.error(err.error?.message || 'Error al actualizar el perfil');
      },
    });
  }

  savePhotoOnly(): void {
    this.photoAttempted.set(true);
    if (this.quickPhotoSource() === 'FILE') {
      const file = this.selectedQuickFile();
      if (!file) return;
      this.isSaving.set(true);
      this.imageUploadService.uploadImage(file, 'profiles').subscribe({
        next: (photoUrl) => this.persistPhotoUrl(photoUrl),
        error: () => {
          this.isSaving.set(false);
          this.notify.error('No se pudo procesar la fotografía');
        },
      });
    } else {
      if (!this.quickPhotoUrl.trim()) return;
      this.isSaving.set(true);
      this.persistPhotoUrl(this.quickPhotoUrl.trim());
    }
  }

  private persistPhotoUrl(url: string): void {
    this.userService.updateProfile({ profilePhotoUrl: url }).subscribe({
      next: (updatedUser) => {
        this.isSaving.set(false);
        this.user.set(updatedUser);
        this.closePhotoModal();
        this.notify.success('Foto de perfil actualizada exitosamente');
        this.authService.updateCurrentUser(updatedUser);
      },
      error: (err) => {
        this.isSaving.set(false);
        this.notify.error(err.error?.message || 'Error al actualizar la foto');
      },
    });
  }

  async markReportResolved(report: LostPetReport): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: 'Marcar reporte como resuelto',
      message: `¿Confirmas que "${report.petName}" ya fue reencontrado o atendido con éxito?`,
      submessage: 'El reporte pasará a estado Resuelta / Reencontrada para avisar a la comunidad.',
      confirmText: 'Sí, marcar resuelta',
      cancelText: 'Cancelar',
      type: 'info',
    });
    if (!confirmed) return;

    this.lostPetService.updateStatus(report.id, 'REENCONTRADA' as LostPetStatus).subscribe({
      next: (updated) => {
        this.publications.update((pubs) => {
          if (!pubs) return pubs;
          return {
            ...pubs,
            lostReports: pubs.lostReports.map((r) => (r.id === report.id ? { ...r, status: updated.status } : r)),
          };
        });
        this.notify.success('¡Qué buena noticia! Reporte marcado como resuelto');
      },
      error: (err) => {
        this.notify.error(err.error?.message || 'No se pudo actualizar el estado del reporte');
      },
    });
  }

  async deactivatePet(id: string): Promise<void> {
    const pet = this.publications()?.pets.find((p) => p.id === id);
    const petName = pet?.name ? `"${pet.name}"` : 'esta mascota';

    const confirmed = await this.confirmService.confirm({
      title: 'Dar de baja adopción',
      message: `¿Deseas dar de baja y desactivar la publicación de adopción de ${petName}?`,
      submessage: 'Dejará de aparecer en el catálogo público y en el muro comunitario, pero se mantendrá archivada en el sistema.',
      confirmText: 'Sí, dar de baja',
      cancelText: 'Cancelar',
      type: 'danger',
    });
    if (!confirmed) return;

    this.petService.delete(id).subscribe({
      next: () => {
        this.publications.update((pubs) => {
          if (!pubs) return pubs;
          return {
            ...pubs,
            pets: pubs.pets.filter((p) => p.id !== id),
          };
        });
        this.notify.success('Publicación de mascota desactivada y archivada');
      },
      error: (err) => {
        this.notify.error(err.error?.message || 'Error al desactivar la publicación');
      },
    });
  }

  async deactivateLostReport(id: string): Promise<void> {
    const report = this.publications()?.lostReports.find((r) => r.id === id);
    const reportTitle = report?.petName ? `"${report.petName}"` : 'este reporte';

    const confirmed = await this.confirmService.confirm({
      title: 'Dar de baja reporte',
      message: `¿Deseas dar de baja y desactivar el reporte de ${reportTitle}?`,
      submessage: 'Dejará de mostrarse en el muro comunitario y alertas públicas, preservando su registro en el sistema.',
      confirmText: 'Sí, dar de baja',
      cancelText: 'Cancelar',
      type: 'danger',
    });
    if (!confirmed) return;

    this.lostPetService.delete(id).subscribe({
      next: () => {
        this.publications.update((pubs) => {
          if (!pubs) return pubs;
          return {
            ...pubs,
            lostReports: pubs.lostReports.filter((r) => r.id !== id),
          };
        });
        this.notify.success('Reporte desactivado y archivado correctamente');
      },
      error: (err) => {
        this.notify.error(err.error?.message || 'Error al desactivar el reporte');
      },
    });
  }

  ngOnDestroy(): void {
    this.scrollLock.unlock('profile-modal');
  }

  getInitials(name?: string): string {
    if (!name) return 'H';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  getRoleBadge(role?: UserRole): string {
    switch (role) {
      case UserRole.ADMIN:
        return 'Administrador';
      case UserRole.RESCATISTA_VERIFICADO:
        return 'Rescatista Verificado';
      case UserRole.ALBERGUE:
        return 'Albergue / Refugio';
      case UserRole.CLINICA_ALIADA:
        return 'Clínica Aliada';
      case UserRole.ADOPTANTE_VERIFICADO:
        return 'Adoptante Verificado';
      case UserRole.VETERINARIAN:
        return 'Médico Veterinario';
      default:
        return 'Ciudadano / Tutor';
    }
  }

  getPetStatusLabel(status?: string): string {
    switch (status) {
      case 'DISPONIBLE':
        return 'Disponible';
      case 'EN_PROCESO':
        return 'En proceso';
      case 'ADOPTADA':
        return 'Adoptada';
      case 'EN_SEGUIMIENTO':
        return 'En seguimiento';
      case 'NO_EN_ADOPCION':
        return 'Expediente privado';
      default:
        return status || 'Disponible';
    }
  }

  getLostTypeLabel(type?: string): string {
    switch (type) {
      case 'ANIMAL_HERIDO':
        return 'Animal herido';
      case 'EN_RESGUARDO':
        return 'En resguardo';
      case 'EN_ADOPCION':
        return 'En adopción';
      case 'CAMPANA_COMUNITARIA':
        return 'Campaña';
      case 'SE_BUSCA':
      case 'EXTRAVIADA':
        return 'Se busca';
      case 'ENCONTRADA_EN_CALLE':
        return 'Encontrada';
      default:
        return 'Reporte';
    }
  }

  getLostStatusLabel(status?: string): string {
    switch (status) {
      case 'REENCONTRADA':
        return 'Resuelta';
      case 'CERRADO':
        return 'Cerrada';
      case 'AVISTADA_RECIENTEMENTE':
        return 'Con avistamiento';
      default:
        return 'Activa';
    }
  }

  adoptionStageMeta(status?: string) {
    return getStageMeta((status || 'PENDIENTE') as AdoptionRequestStatus);
  }

  formatExactDateTime(dateStr?: string): string {
    return formatSharedExactDateTime(dateStr);
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric' });
  }
}
