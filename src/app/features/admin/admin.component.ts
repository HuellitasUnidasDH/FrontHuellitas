import { Component, OnDestroy, OnInit, inject, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { UserService } from '../../core/services/user.service';
import { PetService } from '../../core/services/pet.service';
import { AuditService } from '../../core/services/audit.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { AuthService } from '../../core/services/auth.service';
import { ScrollLockService } from '../../core/services/scroll-lock.service';
import { AdminAllyModalComponent } from './components/admin-ally-modal/admin-ally-modal.component';
import { AdminPrivacyModalComponent } from './components/admin-privacy-modal/admin-privacy-modal.component';
import {
  ContentReport,
  ContentReportStatus,
  ModerationAction,
  ModerationService,
} from '../../core/services/moderation.service';
import { formatPetGenderLabel } from '../../core/utils/app-helpers.util';
import { LostPetService } from '../../core/services/lost-pet.service';
import { AllyService } from '../../core/services/ally.service';
import { ColoniaService } from '../../core/services/colonia.service';
import { User, UserRole } from '../../core/models/user.model';
import { Pet } from '../../core/models/pet.model';
import { LostPetReport, LostPetStatus, LostPetType } from '../../core/models/lost-pet.model';
import { Ally, AllyCategory } from '../../core/models/ally.model';
import { Colonia } from '../../core/models/colonia.model';
import { AuditLog, SystemStats } from '../../core/models/audit-log.model';
import {
  ACTIVE_ROLE_OPTIONS,
  ADOPTION_STATUS_META,
  ALL_ROLE_OPTIONS,
  ALLY_CATEGORY_OPTIONS,
  LEGACY_ROLE_OPTIONS,
  LOST_PET_STATUS_META,
  LOST_PET_TYPE_LABELS,
  MODERATION_ACTION_META_MAP,
  MODERATION_ACTION_OPTIONS,
  ModerationActionMeta,
  QUICK_MODERATION_NOTES,
  REPORT_REASON_LABELS,
  REPORT_STATUS_META,
  REPORT_TARGET_LABELS,
  downloadCsv,
  getRoleMeta,
  normalizeSearchText,
} from './admin-metadata';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, AdminAllyModalComponent, AdminPrivacyModalComponent],
  templateUrl: './admin.component.html',
})
export class AdminComponent implements OnInit, OnDestroy {
  private userService = inject(UserService);
  private petService = inject(PetService);
  private auditService = inject(AuditService);
  private moderationService = inject(ModerationService);
  private lostPetService = inject(LostPetService);
  private allyService = inject(AllyService);
  private coloniaService = inject(ColoniaService);
  private notification = inject(NotificationService);
  private confirmService = inject(ConfirmService);
  private authService = inject(AuthService);
  private scrollLock = inject(ScrollLockService);

  private logSearchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const anyModalOpen = Boolean(
        this.resolvingReport() || this.isAllyModalOpen() || this.isPrivacyEditorOpen(),
      );
      this.scrollLock.setLocked('admin-modal', anyModalOpen);
    });
  }

  activeTab = signal<
    'monitoring' | 'audit' | 'users' | 'pets' | 'moderation' | 'posts' | 'allies'
  >('monitoring');

  // Role & catalog metadata
  activeRoleOptions = ACTIVE_ROLE_OPTIONS;
  legacyRoleOptions = LEGACY_ROLE_OPTIONS;
  allyCategoryOptions = ALLY_CATEGORY_OPTIONS;
  quickModerationNotes = QUICK_MODERATION_NOTES;
  formatPetGenderLabel = formatPetGenderLabel;

  // Stats State
  stats = signal<SystemStats | null>(null);
  isLoadingStats = signal(false);

  // Audit Logs State
  auditLogs = signal<AuditLog[]>([]);
  isLoadingLogs = signal(false);
  totalLogs = signal(0);
  logsPage = signal(1);
  logsTotalPages = signal(1);
  selectedActionFilter = signal('');
  logSearch = signal('');

  // Users State (Signals required for Zoneless Angular computed() tracking)
  users = signal<User[]>([]);
  isLoadingUsers = signal(false);
  userSearch = signal('');
  selectedRoleFilter = signal('');
  selectedUserStatusFilter = signal('');

  // Pets State
  pets = signal<Pet[]>([]);
  isLoadingPets = signal(false);
  petSearch = signal('');
  selectedPetSpeciesFilter = signal('');
  selectedPetStatusFilter = signal('');

  // Moderation Reports State
  reports = signal<ContentReport[]>([]);
  isLoadingReports = signal(false);
  moderationSearch = signal('');
  selectedModerationStatus = signal('');
  selectedModerationTarget = signal<'' | 'POSTS' | 'COMMENTS' | 'USERS'>('');
  resolvingReport = signal<ContentReport | null>(null);
  isSavingReport = signal(false);
  reportResolutionForm: { action: ModerationAction; adminNotes: string } = {
    action: 'MARK_REVIEWING',
    adminNotes: '',
  };

  // Community Posts State
  lostReports = signal<LostPetReport[]>([]);
  isLoadingPosts = signal(false);
  postSearch = signal('');
  selectedPostTypeFilter = signal('');
  selectedPostStatusFilter = signal('');

  // Allies State
  allies = signal<Ally[]>([]);
  colonias = signal<Colonia[]>([]);
  isLoadingAllies = signal(false);
  allySearch = signal('');
  selectedAllyCategoryFilter = signal('');
  isAllyModalOpen = signal(false);
  editingAlly = signal<Ally | null>(null);

  // Privacy Policy Editor State (Admin Exclusive)
  isPrivacyEditorOpen = signal(false);
  private loadedTabs = new Set<string>();
  private coloniasLoaded = false;

  UserRole = UserRole;

  currentAdminId = computed(() => this.authService.currentUser()?.id);
  isAdmin = computed(() => this.authService.isAdmin());
  currentPrivacyVersion = computed(() => this.authService.privacyPolicy().version || '2026-v1.0');

  pendingReportsCount = computed(
    () => this.reports().filter((r) => r.status === 'PENDIENTE').length,
  );
  reviewingReportsCount = computed(
    () => this.reports().filter((r) => r.status === 'EN_REVISION').length,
  );
  sanctionedReportsCount = computed(
    () => this.reports().filter((r) => r.status === 'SANCIONADO').length,
  );
  suspendedUsersCount = computed(() => {
    const statsVal = this.stats()?.users?.suspended;
    if (typeof statsVal === 'number') return statsVal;
    return this.users().filter((u) => !u.isActive || u.isBanned).length;
  });

  roleCompositionBars = computed(() => {
    const byRole = this.stats()?.users?.byRole;
    const countsByValue: Record<string, number> = {
      [UserRole.USUARIO_GENERAL]: byRole?.usuarioGeneral ?? 0,
      [UserRole.ADOPTANTE_VERIFICADO]: byRole?.adoptanteVerificado ?? 0,
      [UserRole.RESCATISTA_VERIFICADO]: byRole?.rescatistaVerificado ?? 0,
      [UserRole.ALBERGUE]: byRole?.albergue ?? 0,
      [UserRole.CLINICA_ALIADA]: byRole?.clinicaAliada ?? 0,
      [UserRole.ADMIN]: byRole?.admin ?? 0,
      [UserRole.PET_OWNER]: byRole?.petOwner ?? 0,
      [UserRole.VETERINARIAN]: byRole?.veterinarian ?? 0,
    };

    return ALL_ROLE_OPTIONS.filter((opt) => !opt.isLegacy || (countsByValue[opt.value] || 0) > 0).map(
      (opt) => ({
        key: opt.value,
        label: opt.label,
        count: countsByValue[opt.value] || 0,
        barClass: opt.barClass,
        textClass: opt.textClass,
      }),
    );
  });

  filteredUsers = computed(() => {
    let result = this.users();
    const roleFilter = this.selectedRoleFilter();
    const statusFilter = this.selectedUserStatusFilter();
    const query = normalizeSearchText(this.userSearch());

    if (roleFilter) {
      result = result.filter((u) => u.role === roleFilter);
    }
    if (statusFilter === 'ACTIVE') {
      result = result.filter((u) => u.isActive);
    } else if (statusFilter === 'SUSPENDED') {
      result = result.filter((u) => !u.isActive);
    }
    if (query) {
      result = result.filter(
        (u) =>
          normalizeSearchText(u.fullName).includes(query) ||
          normalizeSearchText(u.email).includes(query) ||
          normalizeSearchText(u.phone).includes(query) ||
          normalizeSearchText(u.colonia?.name).includes(query),
      );
    }
    return result;
  });

  filteredPets = computed(() => {
    let result = this.pets();
    const speciesFilter = this.selectedPetSpeciesFilter();
    const statusFilter = this.selectedPetStatusFilter();
    const query = normalizeSearchText(this.petSearch());

    if (speciesFilter) {
      result = result.filter((p) => {
        const sp = normalizeSearchText(p.species);
        if (speciesFilter === 'perro') return sp === 'perro' || sp === 'canino';
        if (speciesFilter === 'gato') return sp === 'gato' || sp === 'felino';
        return sp !== 'perro' && sp !== 'canino' && sp !== 'gato' && sp !== 'felino';
      });
    }
    if (statusFilter) {
      result = result.filter((p) => p.status === statusFilter);
    }
    if (query) {
      result = result.filter(
        (p) =>
          normalizeSearchText(p.name).includes(query) ||
          normalizeSearchText(p.species).includes(query) ||
          normalizeSearchText(p.breed).includes(query) ||
          normalizeSearchText(p.microchipNumber).includes(query) ||
          normalizeSearchText(p.owner?.fullName).includes(query) ||
          normalizeSearchText(p.owner?.email).includes(query),
      );
    }
    return result;
  });

  filteredReports = computed(() => {
    let result = this.reports();
    const status = this.selectedModerationStatus();
    const targetGroup = this.selectedModerationTarget();
    const query = normalizeSearchText(this.moderationSearch());

    if (status) {
      result = result.filter((r) => r.status === status);
    }
    if (targetGroup === 'POSTS') {
      result = result.filter(
        (r) => r.targetType === 'LOST_REPORT' || r.targetType === 'PET_POST',
      );
    } else if (targetGroup === 'COMMENTS') {
      result = result.filter(
        (r) => r.targetType === 'REPORT_COMMENT' || r.targetType === 'PET_COMMENT',
      );
    } else if (targetGroup === 'USERS') {
      result = result.filter((r) => r.targetType === 'USER_ACCOUNT');
    }
    if (query) {
      result = result.filter(
        (r) =>
          normalizeSearchText(r.description).includes(query) ||
          normalizeSearchText(r.reason).includes(query) ||
          normalizeSearchText(r.targetId).includes(query) ||
          normalizeSearchText(r.targetSummary?.title).includes(query) ||
          normalizeSearchText(r.targetSummary?.previewText).includes(query) ||
          normalizeSearchText(r.targetSummary?.author?.fullName).includes(query) ||
          normalizeSearchText(r.targetSummary?.author?.email).includes(query) ||
          normalizeSearchText(r.reporterUser?.fullName).includes(query) ||
          normalizeSearchText(r.reporterUser?.email).includes(query),
      );
    }

    const severityRank = (r: ContentReport): number => {
      if (r.status === 'PENDIENTE' || r.status === 'EN_REVISION') {
        if (r.reason === 'MALTRATO_ANIMAL') return 0;
        if (r.reason === 'LENGUAJE_OFENSIVO' || r.reason === 'INTENTO_DE_COBRO') return 1;
        return 2;
      }
      return 3;
    };
    return [...result].sort((a, b) => {
      const rankDiff = severityRank(a) - severityRank(b);
      if (rankDiff !== 0) return rankDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  });

  filteredLostReports = computed(() => {
    let result = this.lostReports();
    const typeFilter = this.selectedPostTypeFilter();
    const statusFilter = this.selectedPostStatusFilter();
    const query = normalizeSearchText(this.postSearch());

    if (typeFilter) {
      result = result.filter((r) => r.type === typeFilter);
    }
    if (statusFilter) {
      result = result.filter((r) => r.status === statusFilter);
    }
    if (query) {
      result = result.filter(
        (r) =>
          normalizeSearchText(r.petName).includes(query) ||
          normalizeSearchText(r.species).includes(query) ||
          normalizeSearchText(r.distinctiveFeatures).includes(query) ||
          normalizeSearchText(r.lastSeenLocation).includes(query) ||
          normalizeSearchText(r.colonia?.name).includes(query) ||
          normalizeSearchText(r.reporter?.fullName).includes(query) ||
          normalizeSearchText(r.contactPhone).includes(query),
      );
    }
    return result;
  });

  filteredAllies = computed(() => {
    let result = this.allies();
    const categoryFilter = this.selectedAllyCategoryFilter();
    const query = normalizeSearchText(this.allySearch());

    if (categoryFilter) {
      result = result.filter((a) => a.category === categoryFilter);
    }
    if (query) {
      result = result.filter(
        (a) =>
          normalizeSearchText(a.businessName).includes(query) ||
          normalizeSearchText(a.address).includes(query) ||
          normalizeSearchText(a.colonia?.name).includes(query) ||
          normalizeSearchText(a.phone).includes(query) ||
          normalizeSearchText(a.promotionDescription).includes(query),
      );
    }
    return result;
  });

  ngOnInit(): void {
    // Load only monitoring stats & moderation count badge upfront to avoid 8 parallel queries on initial mount
    this.loadStats();
    this.loadModerationReports();
    this.loadedTabs.add('monitoring');
    this.loadedTabs.add('moderation');
  }

  ngOnDestroy(): void {
    this.scrollLock.unlock('admin-modal');
    if (this.logSearchTimer) {
      clearTimeout(this.logSearchTimer);
      this.logSearchTimer = null;
    }
  }

  private ensureColoniasLoaded(): void {
    if (this.coloniasLoaded) return;
    this.coloniasLoaded = true;
    this.coloniaService.getAll().subscribe({
      next: (data) => this.colonias.set(data),
      error: () => {
        this.coloniasLoaded = false;
      },
    });
  }

  switchTab(
    tab: 'monitoring' | 'audit' | 'users' | 'pets' | 'moderation' | 'posts' | 'allies',
  ): void {
    this.activeTab.set(tab);
    const firstVisit = !this.loadedTabs.has(tab);
    this.loadedTabs.add(tab);
    if (tab === 'monitoring' && (firstVisit || !this.stats())) this.loadStats();
    if (tab === 'audit') this.loadAuditLogs(this.logsPage());
    if (tab === 'users') this.loadUsers();
    if (tab === 'pets') this.loadPets();
    if (tab === 'moderation') this.loadModerationReports();
    if (tab === 'posts') this.loadLostReports();
    if (tab === 'allies') {
      this.ensureColoniasLoaded();
      this.loadAllies();
    }
  }

  onLogSearchChange(value: string): void {
    this.logSearch.set(value);
    if (this.logSearchTimer) {
      clearTimeout(this.logSearchTimer);
    }
    this.logSearchTimer = setTimeout(() => {
      this.loadAuditLogs(1);
    }, 300);
  }

  clearUserFilters(): void {
    this.userSearch.set('');
    this.selectedRoleFilter.set('');
    this.selectedUserStatusFilter.set('');
  }

  exportUsersCsv(): void {
    const rows = this.filteredUsers().map((u) => [
      u.fullName,
      u.email,
      u.phone || '',
      getRoleMeta(u.role)?.label || u.role,
      `Nivel ${u.verificationLevel ?? 0}`,
      u.colonia?.name || '',
      u.isActive ? 'Activo' : 'Suspendido',
      u.acceptedPrivacyVersion || 'Pendiente',
      u.createdAt,
    ]);
    downloadCsv(
      `huellitas-usuarios-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Nombre', 'Correo', 'Teléfono', 'Rol', 'Verificación', 'Colonia', 'Estado', 'Términos', 'Registro'],
      rows,
    );
    this.notification.success('CSV exportado', `Se descargaron ${rows.length} usuarios filtrados.`);
  }

  loadStats(): void {
    this.isLoadingStats.set(true);
    this.auditService.getSystemStats().subscribe({
      next: (data) => {
        this.stats.set(data);
        this.isLoadingStats.set(false);
      },
      error: () => this.isLoadingStats.set(false),
    });
  }

  loadAuditLogs(page = 1): void {
    this.isLoadingLogs.set(true);
    this.auditService
      .getLogs(page, 20, this.selectedActionFilter(), this.logSearch().trim())
      .subscribe({
        next: (data) => {
          this.auditLogs.set(data.data);
          this.totalLogs.set(data.total);
          this.logsPage.set(data.page);
          this.logsTotalPages.set(data.totalPages);
          this.isLoadingLogs.set(false);
        },
        error: () => this.isLoadingLogs.set(false),
      });
  }

  loadUsers(): void {
    this.isLoadingUsers.set(true);
    this.userService.getAll().subscribe({
      next: (data) => {
        this.users.set(data);
        this.isLoadingUsers.set(false);
      },
      error: () => this.isLoadingUsers.set(false),
    });
  }

  loadPets(): void {
    this.isLoadingPets.set(true);
    this.petService.getAll().subscribe({
      next: (data) => {
        this.pets.set(data);
        this.isLoadingPets.set(false);
      },
      error: () => this.isLoadingPets.set(false),
    });
  }

  loadModerationReports(): void {
    this.isLoadingReports.set(true);
    this.moderationService.getReports().subscribe({
      next: (data) => {
        this.reports.set(data);
        this.isLoadingReports.set(false);
      },
      error: () => this.isLoadingReports.set(false),
    });
  }

  loadLostReports(): void {
    this.isLoadingPosts.set(true);
    this.lostPetService.getAll().subscribe({
      next: (data) => {
        this.lostReports.set(data);
        this.isLoadingPosts.set(false);
      },
      error: () => this.isLoadingPosts.set(false),
    });
  }

  loadAllies(): void {
    this.isLoadingAllies.set(true);
    this.allyService.getAllAdmin().subscribe({
      next: (data) => {
        this.allies.set(data);
        this.isLoadingAllies.set(false);
      },
      error: () => this.isLoadingAllies.set(false),
    });
  }

  getRoleSelectClass(role: UserRole): string {
    return getRoleMeta(role)?.selectClass || 'text-slate-700 dark:text-slate-300';
  }

  getAdoptionStatusBadge(status?: string) {
    return (
      ADOPTION_STATUS_META[status || 'NO_EN_ADOPCION'] ||
      ADOPTION_STATUS_META['NO_EN_ADOPCION']
    );
  }

  getReportStatusMeta(status: ContentReportStatus) {
    return REPORT_STATUS_META[status] || REPORT_STATUS_META['PENDIENTE'];
  }

  getReportReasonLabel(reason: ContentReport['reason']) {
    return REPORT_REASON_LABELS[reason] || reason;
  }

  getReportTargetLabel(target: ContentReport['targetType']) {
    return REPORT_TARGET_LABELS[target] || target;
  }

  getPostTypeMeta(type: LostPetType | string) {
    return (
      LOST_PET_TYPE_LABELS[type] || {
        label: type,
        badgeClass: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
      }
    );
  }

  getAllyCategoryLabel(category: AllyCategory) {
    const match = ALLY_CATEGORY_OPTIONS.find((c) => c.value === category);
    return match ? match.label : category;
  }

  getModerationActionMeta(action?: ModerationAction | null): ModerationActionMeta | undefined {
    return action ? MODERATION_ACTION_META_MAP.get(action) : undefined;
  }

  availableModerationActions(report: ContentReport): ModerationActionMeta[] {
    if (report.targetType === 'USER_ACCOUNT') {
      return MODERATION_ACTION_OPTIONS.filter((opt) => opt.value !== 'DELETE_CONTENT');
    }
    return MODERATION_ACTION_OPTIONS;
  }

  isModerationActionDisabled(report: ContentReport, action: ModerationAction): boolean {
    if (action !== 'SUSPEND_USER' && action !== 'DELETE_AND_SUSPEND') {
      return false;
    }
    const author = report.targetSummary?.author;
    if (!author) return false;
    return author.role === UserRole.ADMIN || author.id === this.currentAdminId();
  }

  selectModerationNotePreset(preset: string): void {
    this.reportResolutionForm.adminNotes = preset;
  }

  getRecommendedEscalationHint(report: ContentReport): string {
    const prior = report.targetSummary?.author?.priorSanctionsCount || 0;
    if (report.reason === 'MALTRATO_ANIMAL' || prior >= 2) {
      return `Historial crítico (${prior} sanción(es) previas o maltrato): se recomienda Nivel 3–4 (Suspensión y purga en cascada).`;
    }
    if (report.reason === 'LENGUAJE_OFENSIVO' || prior === 1) {
      return `Infracción de convivencia (${prior} sanción(es) previas): se recomienda Nivel 2 (Retirar contenido) o Nivel 3–4 si es reincidencia grave.`;
    }
    return 'Sin sanciones previas registradas: se recomienda evaluar entre Nivel 1 (Advertencia formal) o Nivel 2 (Retirar contenido).';
  }

  calcPercentage(value: number, total: number): number {
    if (!total || total === 0) return 0;
    return Math.min(100, Math.round((value / total) * 100));
  }

  getActionBadgeClass(action: string): string {
    switch (action) {
      case 'LOGIN_SUCCESS':
        return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30';
      case 'LOGIN_FAILED':
        return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30';
      case 'LOGIN_BLOCKED':
        return 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30';
      case 'USER_REGISTERED':
        return 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30';
      case 'SYSTEM_ERROR':
      case 'MODERATION_DELETE_AND_SUSPEND':
      case 'MODERATION_SUSPEND_USER':
        return 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/40 font-black';
      case 'MODERATION_DELETE_CONTENT':
      case 'MODERATION_WARN_AUTHOR':
        return 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40';
      case 'MODERATION_DISMISS':
      case 'MODERATION_MARK_REVIEWING':
        return 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30';
      case 'THROTTLE_BLOCKED':
        return 'bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/40';
      case 'LOGOUT':
        return 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30';
      default:
        return 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
    }
  }

  async onUpdateUserRole(user: User, newRole: UserRole): Promise<void> {
    if (user.role === newRole) return;

    if (newRole === UserRole.ADMIN) {
      const confirmed = await this.confirmService.confirm({
        title: 'Asignar rol de Administrador',
        message: `¿Confirmas otorgar permisos totales de Administrador a ${user.fullName}?`,
        submessage: 'Tendrá acceso completo al centro de mando, usuarios y registros.',
        confirmText: 'Sí, otorgar Admin',
        cancelText: 'Cancelar',
        type: 'danger',
        icon: 'shield',
      });
      if (!confirmed) {
        this.loadUsers();
        return;
      }
    }

    const roleLabel = getRoleMeta(newRole)?.label || newRole;
    this.userService.update(user.id, { role: newRole }).subscribe({
      next: () => {
        this.notification.success('Rol actualizado', `Se asignó "${roleLabel}" a ${user.fullName}`);
        this.loadUsers();
        this.loadStats();
      },
      error: () => this.loadUsers(),
    });
  }

  onUpdateUserVerificationLevel(user: User, level: number): void {
    if ((user.verificationLevel ?? 0) === level) return;
    this.userService.update(user.id, { verificationLevel: level }).subscribe({
      next: () => {
        this.notification.success(
          'Verificación actualizada',
          `${user.fullName} ahora tiene Nivel ${level}.`,
        );
        this.loadUsers();
      },
      error: () => this.loadUsers(),
    });
  }

  onToggleUserStatus(user: User): void {
    const nextStatus = !user.isActive;
    this.userService.update(user.id, { isActive: nextStatus }).subscribe({
      next: () => {
        this.notification.info(
          'Estado actualizado',
          `Usuario ${user.fullName} ahora está ${nextStatus ? 'Activo' : 'Suspendido'}`,
        );
        this.loadUsers();
        this.loadStats();
      },
    });
  }

  openResolveReportModal(report: ContentReport): void {
    this.resolvingReport.set(report);
    const defaultAction: ModerationAction =
      report.actionTaken ||
      (report.status === 'DESESTIMADO'
        ? 'DISMISS'
        : report.status === 'SANCIONADO'
          ? 'WARN_AUTHOR'
          : 'MARK_REVIEWING');
    this.reportResolutionForm = {
      action: defaultAction,
      adminNotes: report.adminResolutionNotes || '',
    };
  }

  async submitReportResolution(): Promise<void> {
    const report = this.resolvingReport();
    if (!report) return;

    const actionMeta = this.getModerationActionMeta(this.reportResolutionForm.action);
    if (actionMeta?.destructive) {
      const confirmed = await this.confirmService.confirm({
        title: `Confirmar: ${actionMeta.label}`,
        message: `¿Ejecutar "${actionMeta.label}" sobre "${report.targetSummary?.title || report.targetId}"?`,
        submessage: actionMeta.description,
        confirmText: 'Sí, ejecutar sanción',
        cancelText: 'Cancelar',
        type: 'danger',
        icon: 'shield',
      });
      if (!confirmed) return;
    }

    this.isSavingReport.set(true);
    this.moderationService
      .resolveReport(report.id, {
        action: this.reportResolutionForm.action,
        adminNotes: this.reportResolutionForm.adminNotes.trim() || undefined,
      })
      .subscribe({
        next: (saved) => {
          this.isSavingReport.set(false);
          this.resolvingReport.set(null);
          const extraCascaded =
            saved.cascadedReportsCount && saved.cascadedReportsCount > 0
              ? ` (${saved.cascadedReportsCount} reporte(s) duplicados cerrados)`
              : '';
          const purge = saved.purgeSummary;
          const purgeText = purge
            ? ` Purga en cascada: ${purge.lostReportsRemoved} reporte(s), ${purge.petsRemoved} mascota(s), ${purge.reportCommentsDeleted + purge.petCommentsDeleted} comentario(s) y ${purge.sightingsDeleted} avistamiento(s) retirados.`
            : '';
          this.notification.success(
            'Moderación aplicada',
            `${actionMeta?.label || 'Dictamen'} ejecutado correctamente.${extraCascaded}${purgeText}`,
          );
          this.loadModerationReports();
          this.loadStats();
          this.loadUsers();
          this.loadPets();
          this.loadLostReports();
        },
        error: (err) => {
          this.isSavingReport.set(false);
          this.notification.error(
            'Error al dictaminar',
            err?.error?.message || 'No se pudo aplicar la medida de moderación.',
          );
        },
      });
  }

  onUpdatePostStatus(post: LostPetReport, status: LostPetStatus): void {
    if (post.status === status) return;
    this.lostPetService.updateStatus(post.id, status).subscribe({
      next: () => {
        const label = LOST_PET_STATUS_META[status]?.label || status;
        this.notification.success('Estado actualizado', `La publicación ahora está "${label}".`);
        this.loadLostReports();
        this.loadStats();
      },
      error: () => this.loadLostReports(),
    });
  }

  async onDeleteLostReport(post: LostPetReport): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: 'Eliminar publicación del muro',
      message: `¿Archivar la publicación "${post.petName || 'Sin nombre'}"?`,
      submessage: 'Dejará de aparecer en el muro comunitario público.',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'megaphone',
    });
    if (!confirmed) return;

    this.lostPetService.delete(post.id).subscribe({
      next: () => {
        this.notification.success('Publicación archivada', 'El reporte fue retirado del muro.');
        this.loadLostReports();
        this.loadStats();
      },
    });
  }

  openAllyModal(ally?: Ally): void {
    this.ensureColoniasLoaded();
    this.editingAlly.set(ally || null);
    this.isAllyModalOpen.set(true);
  }

  onAllySaved(): void {
    this.loadAllies();
    this.loadStats();
  }

  toggleAllyActive(ally: Ally): void {
    const nextState = !ally.isActive;
    this.allyService.update(ally.id, { isActive: nextState }).subscribe({
      next: () => {
        this.notification.info(
          'Estado de aliado actualizado',
          `${ally.businessName} ahora está ${nextState ? 'Visible en el directorio' : 'Oculto'}.`,
        );
        this.loadAllies();
        this.loadStats();
      },
    });
  }

  async onPurgeUserContent(user: User): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: 'Purgar todo el contenido',
      message: `¿Deseas borrar en cascada todo el rastro público de ${user.fullName}?`,
      submessage:
        'Se suspenderá la cuenta (si no lo estaba) y se retirarán todas sus publicaciones, mascotas en adopción, comentarios en publicaciones/adopciones, avistamientos, solicitudes abiertas y reportes pendientes.',
      confirmText: 'Sí, purgar todo',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    this.userService.purgeUserContent(user.id).subscribe({
      next: ({ summary }) => {
        this.notification.success(
          'Contenido purgado en cascada',
          `Se retiraron ${summary.lostReportsRemoved} reporte(s), ${summary.petsRemoved} mascota(s), ${summary.reportCommentsDeleted + summary.petCommentsDeleted} comentario(s) y ${summary.sightingsDeleted} avistamiento(s).`,
        );
        this.loadUsers();
        this.loadPets();
        this.loadLostReports();
        this.loadModerationReports();
        this.loadStats();
      },
      error: (err) => {
        this.notification.error(
          'Error al purgar contenido',
          err?.error?.message || 'No se pudo completar la limpieza en cascada.',
        );
      },
    });
  }

  async onDeleteUser(user: User): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: 'Eliminar usuario',
      message: `¿Estás seguro de eliminar a ${user.fullName}?`,
      submessage: 'Se eliminarán también todas sus mascotas asociadas de la base de datos.',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'user',
    });
    if (!confirmed) return;

    this.userService.delete(user.id).subscribe({
      next: () => {
        this.notification.success('Usuario eliminado', `La cuenta de ${user.fullName} fue eliminada`);
        this.loadUsers();
        this.loadPets();
        this.loadStats();
      },
    });
  }

  async onDeletePet(pet: Pet): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: 'Dar de baja mascota',
      message: `¿Estás seguro de dar de baja el registro de ${pet.name}?`,
      submessage: 'La ficha se archivará con baja lógica en el sistema.',
      confirmText: 'Sí, dar de baja',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    this.petService.delete(pet.id).subscribe({
      next: () => {
        this.notification.success('Mascota dada de baja', `${pet.name} fue archivada`);
        this.loadPets();
        this.loadStats();
      },
    });
  }

  onInvalidatePrivacyVersion(): void {
    if (!this.isAdmin()) {
      this.notification.error('Acceso denegado', 'Solo el rol de Administrador puede editar el Aviso de Privacidad.');
      return;
    }
    this.isPrivacyEditorOpen.set(true);
  }

  onPrivacyPolicySaved(): void {
    this.loadUsers();
    this.loadStats();
  }
}
