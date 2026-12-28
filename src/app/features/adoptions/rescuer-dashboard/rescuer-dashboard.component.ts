import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AdoptionService } from '../../../core/services/adoption.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { DirectMessageService } from '../../../core/services/direct-message.service';
import { ImageUploadService } from '../../../core/services/image-upload.service';
import { PetService } from '../../../core/services/pet.service';
import {
  AdoptionRequest,
  AdoptionFollowup,
  AdoptionRequestStatus,
  AdopterVerification,
  FollowupStatus,
  PublishedPetProgress,
} from '../../../core/models/adoption.model';
import { Pet } from '../../../core/models/pet.model';
import { UserRole } from '../../../core/models/user.model';
import { BRAND_CONFIG } from '../../../core/constants/brand.constants';
import {
  extractQuestionnairePills,
  getCandidateVerificationBadge,
  getMilestoneLabel,
  getStageMeta,
  groupFollowupsByPet,
} from '../shared/adoption-helpers.util';
import {
  buildWhatsAppUrl,
  isPrivilegedRescuerRole,
  sanitizeHttpUrl,
  sanitizeImageSrc,
} from '../../../core/utils/app-helpers.util';

interface PetRequestGroup {
  pet: Pet;
  requests: AdoptionRequest[];
  activeCount: number;
  approvedReq?: AdoptionRequest;
}

@Component({
  selector: 'app-rescuer-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  templateUrl: './rescuer-dashboard.component.html',
})
export class RescuerDashboardComponent implements OnInit, OnDestroy {
  brand = BRAND_CONFIG;
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private adoptionService = inject(AdoptionService);
  public authService = inject(AuthService);
  private notify = inject(NotificationService);
  private confirmService = inject(ConfirmService);
  private dmService = inject(DirectMessageService);
  private imageUpload = inject(ImageUploadService);
  private petService = inject(PetService);

  activeTab = signal<'REQUESTS' | 'PUBLICATIONS' | 'VERIFICATIONS' | 'FOLLOWUPS'>('REQUESTS');
  requestFilter = signal<'ALL' | 'ACTIVE' | 'READY' | 'CLOSED'>('ALL');
  requestScope = signal<'ALL' | 'MINE' | 'COMMUNITY'>('ALL');
  searchTerm = '';

  requests = signal<AdoptionRequest[]>([]);
  publishedPets = signal<PublishedPetProgress[]>([]);
  verifications = signal<AdopterVerification[]>([]);
  followups = signal<AdoptionFollowup[]>([]);
  isLoading = signal<boolean>(true);
  isRefreshing = signal<boolean>(false);
  uploadingFollowupId = signal<string | null>(null);
  togglingPublicationId = signal<string | null>(null);
  lastUpdated = signal<Date>(new Date());

  isRescuerOrAdmin = computed(() =>
    isPrivilegedRescuerRole(this.authService.currentUser()?.role),
  );
  safeImageHref = sanitizeImageSrc;

  pendingVerificationsCount = computed(() => {
    return this.verifications().filter(
      (v) => v.level2Status === 'PENDIENTE' || v.level3Status === 'PENDIENTE',
    ).length;
  });

  followupGroups = computed(() => groupFollowupsByPet(this.followups()));

  petRequestGroups = computed<PetRequestGroup[]>(() => {
    const map = new Map<string, PetRequestGroup>();
    for (const req of this.requests()) {
      if (!req.pet || req.pet.isDeleted) continue;
      let grp = map.get(req.petId);
      if (!grp) {
        grp = {
          pet: req.pet,
          requests: [],
          activeCount: 0,
        };
        map.set(req.petId, grp);
      }
      grp.requests.push(req);
      if (req.status === 'APROBADA') {
        grp.approvedReq = req;
      } else if (req.status !== 'RECHAZADA' && req.status !== 'CANCELADA') {
        grp.activeCount++;
      }
    }
    return Array.from(map.values());
  });

  filteredPetRequestGroups(): PetRequestGroup[] {
    const q = this.searchTerm.trim().toLowerCase();
    const filter = this.requestFilter();
    const scope = this.isRescuerOrAdmin() ? this.requestScope() : 'ALL';
    const myId = this.authService.currentUser()?.id;

    return this.petRequestGroups()
      .filter((grp) => {
        if (scope === 'MINE' && myId) return grp.pet.ownerId === myId;
        if (scope === 'COMMUNITY' && myId) return grp.pet.ownerId !== myId;
        return true;
      })
      .map((grp) => {
        const filteredReqs = grp.requests.filter((r) => {
          if (q) {
            const matchesPet = grp.pet.name?.toLowerCase().includes(q);
            const matchesAdopter = r.adopter?.fullName?.toLowerCase().includes(q);
            if (!matchesPet && !matchesAdopter) return false;
          }
          if (filter === 'ACTIVE') {
            return ['PENDIENTE', 'EN_EVALUACION', 'EN_ENTREVISTA', 'VISITA_DOMICILIARIA'].includes(r.status);
          }
          if (filter === 'READY') {
            return ['ESPERANDO_CONVENIO', 'CONVENIO_FIRMADO'].includes(r.status);
          }
          if (filter === 'CLOSED') {
            return ['APROBADA', 'RECHAZADA', 'CANCELADA'].includes(r.status);
          }
          return true;
        });
        return { ...grp, requests: filteredReqs };
      })
      .filter((grp) => grp.requests.length > 0);
  }

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isSilentRefreshing = false;

  ngOnInit(): void {
    const tabParam = this.route.snapshot.queryParamMap.get('tab');
    if (tabParam === 'verifications' && this.isRescuerOrAdmin()) {
      this.activeTab.set('VERIFICATIONS');
    } else if (tabParam === 'followups') {
      this.activeTab.set('FOLLOWUPS');
    } else if (tabParam === 'publications') {
      this.activeTab.set('PUBLICATIONS');
    }

    this.loadData();
    this.startAutoRefresh();
  }

  ngOnDestroy(): void {
    this.stopAutoRefresh();
  }

  startAutoRefresh(): void {
    this.stopAutoRefresh();
    this.pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      this.silentRefresh();
    }, 20000);
  }

  stopAutoRefresh(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  lastUpdatedFormatted(): string {
    return this.lastUpdated().toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  }

  silentRefresh(): void {
    if (this.isSilentRefreshing) return;
    this.isSilentRefreshing = true;

    forkJoin({
      requests: this.adoptionService.getPublisherInbox().pipe(catchError(() => of(null))),
      published: this.adoptionService.getMyPublishedProgress().pipe(catchError(() => of(null))),
      verifications: this.isRescuerOrAdmin()
        ? this.adoptionService.getVerificationsForReview().pipe(catchError(() => of(null)))
        : of(null),
    })
      .pipe(finalize(() => (this.isSilentRefreshing = false)))
      .subscribe(({ requests, published, verifications }) => {
        if (requests) {
          this.requests.set(requests);
          this.lastUpdated.set(new Date());
        }
        if (published) {
          this.publishedPets.set(published);
        }
        if (verifications) {
          this.verifications.set(verifications);
        }
      });
  }

  refreshData(): void {
    this.fetchDashboardBundle(true);
  }

  loadData(): void {
    this.fetchDashboardBundle(false);
  }

  private fetchDashboardBundle(isManualRefresh: boolean): void {
    if (isManualRefresh) {
      this.isRefreshing.set(true);
    } else {
      this.isLoading.set(true);
    }

    forkJoin({
      published: this.adoptionService.getMyPublishedProgress().pipe(catchError(() => of([]))),
      requests: this.adoptionService.getPublisherInbox().pipe(catchError(() => of([]))),
      verifications: this.isRescuerOrAdmin()
        ? this.adoptionService.getVerificationsForReview().pipe(catchError(() => of([])))
        : of([]),
      followups: this.adoptionService.getFollowups().pipe(catchError(() => of([]))),
    })
      .pipe(
        finalize(() => {
          this.isRefreshing.set(false);
          this.isLoading.set(false);
        }),
      )
      .subscribe(({ published, requests, verifications, followups }) => {
        this.publishedPets.set(published || []);
        this.requests.set(requests || []);
        if (this.isRescuerOrAdmin()) {
          this.verifications.set(verifications || []);
        }
        this.followups.set(followups || []);
        this.lastUpdated.set(new Date());
        if (isManualRefresh) {
          this.notify.success('Bandeja actualizada');
        }
      });
  }

  candidateBadge(user?: AdoptionRequest['adopter'] | null) {
    return getCandidateVerificationBadge(user);
  }

  getQuestionnairePills(req: AdoptionRequest) {
    return extractQuestionnairePills(req);
  }

  publicationStatusBadge(status?: string): string {
    switch (status) {
      case 'DISPONIBLE':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
      case 'EN_PROCESO':
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
      case 'NO_EN_ADOPCION':
        return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30';
      default:
        return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
    }
  }

  publicationStatusLabel(status?: string): string {
    switch (status) {
      case 'DISPONIBLE':
        return 'Disponible en catálogo';
      case 'EN_PROCESO':
        return 'En evaluación activa';
      case 'NO_EN_ADOPCION':
        return 'Publicación pausada';
      case 'ADOPTADA':
      case 'EN_SEGUIMIENTO':
        return 'Adoptada';
      default:
        return status || 'Activa';
    }
  }

  async togglePublicationStatus(item: PublishedPetProgress, pause: boolean): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: pause ? 'Pausar publicación en adopción' : 'Reactivar publicación en adopción',
      message: pause
        ? `¿Deseas ocultar temporalmente a ${item.pet.name} del catálogo público de adopciones?`
        : `¿Deseas volver a publicar a ${item.pet.name} como disponible en adopción?`,
      submessage: pause && item.activeRequests > 0
        ? `Esta mascota tiene ${item.activeRequests} solicitud(es) activa(s) que serán cerradas automáticamente al pausar.`
        : undefined,
      confirmText: pause ? 'Sí, pausar publicación' : 'Sí, reactivar en adopción',
      cancelText: 'Cancelar',
      type: pause ? 'warning' : 'success',
    });

    if (!confirmed) return;

    this.togglingPublicationId.set(item.pet.id);
    this.petService
      .update(item.pet.id, { status: pause ? 'NO_EN_ADOPCION' : 'DISPONIBLE' })
      .subscribe({
        next: () => {
          this.togglingPublicationId.set(null);
          this.notify.success(
            pause ? 'Publicación pausada' : 'Publicación reactivada',
            pause
              ? `${item.pet.name} ya no aparece en el catálogo público.`
              : `${item.pet.name} vuelve a mostrarse en el catálogo de adopciones.`,
          );
          this.loadData();
        },
        error: (err) => {
          this.togglingPublicationId.set(null);
          this.notify.error(err.error?.message || 'No se pudo actualizar el estado de la publicación');
        },
      });
  }

  copyPetLink(pet: Pet): void {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/adopciones/${pet.id}`
        : `/adopciones/${pet.id}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url).then(
        () => this.notify.success('Enlace copiado', `Comparte la ficha de ${pet.name}.`),
        () => this.notify.warning('No se pudo copiar automáticamente el enlace.'),
      );
    }
  }

  viewPetRequests(petName: string): void {
    this.searchTerm = petName;
    this.requestFilter.set('ALL');
    this.activeTab.set('REQUESTS');
  }

  stageMeta(status: AdoptionRequestStatus) {
    return getStageMeta(status);
  }

  milestoneLabel(day: number) {
    return getMilestoneLabel(day);
  }

  followupStatusBadge(status: FollowupStatus): string {
    switch (status) {
      case 'COMPLETADO':
        return 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400';
      case 'FOTO_RECIBIDA':
        return 'bg-sky-500/20 text-sky-700 dark:text-sky-300';
      case 'ALERTA_REABANDONO':
        return 'bg-rose-500 text-white';
      default:
        return 'bg-amber-500/20 text-amber-800 dark:text-amber-300';
    }
  }

  followupStatusLabel(status: FollowupStatus): string {
    switch (status) {
      case 'COMPLETADO':
        return 'Validado';
      case 'FOTO_RECIBIDA':
        return 'Evidencia Recibida';
      case 'ALERTA_REABANDONO':
        return 'Alerta Activa';
      case 'SOLICITADO':
        return 'Solicitado';
      default:
        return 'Programado';
    }
  }

  async reviewAdopterLevel(ver: AdopterVerification, level: 2 | 3, approved: boolean): Promise<void> {
    let notes: string | undefined;
    if (!approved) {
      const input = await this.confirmService.prompt({
        title: `Observaciones para Nivel ${level}`,
        message: `Indica al adoptante ${ver.user?.fullName || ''} qué debe corregir o ampliar:`,
        inputPlaceholder: 'Ej: Por favor especifica quién cuidará a la mascota si sales de viaje...',
        confirmText: 'Enviar Observaciones',
        cancelText: 'Cancelar',
        type: 'warning',
      });
      if (!input) return;
      notes = input;
    }

    this.adoptionService.reviewVerification(ver.id, { level, approved, notes }).subscribe({
      next: () => {
        this.notify.success(
          approved
            ? `¡Nivel ${level} aprobado para ${ver.user?.fullName || 'el adoptante'}!`
            : `Observaciones enviadas para Nivel ${level}`,
        );
        this.loadData();
      },
      error: (err) => {
        this.notify.error(err.error?.message || 'No se pudo procesar la evaluación');
      },
    });
  }

  onUploadFollowupPhoto(event: Event, fol: AdoptionFollowup): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.uploadingFollowupId.set(fol.id);
    this.imageUpload.uploadImage(file, 'followups').subscribe({
      next: (url) => {
        this.adoptionService
          .registerFollowupProof(fol.id, url, 'Evidencia cargada y validada por rescatista', true)
          .subscribe({
            next: () => {
              this.uploadingFollowupId.set(null);
              this.notify.success('¡Fotografía de seguimiento registrada y validada!');
              this.loadData();
            },
            error: () => {
              this.uploadingFollowupId.set(null);
              this.notify.error('Error al guardar seguimiento');
            },
          });
      },
      error: () => {
        this.uploadingFollowupId.set(null);
        this.notify.error('No se pudo subir la imagen');
      },
    });
  }

  setFollowupStatus(fol: AdoptionFollowup, status: FollowupStatus): void {
    this.adoptionService.updateFollowupStatus(fol.id, status).subscribe({
      next: () => {
        this.notify.success('Hito de seguimiento actualizado');
        this.loadData();
      },
      error: (err) => this.notify.error(err.error?.message || 'Error al actualizar seguimiento'),
    });
  }

  confirmSterilization(pet: Pet): void {
    this.adoptionService
      .updatePetSterilization(pet.id, true, 'Comprobante de esterilización verificado por rescatista')
      .subscribe({
        next: () => {
          this.notify.success(`¡Esterilización de ${pet.name} confirmada!`);
          this.loadData();
        },
        error: (err) => this.notify.error(err.error?.message || 'No se pudo actualizar esterilización'),
      });
  }

  getAdopterWhatsAppUrl(req: AdoptionRequest): string {
    const text = `¡Hola ${req.adopter?.fullName || ''}! Te escribo de ${this.brand.name} respecto a tu solicitud para adoptar a ${req.pet?.name || ''}.`;
    return buildWhatsAppUrl(req.adopter?.phone, text);
  }

  contactAdopterInApp(req: AdoptionRequest): void {
    if (!req.adopter?.id) return;
    this.dmService.openChatWithContext({
      recipientId: req.adopter.id,
      recipientName: req.adopter.fullName,
      contextType: 'ADOPTION_REQUEST',
      contextId: req.pet?.id || req.id,
      contextTitle: `Solicitud de ${req.adopter.fullName} para ${req.pet?.name || 'Mascota'}`,
      contextSubtitle: `${this.stageMeta(req.status).label}`,
      contextImageUrl: req.pet?.photoUrl || req.pet?.photos?.[0],
      contextTargetUrl: `/mis-adopciones`,
      contextWhatsappPhone: req.adopter.phone || undefined,
      prefilledDraft: `¡Hola ${req.adopter.fullName.split(' ')[0]}! Revisé tu solicitud para adoptar a ${req.pet?.name || 'nuestro peludito'}. 💚`,
    });
  }

  contactFollowupAdopterInApp(fol: AdoptionFollowup): void {
    if (!fol.adopter?.id) return;
    const m = this.milestoneLabel(fol.dayMilestone);
    this.dmService.openChatWithContext({
      recipientId: fol.adopter.id,
      recipientName: fol.adopter.fullName,
      contextType: 'FOLLOWUP',
      contextId: fol.id,
      contextTitle: `Seguimiento ${m.label}: ${fol.pet?.name || 'Mascota'}`,
      contextSubtitle: `Hito programado: ${fol.scheduledDate?.slice(0, 10)}`,
      contextImageUrl: fol.pet?.photoUrl || fol.pet?.photos?.[0],
      contextTargetUrl: '/mis-adopciones',
      contextWhatsappPhone: fol.adopter.phone || undefined,
      prefilledDraft: `¡Hola ${fol.adopter.fullName.split(' ')[0]}! Te escribo por el seguimiento de ${m.label} de ${fol.pet?.name || 'tu peludito'} 🐾 ¿Nos compartes una fotito reciente?`,
    });
  }

  getSafeFollowupWhatsAppUrl(fol: AdoptionFollowup): string {
    return sanitizeHttpUrl(fol.prefilledWhatsappUrl) || this.getFollowupWhatsAppUrl(fol);
  }

  getFollowupWhatsAppUrl(fol: AdoptionFollowup): string {
    const m = this.milestoneLabel(fol.dayMilestone);
    const text = `¡Hola! Te escribimos de ${this.brand.name} por el seguimiento de ${m.label} de ${fol.pet?.name || 'tu peludito'}. ¿Nos podrías compartir una fotito reciente para su carnet de bienestar?`;
    return buildWhatsAppUrl(fol.adopter?.phone, text);
  }
}
