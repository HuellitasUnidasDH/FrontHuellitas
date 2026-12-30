import { Component, HostListener, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { PetService } from '../../../core/services/pet.service';
import { AdoptionService } from '../../../core/services/adoption.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { DirectMessageService } from '../../../core/services/direct-message.service';
import { ScrollLockService } from '../../../core/services/scroll-lock.service';
import { NavigationHistoryService } from '../../../core/services/navigation-history.service';
import { SeoService } from '../../../core/services/seo.service';
import { Pet } from '../../../core/models/pet.model';
import { PublicationComment } from '../../../core/models/lost-pet.model';
import { UserRole } from '../../../core/models/user.model';
import { AdoptionRequest, CreateAdoptionRequestPayload } from '../../../core/models/adoption.model';
import { ConfirmService } from '../../../core/services/confirm.service';
import { getStageMeta } from '../../adoptions/shared/adoption-helpers.util';
import { AdoptionRequestFormComponent } from '../../adoptions/shared/adoption-request-form.component';
import { ReportContentModalComponent } from '../../../shared/components/report-content-modal/report-content-modal.component';
import {
  QuickSanctionEvent,
  QuickSanctionModalComponent,
} from '../../../shared/components/quick-sanction-modal/quick-sanction-modal.component';
import { ContentReportReason, ReportTargetType } from '../../../core/services/moderation.service';
import {
  PosterQrModalComponent,
  PosterQrPayload,
} from '../../../shared/components/poster-qr-modal/poster-qr-modal.component';
import { BRAND_CONFIG } from '../../../core/constants/brand.constants';
import {
  buildFacebookShareUrl,
  buildWhatsAppUrl,
  formatExactDateTime,
  formatPetEnergyLabel,
  formatPetGenderLabel,
  formatPetSizeLabel,
  isPrivilegedRescuerRole,
  openExternalSafe,
  sanitizeHttpUrl,
} from '../../../core/utils/app-helpers.util';

@Component({
  selector: 'app-pet-public-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    RouterModule,
    FormsModule,
    AdoptionRequestFormComponent,
    ReportContentModalComponent,
    QuickSanctionModalComponent,
    PosterQrModalComponent,
  ],
  templateUrl: './pet-public-detail.component.html',
})
export class PetPublicDetailComponent implements OnInit, OnDestroy {
  brand = BRAND_CONFIG;
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private petService = inject(PetService);
  private adoptionService = inject(AdoptionService);
  public authService = inject(AuthService);
  private notify = inject(NotificationService);
  private dmService = inject(DirectMessageService);
  private scrollLock = inject(ScrollLockService);
  private confirmService = inject(ConfirmService);
  private seo = inject(SeoService);
  navHistory = inject(NavigationHistoryService);

  pet = signal<Pet | null>(null);
  activePhoto = signal<string>('');
  isLoading = signal<boolean>(true);
  comments = signal<PublicationComment[]>([]);
  isLoadingComments = signal<boolean>(false);
  newCommentText = signal<string>('');
  isSubmittingComment = signal<boolean>(false);

  // Adoption modal
  showAdoptionModal = signal<boolean>(false);
  adoptionSubmitted = signal<boolean>(false);
  isSending = signal<boolean>(false);
  existingApplication = signal<AdoptionRequest | null>(null);
  getStageMeta = getStageMeta;

  // Report & inline comment moderation modals
  showReportModal = signal<boolean>(false);
  openCommentMenuId = signal<string | null>(null);
  private commentLongPressTimer: ReturnType<typeof setTimeout> | null = null;
  private commentPointerStart: { x: number; y: number } | null = null;
  commentReportTarget = signal<{
    targetType: ReportTargetType;
    targetId: string;
    title: string;
    subtitle: string;
    defaultReason?: ContentReportReason | null;
  } | null>(null);
  quickSanctionTarget = signal<{
    targetType: ReportTargetType;
    targetId: string;
    authorId?: string;
    authorName: string;
    contentPreview: string;
  } | null>(null);

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openCommentMenuId()) this.openCommentMenuId.set(null);
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadPet(id);
    }
  }

  loadPet(id: string): void {
    this.isLoading.set(true);
    this.petService.getPublicById(id).subscribe({
      next: (data) => {
        this.pet.set(data);
        this.activePhoto.set(data.photoUrl || (data.photos && data.photos[0]) || '');
        const colonia = data.colonia?.name || this.brand.city;
        const petName = data.name || 'Mascota';
        const species = data.species || 'Mascota';
        const summary =
          data.rescueStory?.trim() ||
          `Conoce a ${petName}, disponible para adopción responsable en ${colonia}, Guanajuato.`;
        this.seo.update({
          title: `Adoptar a ${petName} (${species}) en ${colonia} | Huellitas Unidas DH`,
          description: summary,
          canonicalPath: `/adopciones/${data.id}`,
          ogType: 'article',
          image: data.photoUrl || data.photos?.[0],
        });
        this.isLoading.set(false);
        this.checkExistingApplication(id);
        this.loadComments(id);
      },
      error: () => {
        this.isLoading.set(false);
        this.notify.error('No se pudo cargar la información de la mascota');
      },
    });
  }

  formatGender(gender?: string | null): string {
    return formatPetGenderLabel(gender, '');
  }

  formatSize(size?: string | null): string {
    return formatPetSizeLabel(size, '');
  }

  formatEnergy(energy?: string | null): string {
    return formatPetEnergyLabel(energy, '');
  }

  getPetIdentitySummary(p: Pet): string {
    const parts: string[] = [];
    if (p.breed) parts.push(p.breed);
    if (p.approximateAge) parts.push(p.approximateAge);
    const sizeLabel = this.formatSize(p.size);
    if (sizeLabel) parts.push(`Talla ${sizeLabel}`);
    return parts.join(' • ');
  }

  formatCommentDate(dateStr?: string): string {
    return dateStr ? formatExactDateTime(dateStr) : '';
  }

  loadComments(petId: string): void {
    this.isLoadingComments.set(true);
    this.petService.getComments(petId).subscribe({
      next: (list) => {
        this.comments.set(list || []);
        this.isLoadingComments.set(false);
      },
      error: () => {
        this.isLoadingComments.set(false);
      },
    });
  }

  isPetResolved(): boolean {
    const status = this.pet()?.status;
    return status === 'ADOPTADA' || status === 'EN_SEGUIMIENTO';
  }

  submitComment(): void {
    const p = this.pet();
    if (!p) return;
    if (this.isPetResolved()) {
      this.notify.info(
        'Comentarios cerrados',
        'Esta mascota ya encontró hogar; los comentarios nuevos están desactivados.',
      );
      return;
    }
    const content = this.newCommentText().trim();
    if (!content || content.length < 2 || this.isSubmittingComment()) return;

    this.isSubmittingComment.set(true);
    this.petService.addComment(p.id, content).subscribe({
      next: (created) => {
        this.isSubmittingComment.set(false);
        this.newCommentText.set('');
        this.comments.update((curr) => [...curr, created]);
      },
      error: (err) => {
        this.isSubmittingComment.set(false);
        this.notify.error(err?.error?.message || 'No se pudo publicar tu comentario');
      },
    });
  }

  canDeleteComment(comment: PublicationComment): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;
    if (user.role === UserRole.ADMIN) return true;
    const authorId = comment.authorId || comment.author?.id;
    return Boolean(authorId && authorId === user.id);
  }

  isAdminUser(): boolean {
    return this.authService.currentUser()?.role === UserRole.ADMIN;
  }

  isOwnComment(comment: PublicationComment): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;
    return (comment.authorId || comment.author?.id) === user.id;
  }

  canInteractWithComment(comment: PublicationComment): boolean {
    return Boolean(this.authService.isAuthenticated() && comment?.id);
  }

  canReportComment(comment: PublicationComment): boolean {
    return (
      this.canInteractWithComment(comment) &&
      !this.isAdminUser() &&
      !this.isOwnComment(comment)
    );
  }

  canSanctionCommentAuthor(comment: PublicationComment): boolean {
    return (
      this.canInteractWithComment(comment) &&
      this.isAdminUser() &&
      !this.isOwnComment(comment) &&
      comment.author?.role !== UserRole.ADMIN
    );
  }

  toggleCommentMenu(commentId: string, event?: Event): void {
    event?.stopPropagation();
    this.openCommentMenuId.update((curr) => (curr === commentId ? null : commentId));
  }

  onCommentPointerDown(comment: PublicationComment, event: PointerEvent): void {
    if (!this.canInteractWithComment(comment) || event.button === 2) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea')) return;

    this.clearCommentLongPress();
    this.commentPointerStart = { x: event.clientX, y: event.clientY };
    this.commentLongPressTimer = setTimeout(() => {
      this.openCommentMenuId.set(comment.id);
      this.commentLongPressTimer = null;
    }, 450);
  }

  onCommentPointerMove(event: PointerEvent): void {
    if (!this.commentPointerStart || !this.commentLongPressTimer) return;
    if (
      Math.abs(event.clientX - this.commentPointerStart.x) > 10 ||
      Math.abs(event.clientY - this.commentPointerStart.y) > 10
    ) {
      this.clearCommentLongPress();
    }
  }

  onCommentPointerUpOrLeave(): void {
    this.clearCommentLongPress();
  }

  onCommentContextMenu(comment: PublicationComment, event: MouseEvent): void {
    if (!this.canInteractWithComment(comment)) return;
    event.preventDefault();
    event.stopPropagation();
    this.openCommentMenuId.set(comment.id);
  }

  private clearCommentLongPress(): void {
    if (this.commentLongPressTimer) {
      clearTimeout(this.commentLongPressTimer);
      this.commentLongPressTimer = null;
    }
    this.commentPointerStart = null;
  }

  openCommentReportModal(comment: PublicationComment): void {
    this.openCommentMenuId.set(null);
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para poder reportar un comentario.');
      return;
    }
    this.commentReportTarget.set({
      targetType: 'PET_COMMENT',
      targetId: comment.id,
      title: `Comentario de ${comment.author?.fullName || 'Usuario de Huellitas'}`,
      subtitle: (comment.content || '').slice(0, 120),
      defaultReason: 'LENGUAJE_OFENSIVO',
    });
  }

  openCommentQuickSanction(comment: PublicationComment): void {
    this.openCommentMenuId.set(null);
    if (!this.canSanctionCommentAuthor(comment)) return;
    this.quickSanctionTarget.set({
      targetType: 'PET_COMMENT',
      targetId: comment.id,
      authorId: comment.authorId || comment.author?.id,
      authorName: comment.author?.fullName || 'Usuario',
      contentPreview: comment.content || '',
    });
  }

  onQuickSanctionCompleted(event: QuickSanctionEvent): void {
    const target = this.quickSanctionTarget();
    this.quickSanctionTarget.set(null);
    if (!target) return;

    const suspendCascade =
      event.action === 'SUSPEND_USER' || event.action === 'DELETE_AND_SUSPEND';
    const bannedId = event.authorId || target.authorId;

    if (suspendCascade && bannedId) {
      this.comments.update((curr) =>
        curr.filter(
          (c) => (c.authorId || c.author?.id) !== bannedId && c.id !== event.targetId,
        ),
      );
    } else if (event.action === 'DELETE_CONTENT') {
      this.comments.update((curr) => curr.filter((c) => c.id !== event.targetId));
    }
  }

  async deleteComment(comment: PublicationComment): Promise<void> {
    const p = this.pet();
    if (!p || !comment?.id) return;

    const confirmed = await this.confirmService.confirm({
      title: '¿Eliminar comentario?',
      message: 'Este comentario se borrará de la ficha de forma permanente.',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    this.petService.deleteComment(p.id, comment.id).subscribe({
      next: () => {
        this.comments.update((curr) => curr.filter((c) => c.id !== comment.id));
        this.notify.success('Comentario eliminado');
      },
      error: (err) => {
        this.notify.error(err?.error?.message || 'No se pudo eliminar el comentario');
      },
    });
  }

  private checkExistingApplication(petId: string): void {
    if (!this.authService.isAuthenticated()) {
      this.existingApplication.set(null);
      return;
    }
    this.adoptionService.getMyApplications().subscribe({
      next: (apps) => {
        const active = apps.find(
          (r) =>
            r.petId === petId &&
            r.status !== 'RECHAZADA' &&
            r.status !== 'CANCELADA',
        );
        this.existingApplication.set(active || null);
      },
      error: () => {},
    });
  }

  setActivePhoto(url: string): void {
    this.activePhoto.set(url);
  }

  goBack(): void {
    this.navHistory.goBack(['/adopciones']);
  }

  ngOnDestroy(): void {
    this.scrollLock.unlockPrefix('pet-public-');
  }

  isOwnPet(): boolean {
    const p = this.pet();
    const myId = this.authService.currentUser()?.id;
    const ownerId = p?.ownerId || p?.owner?.id;
    return !!myId && !!ownerId && myId === ownerId;
  }

  isPetAdoptable(): boolean {
    const status = this.pet()?.status;
    return !status || status === 'DISPONIBLE' || status === 'EN_PROCESO';
  }

  isRescuerOrAdmin(): boolean {
    return isPrivilegedRescuerRole(this.authService.currentUser()?.role);
  }

  openAdoptionModal(): void {
    if (!this.isPetAdoptable()) {
      this.notify.warning('Esta mascota ya no se encuentra disponible para nuevas postulaciones.');
      return;
    }
    if (this.isOwnPet()) {
      this.notify.warning('No puedes postularte a tu propia publicación.');
      return;
    }
    this.scrollLock.lock('pet-public-adoption');
    this.showAdoptionModal.set(true);
    this.adoptionSubmitted.set(false);
  }

  closeAdoptionModal(): void {
    this.scrollLock.unlock('pet-public-adoption');
    this.showAdoptionModal.set(false);
  }

  openReportModal(): void {
    const p = this.pet();
    if (!p) return;
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para poder enviar un reporte a moderación.');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: `/adopciones/${p.id}` } });
      return;
    }
    this.scrollLock.lock('pet-public-report');
    this.showReportModal.set(true);
  }

  closeReportModal(): void {
    this.scrollLock.unlock('pet-public-report');
    this.showReportModal.set(false);
  }

  showPosterModal = signal<boolean>(false);

  openPosterModal(): void {
    if (!this.pet()) return;
    this.showPosterModal.set(true);
  }

  closePosterModal(): void {
    this.showPosterModal.set(false);
  }

  getPetPosterPayload(): PosterQrPayload | null {
    const p = this.pet();
    if (!p) return null;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const sizeLabel = this.formatSize(p.size);
    return {
      id: p.id,
      category: 'EN_ADOPCION',
      petName: p.name,
      species: p.species,
      gender: this.formatGender(p.gender) || undefined,
      approxAge: p.approximateAge || undefined,
      coloniaName: p.colonia?.name || BRAND_CONFIG.city,
      locationDetail: p.colonia?.name || BRAND_CONFIG.city,
      description:
        p.rescueStory ||
        `${p.name} (${p.species}${sizeLabel ? ', talla ' + sizeLabel.toLowerCase() : ''}) en adopción responsable en ${BRAND_CONFIG.city}.`,
      photoUrl: p.photoUrl || p.photos?.[0] || '',
      photos: [p.photoUrl, ...(p.photos || [])].filter((u): u is string => Boolean(u)),
      incidentDate: p.createdAt,
      contactPhone: p.owner?.phone,
      rewardOffered: false,
      directUrl: `${origin}/adopciones/${p.id}`,
      city: BRAND_CONFIG.city,
      brandName: BRAND_CONFIG.name,
    };
  }

  sendAdoption(payload: CreateAdoptionRequestPayload): void {
    const p = this.pet();
    if (!p) return;

    this.isSending.set(true);
    this.adoptionService.createRequest(p.id, payload).subscribe({
      next: (created) => {
        this.isSending.set(false);
        this.adoptionSubmitted.set(true);
        this.existingApplication.set(created);
        this.notify.success('¡Solicitud enviada al responsable!');
      },
      error: (err) => {
        this.isSending.set(false);
        this.notify.error(err.error?.message || 'Error al enviar solicitud');
      },
    });
  }

  getAuthorizedWhatsAppUrl(): string | null {
    const existing = this.existingApplication();
    const p = this.pet();
    if (!existing || !p) return null;
    if (existing.whatsappDirectUrl) {
      const safeDirect = sanitizeHttpUrl(existing.whatsappDirectUrl);
      if (safeDirect) return safeDirect;
    }
    const rawPhone = existing.pet?.owner?.phone;
    if (!rawPhone) return null;
    const clean = rawPhone.replace(/\D/g, '');
    if (clean.length < 10) return null;
    const text = `Hola, doy seguimiento a mi solicitud formal para adoptar a ${p.name} en ${this.brand.name}.`;
    return buildWhatsAppUrl(rawPhone, text);
  }

  shareToWhatsApp(): void {
    const p = this.pet();
    if (!p) return;
    const text = `Adopta a *${p.name}* en ${this.brand.city}. Conoce su ficha en ${this.brand.name}: ${window.location.href}`;
    openExternalSafe(buildWhatsAppUrl(undefined, text));
  }

  shareToFacebook(): void {
    openExternalSafe(buildFacebookShareUrl(window.location.href));
  }

  canMessageOwner(): boolean {
    const p = this.pet();
    const ownerId = p?.ownerId || p?.owner?.id;
    if (!ownerId) return false;
    const myId = this.authService.currentUser()?.id;
    return !myId || ownerId !== myId;
  }

  contactOwnerInApp(): void {
    const p = this.pet();
    if (!p) return;
    const recipientId = p.ownerId || p.owner?.id;
    if (!recipientId) return;

    this.dmService.openChatWithContext({
      recipientId,
      recipientName: p.owner?.fullName,
      contextType: 'PET',
      contextId: p.id,
      contextTitle: `Adopción de ${p.name}`,
      contextSubtitle: `${p.species} • ${p.colonia?.name || 'Dolores Hidalgo'}`,
      contextImageUrl: p.photoUrl || p.photos?.[0],
      contextTargetUrl: `/adopciones/${p.id}`,
      prefilledDraft: `¡Hola! Vi la ficha de ${p.name} en Huellitas Dolores Hidalgo y me gustaría platicar sobre los requisitos de adopción.`,
    });
  }

  contactOwnerInAppPostAdoption(): void {
    const p = this.pet();
    this.closeAdoptionModal();
    if (!p) return;
    const recipientId = p.ownerId || p.owner?.id;
    if (!recipientId) return;

    this.dmService.openChatWithContext({
      recipientId,
      recipientName: p.owner?.fullName,
      contextType: 'ADOPTION_REQUEST',
      contextId: p.id,
      contextTitle: `Solicitud de Adopción: ${p.name}`,
      contextSubtitle: `${p.species} • ${p.colonia?.name || 'Dolores Hidalgo'}`,
      contextImageUrl: p.photoUrl || p.photos?.[0],
      contextTargetUrl: `/adopciones/${p.id}`,
      prefilledDraft: `¡Hola! Acabo de registrar mi postulación para adoptar a ${p.name}. Me gustaría coordinar una entrevista para avanzar con el proceso.`,
    });
  }
}
