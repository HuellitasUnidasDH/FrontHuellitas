import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AdoptionService } from '../../../core/services/adoption.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { DirectMessageService } from '../../../core/services/direct-message.service';
import { ImageUploadService } from '../../../core/services/image-upload.service';
import { NavigationHistoryService } from '../../../core/services/navigation-history.service';
import {
  AdopterVerification,
  AdoptionRequest,
  AdoptionRequestStatus,
} from '../../../core/models/adoption.model';
import { UserRole } from '../../../core/models/user.model';
import { BRAND_CONFIG } from '../../../core/constants/brand.constants';
import {
  formatActorRoleLabel,
  getCandidateVerificationBadge,
  getRequestStepIndex,
  getStageMeta,
} from '../shared/adoption-helpers.util';
import { AdoptionAgreementDocumentComponent } from '../shared/adoption-agreement-document.component';
import { buildWhatsAppUrl, sanitizeImageSrc } from '../../../core/utils/app-helpers.util';

interface SectionDef {
  index: number;
  code: string;
  label: string;
  shortTitle: string;
  subtitle: string;
}

@Component({
  selector: 'app-adoption-evaluation-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, AdoptionAgreementDocumentComponent],
  templateUrl: './adoption-evaluation-detail.component.html',
})
export class AdoptionEvaluationDetailComponent implements OnInit {
  brand = BRAND_CONFIG;
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private adoptionService = inject(AdoptionService);
  private authService = inject(AuthService);
  private notify = inject(NotificationService);
  private confirm = inject(ConfirmService);
  private dmService = inject(DirectMessageService);
  private imageUpload = inject(ImageUploadService);
  public navHistory = inject(NavigationHistoryService);

  request = signal<AdoptionRequest | null>(null);
  verification = signal<AdopterVerification | null>(null);
  isLoading = signal<boolean>(true);
  isSavingStage = signal<boolean>(false);
  isUploadingHandover = signal<boolean>(false);

  activeSection = signal<number>(0);
  showAgreementPreview = signal<boolean>(false);
  showRejectBox = signal<boolean>(false);
  rejectionReason = signal<string>('');
  rejectionError = signal<string>('');
  visitValidationError = signal<string>('');
  formalizeValidationError = signal<string>('');
  safeImageHref = sanitizeImageSrc;

  formatActorRole(role?: string | null): string {
    return formatActorRoleLabel(role);
  }

  readonly sections: SectionDef[] = [
    {
      index: 0,
      code: '01',
      shortTitle: 'Perfil y Cuestionario',
      label: 'Perfil del Postulante y Cuestionario',
      subtitle: 'Revisa primero las respuestas socioambientales, ubicación y verificación previa del solicitante.',
    },
    {
      index: 1,
      code: '02',
      shortTitle: 'Entrevista y Redes',
      label: 'Etapa 1: Entrevista y Validación de Redes',
      subtitle: 'Confirma el perfil de redes sociales, conversa con el interesado y registra observaciones.',
    },
    {
      index: 2,
      code: '03',
      shortTitle: 'Visita Domiciliaria',
      label: 'Etapa 2: Visita Domiciliaria y Entorno',
      subtitle: 'Programa la visita o videollamada, confirma el acuerdo familiar y aprueba el paso a convenio.',
    },
    {
      index: 3,
      code: '04',
      shortTitle: 'Convenio y Entrega',
      label: 'Etapas 3 y 4: Convenio, Cotejo INE y Formalización',
      subtitle: 'Verifica el convenio firmado, realiza el cotejo presencial de INE y concluye la entrega.',
    },
  ];

  stageForm = {
    socialMediaReviewed: false,
    interviewCompleted: false,
    interviewNotes: '',
    homeVisitScheduledAt: '',
    homeVisitFamilyAccepted: false,
    homeVisitSafeConditions: false,
    homeVisitCompleted: false,
    homeVisitNotes: '',
    ineVerifiedInPerson: false,
    addressProofVerifiedInPerson: false,
    handoverPhotoUrl: '',
    publisherNotes: '',
  };

  backRoute = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role === UserRole.RESCATISTA_VERIFICADO || role === UserRole.ALBERGUE || role === UserRole.ADMIN
      ? ['/panel-rescatista']
      : ['/mis-adopciones'];
  });

  backQueryParams = computed(() => {
    const role = this.authService.currentUser()?.role;
    return role === UserRole.RESCATISTA_VERIFICADO || role === UserRole.ALBERGUE || role === UserRole.ADMIN
      ? {}
      : { tab: 'published' };
  });

  goBack(): void {
    this.navHistory.goBack(this.backRoute(), { queryParams: this.backQueryParams() });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadDetail(id);
    }
  }

  getStageMeta(status: AdoptionRequestStatus) {
    return getStageMeta(status);
  }

  candidateBadge(user?: AdoptionRequest['adopter'] | null) {
    return getCandidateVerificationBadge(user);
  }

  isClosed(req: AdoptionRequest): boolean {
    return req.status === 'APROBADA' || req.status === 'RECHAZADA' || req.status === 'CANCELADA';
  }

  isSectionCompleted(sectionIdx: number, req: AdoptionRequest): boolean {
    if (sectionIdx === 0) return true;
    const step = getRequestStepIndex(req);
    if (sectionIdx === 1) return req.interviewCompleted || step >= 2;
    if (sectionIdx === 2) return req.homeVisitCompleted || step >= 3;
    if (sectionIdx === 3) return req.status === 'APROBADA';
    return false;
  }

  private resolveInitialSection(req: AdoptionRequest): number {
    switch (req.status) {
      case 'EN_EVALUACION':
      case 'EN_ENTREVISTA':
        return 1;
      case 'VISITA_DOMICILIARIA':
        return 2;
      case 'ESPERANDO_CONVENIO':
      case 'CONVENIO_FIRMADO':
      case 'APROBADA':
      case 'RECHAZADA':
      case 'CANCELADA':
        return 3;
      default:
        return 0;
    }
  }

  goToSection(index: number): void {
    if (index >= 0 && index < this.sections.length) {
      this.activeSection.set(index);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }

  prevSection(): void {
    if (this.activeSection() > 0) {
      this.goToSection(this.activeSection() - 1);
    }
  }

  nextSection(): void {
    if (this.activeSection() < this.sections.length - 1) {
      this.goToSection(this.activeSection() + 1);
    }
  }

  formatHousing(h?: string): string {
    if (h === 'CASA_PROPIA') return 'Casa propia';
    if (h === 'CASA_RENTADA') return 'Casa rentada';
    if (h === 'DEPARTAMENTO') return 'Departamento';
    return h || 'No especificado';
  }

  private toDatetimeLocal(iso?: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  private syncFormFromRequest(req: AdoptionRequest): void {
    this.stageForm = {
      socialMediaReviewed: !!req.socialMediaReviewed,
      interviewCompleted: !!req.interviewCompleted,
      interviewNotes: req.interviewNotes || '',
      homeVisitScheduledAt: this.toDatetimeLocal(req.homeVisitScheduledAt),
      homeVisitFamilyAccepted: !!req.homeVisitFamilyAccepted,
      homeVisitSafeConditions: !!req.homeVisitSafeConditions,
      homeVisitCompleted: !!req.homeVisitCompleted,
      homeVisitNotes: req.homeVisitNotes || '',
      ineVerifiedInPerson: !!req.ineVerifiedInPerson,
      addressProofVerifiedInPerson: !!req.addressProofVerifiedInPerson,
      handoverPhotoUrl: req.handoverPhotoUrl || '',
      publisherNotes: req.publisherNotes || '',
    };
  }

  loadDetail(id: string, preserveActiveSection = false): void {
    this.isLoading.set(!preserveActiveSection);
    this.adoptionService.getRequestDetail(id).subscribe({
      next: ({ request, verification }) => {
        this.request.set(request);
        this.verification.set(verification);
        this.syncFormFromRequest(request);
        if (!preserveActiveSection) {
          this.activeSection.set(this.resolveInitialSection(request));
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.notify.error(err?.error?.message || 'No se pudo cargar la solicitud de adopción.');
        this.router.navigate(this.backRoute(), { queryParams: this.backQueryParams() });
      },
    });
  }

  private buildStagePayload(status: AdoptionRequestStatus) {
    return {
      status,
      publisherNotes: this.stageForm.publisherNotes || undefined,
      socialMediaReviewed: this.stageForm.socialMediaReviewed,
      interviewCompleted: this.stageForm.interviewCompleted,
      interviewNotes: this.stageForm.interviewNotes || undefined,
      homeVisitScheduledAt: this.stageForm.homeVisitScheduledAt
        ? new Date(this.stageForm.homeVisitScheduledAt).toISOString()
        : undefined,
      homeVisitFamilyAccepted: this.stageForm.homeVisitFamilyAccepted,
      homeVisitSafeConditions: this.stageForm.homeVisitSafeConditions,
      homeVisitCompleted: this.stageForm.homeVisitCompleted,
      homeVisitNotes: this.stageForm.homeVisitNotes || undefined,
      ineVerifiedInPerson: this.stageForm.ineVerifiedInPerson,
      addressProofVerifiedInPerson: this.stageForm.addressProofVerifiedInPerson,
      handoverPhotoUrl: this.stageForm.handoverPhotoUrl || undefined,
    };
  }

  saveStage(nextStatus: AdoptionRequestStatus, advanceToSection?: number, successMessage?: string): void {
    const req = this.request();
    if (!req) return;

    this.isSavingStage.set(true);
    this.adoptionService.advanceStage(req.id, this.buildStagePayload(nextStatus)).subscribe({
      next: (updated) => {
        this.request.set(updated);
        this.syncFormFromRequest(updated);
        this.isSavingStage.set(false);
        this.notify.success(successMessage || 'Avance guardado', getStageMeta(updated.status).label);
        if (advanceToSection !== undefined) {
          this.goToSection(advanceToSection);
        }
      },
      error: (err) => {
        this.isSavingStage.set(false);
        this.notify.error(err?.error?.message || 'No se pudo actualizar la etapa.');
      },
    });
  }

  approveInterviewAndContinue(): void {
    this.stageForm.interviewCompleted = true;
    this.saveStage(
      'VISITA_DOMICILIARIA',
      2,
      'Entrevista aprobada. Ahora coordina la Visita Domiciliaria.',
    );
  }

  approveVisitAndReleaseAgreement(): void {
    if (!this.stageForm.homeVisitFamilyAccepted) {
      this.visitValidationError.set(
        'Requisito obligatorio: marca la casilla de aceptación familiar antes de habilitar el Convenio de Adopción.',
      );
      return;
    }
    this.visitValidationError.set('');
    this.stageForm.homeVisitCompleted = true;
    this.saveStage(
      'ESPERANDO_CONVENIO',
      3,
      'Visita aprobada. Ya se notificó al adoptante para firmar el Convenio.',
    );
  }

  formalizeMissingRequirements(req: AdoptionRequest): string[] {
    const missing: string[] = [];
    if (!req.agreementAccepted || !req.agreementSignedAt) {
      missing.push('El adoptante debe firmar digitalmente el Convenio de Adopción desde Mis Adopciones.');
    }
    if (!this.stageForm.ineVerifiedInPerson) {
      missing.push('Marca la casilla "Cotejo físico presencial de INE" tras revisar su identificación en la entrega.');
    }
    return missing;
  }

  async formalizeAdoption(): Promise<void> {
    const req = this.request();
    if (!req) return;

    const missing = this.formalizeMissingRequirements(req);
    if (missing.length > 0) {
      this.formalizeValidationError.set(missing[0]);
      return;
    }
    this.formalizeValidationError.set('');

    const confirmed = await this.confirm.confirm({
      title: `Formalizar adopción de ${req.pet?.name}`,
      message: `¿Confirmas la entrega de ${req.pet?.name} a ${req.adopter?.fullName}?`,
      submessage:
        'Al confirmar se generará el calendario oficial de seguimiento (2 semanas, 1 mes, 6 meses y 1 año).',
      confirmText: 'Confirmar formalización',
      cancelText: 'Volver',
      type: 'success',
      icon: 'check',
    });
    if (!confirmed) return;

    this.saveStage(
      'APROBADA',
      3,
      `Adopción de ${req.pet?.name} formalizada correctamente.`,
    );
  }

  rejectApplication(): void {
    const req = this.request();
    if (!req) return;

    const reason = this.rejectionReason().trim();
    if (reason.length < 10) {
      this.rejectionError.set(
        reason.length === 0
          ? 'Escribe el motivo para informar al candidato (mínimo 10 caracteres).'
          : `Agrega ${10 - reason.length} caracteres más para enviar un motivo claro.`,
      );
      return;
    }

    this.isSavingStage.set(true);
    this.adoptionService
      .advanceStage(req.id, {
        ...this.buildStagePayload('RECHAZADA'),
        rejectionReason: reason,
      })
      .subscribe({
        next: (updated) => {
          this.request.set(updated);
          this.showRejectBox.set(false);
          this.isSavingStage.set(false);
          this.notify.info('Solicitud cerrada', 'Se notificó el dictamen al postulante.');
        },
        error: (err) => {
          this.isSavingStage.set(false);
          this.notify.error(err?.error?.message || 'No se pudo registrar el rechazo.');
        },
      });
  }

  onUploadHandover(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (!file) return;

    this.isUploadingHandover.set(true);
    this.imageUpload.uploadImage(file, 'adoption-handovers').subscribe({
      next: (url) => {
        this.stageForm.handoverPhotoUrl = url;
        this.isUploadingHandover.set(false);
        this.notify.success('Fotografía de entrega cargada');
      },
      error: () => {
        this.isUploadingHandover.set(false);
        this.notify.error('No se pudo subir la fotografía');
      },
    });
  }

  openDirectChat(req: AdoptionRequest): void {
    const recipientId = req.adopterId || req.adopter?.id;
    if (!recipientId) return;
    this.dmService.openChatWithContext({
      recipientId,
      recipientName: req.adopter?.fullName,
      contextType: 'ADOPTION_REQUEST',
      contextId: req.id,
      contextTitle: `Adopción de ${req.pet?.name || 'Mascota'}`,
      contextSubtitle: `Etapa: ${getStageMeta(req.status).label}`,
      contextImageUrl: req.pet?.photoUrl || req.pet?.photos?.[0],
      contextTargetUrl: `/panel-rescatista/solicitud/${req.id}`,
      contextWhatsappPhone: req.adopter?.phone || undefined,
      prefilledDraft: `Hola ${req.adopter?.fullName || ''}, revisé tu solicitud para adoptar a ${req.pet?.name || 'nuestra mascota'}. ¿En qué horario podemos platicar?`,
    });
  }

  getWhatsAppUrl(req: AdoptionRequest): string {
    const text = `Hola ${req.adopter?.fullName || ''}, te contacto de ${this.brand.name} sobre tu solicitud para adoptar a ${req.pet?.name || ''}.`;
    return buildWhatsAppUrl(req.adopter?.phone, text);
  }
}
