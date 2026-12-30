import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  PublicUserProfile,
  UserService,
} from '../../../core/services/user.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { NavigationHistoryService } from '../../../core/services/navigation-history.service';
import { SeoService } from '../../../core/services/seo.service';
import { UserRole } from '../../../core/models/user.model';
import { BRAND_CONFIG } from '../../../core/constants/brand.constants';
import {
  QuickSanctionEvent,
  QuickSanctionModalComponent,
} from '../../../shared/components/quick-sanction-modal/quick-sanction-modal.component';

type ProfileSectionTab = 'ACTIVE' | 'RESOLVED';

@Component({
  selector: 'app-public-profile',
  standalone: true,
  imports: [CommonModule, RouterLink, QuickSanctionModalComponent],
  template: `
    <div class="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-7 space-y-5">
      <!-- Top bar -->
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          (click)="goBack()"
          class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors cursor-pointer"
        >
          <span>{{ navHistory.getBackLabel('← Volver') }}</span>
        </button>

        @if (isOwnProfile()) {
          <a
            routerLink="/perfil"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-bold transition-colors"
          >
            Editar mi perfil
          </a>
        }
      </div>

      @if (isLoading()) {
        <div class="liquid-glass rounded-3xl p-10 text-center space-y-3 border border-slate-200/80 dark:border-slate-800">
          <div class="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p class="text-xs text-slate-500 dark:text-slate-400">Cargando perfil...</p>
        </div>
      } @else if (errorMessage()) {
        <div class="liquid-glass rounded-3xl p-10 text-center space-y-3 border border-slate-200/80 dark:border-slate-800">
          <h2 class="text-base font-bold text-slate-900 dark:text-white">{{ errorMessage() }}</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Es posible que la cuenta haya sido desactivada o ya no esté disponible.
          </p>
          <a
            routerLink="/"
            class="inline-block px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
          >
            Volver al Muro
          </a>
        </div>
      } @else if (profile(); as p) {
        <!-- Public Profile Header -->
        <section class="liquid-glass rounded-3xl p-5 sm:p-7 border border-slate-200/80 dark:border-slate-800 shadow-lg space-y-5">
          <div class="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
            <div class="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border-2 border-emerald-500/30 flex items-center justify-center shrink-0">
              @if (p.profilePhotoUrl) {
                <img [src]="p.profilePhotoUrl" [alt]="p.fullName" class="w-full h-full object-cover" />
              } @else {
                <span class="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-300">
                  {{ getInitials(p.fullName) }}
                </span>
              }
            </div>

            <div class="flex-1 min-w-0 space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight break-words">
                  {{ p.fullName }}
                </h1>
                <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  {{ getRoleLabel(p.role) }}
                </span>
                @if (p.adminMeta?.isBanned || (p.adminMeta && !p.adminMeta.isActive)) {
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                    Cuenta suspendida
                  </span>
                }
              </div>

              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span>{{ p.coloniaName || brand.city }}</span>
                <span>Miembro desde {{ formatDate(p.createdAt) }}</span>
                <span class="font-semibold text-emerald-700 dark:text-emerald-400">
                  Verificación Nivel {{ p.verificationLevel }}/3
                </span>
                @if (p.isPhoneVerified) {
                  <span class="text-sky-600 dark:text-sky-400 font-semibold">
                    ✓ Teléfono verificado
                  </span>
                }
              </div>

              <div class="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold">
                <span class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200">
                  {{ p.stats.activePostsCount }} activa(s)
                </span>
                <span class="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  {{ p.stats.resolvedPostsCount }} resuelta(s)
                </span>
              </div>
            </div>
          </div>

          <p class="text-[11px] text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            Por privacidad, Huellitas no muestra correo electrónico ni número telefónico en perfiles públicos.
          </p>
        </section>

        <!-- Admin-Only Private Moderation Panel -->
        @if (authService.isAdmin() && p.adminMeta; as meta) {
          <section class="liquid-glass rounded-3xl p-5 border border-amber-500/35 bg-amber-500/[0.04] dark:bg-amber-500/[0.06] space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-amber-500/20">
              <div>
                <span class="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 block">
                  Solo visible para Administradores
                </span>
                <h2 class="text-sm font-black text-slate-900 dark:text-white">
                  Datos privados y moderación de la cuenta
                </h2>
              </div>

              @if (canModerateUser(p)) {
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    (click)="showSanctionModal.set(true)"
                    class="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer transition-colors"
                  >
                    Sancionar usuario
                  </button>
                  <button
                    type="button"
                    (click)="purgeUser(p)"
                    class="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Purgar en cascada
                  </button>
                </div>
              }
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div class="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span class="text-[10px] font-bold uppercase text-slate-400 block">Correo</span>
                <span class="font-mono text-slate-800 dark:text-slate-200 break-all">{{ meta.email }}</span>
              </div>
              <div class="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span class="text-[10px] font-bold uppercase text-slate-400 block">Teléfono</span>
                <span class="font-mono text-slate-800 dark:text-slate-200">{{ meta.phone || 'Sin registrar' }}</span>
              </div>
              <div class="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span class="text-[10px] font-bold uppercase text-slate-400 block">Estado</span>
                <span
                  class="font-bold"
                  [ngClass]="meta.isBanned || !meta.isActive ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'"
                >
                  {{ meta.isBanned ? 'Suspendida / Baneada' : !meta.isActive ? 'Inactiva' : 'Activa' }}
                </span>
              </div>
              <div class="p-3 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                <span class="text-[10px] font-bold uppercase text-slate-400 block">Sanciones previas</span>
                <span
                  class="font-black"
                  [ngClass]="meta.priorSanctionsCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'"
                >
                  {{ meta.priorSanctionsCount }} strike(s)
                </span>
              </div>
            </div>
          </section>
        }

        <!-- Public Activity Tabs -->
        <div class="flex items-center gap-2 border-b border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            (click)="activeTab.set('ACTIVE')"
            class="px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer"
            [ngClass]="
              activeTab() === 'ACTIVE'
                ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            "
          >
            Publicaciones activas ({{ p.stats.activePostsCount }})
          </button>

          <button
            type="button"
            (click)="activeTab.set('RESOLVED')"
            class="px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer"
            [ngClass]="
              activeTab() === 'RESOLVED'
                ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            "
          >
            Resueltas ({{ p.stats.resolvedPostsCount }})
          </button>
        </div>

        @if (activeTab() === 'ACTIVE') {
          @if (p.stats.activePostsCount === 0) {
            <div class="liquid-glass rounded-3xl p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800">
              No tiene publicaciones activas en este momento.
            </div>
          } @else {
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              @for (pet of p.activePets; track pet.id) {
                <a
                  [routerLink]="['/adopciones', pet.id]"
                  class="liquid-glass rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/40 transition-colors flex flex-col"
                >
                  <div class="h-40 bg-slate-200/60 dark:bg-slate-900 relative overflow-hidden">
                    <img
                      [src]="pet.photoUrl || 'assets/pet-placeholder.jpg'"
                      [alt]="pet.name"
                      class="w-full h-full object-cover"
                    />
                    <span class="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                      En adopción
                    </span>
                  </div>
                  <div class="p-3.5 space-y-1">
                    <h3 class="text-sm font-bold text-slate-900 dark:text-white truncate">{{ pet.name }}</h3>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {{ pet.species }} · {{ pet.coloniaName }}
                    </p>
                  </div>
                </a>
              }

              @for (rep of p.activeReports; track rep.id) {
                <a
                  [routerLink]="['/publicacion', 'lost-' + rep.id]"
                  class="liquid-glass rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/40 transition-colors flex flex-col"
                >
                  <div class="h-40 bg-slate-200/60 dark:bg-slate-900 relative overflow-hidden">
                    <img
                      [src]="rep.photoUrl || 'assets/pet-placeholder.jpg'"
                      [alt]="rep.title"
                      class="w-full h-full object-cover"
                    />
                    <span class="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/85 text-white">
                      {{ getReportTypeLabel(rep.type) }}
                    </span>
                  </div>
                  <div class="p-3.5 space-y-1">
                    <h3 class="text-sm font-bold text-slate-900 dark:text-white truncate">{{ rep.title }}</h3>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {{ rep.coloniaName }} · {{ formatDate(rep.createdAt) }}
                    </p>
                  </div>
                </a>
              }
            </div>
          }
        } @else {
          @if (p.stats.resolvedPostsCount === 0) {
            <div class="liquid-glass rounded-3xl p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800">
              Aún no tiene publicaciones resueltas.
            </div>
          } @else {
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              @for (pet of p.resolvedPets; track pet.id) {
                <a
                  [routerLink]="['/adopciones', pet.id]"
                  class="liquid-glass rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/40 transition-colors flex flex-col"
                >
                  <div class="h-40 bg-slate-200/60 dark:bg-slate-900 relative overflow-hidden">
                    <img
                      [src]="pet.photoUrl || 'assets/pet-placeholder.jpg'"
                      [alt]="pet.name"
                      class="w-full h-full object-cover"
                    />
                    <span class="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                      ✓ Adoptada
                    </span>
                  </div>
                  <div class="p-3.5 space-y-1">
                    <h3 class="text-sm font-bold text-slate-900 dark:text-white truncate">{{ pet.name }}</h3>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {{ pet.species }} · {{ pet.coloniaName }}
                    </p>
                  </div>
                </a>
              }

              @for (rep of p.resolvedReports; track rep.id) {
                <a
                  [routerLink]="['/publicacion', 'lost-' + rep.id]"
                  class="liquid-glass rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/40 transition-colors flex flex-col"
                >
                  <div class="h-40 bg-slate-200/60 dark:bg-slate-900 relative overflow-hidden">
                    <img
                      [src]="rep.photoUrl || 'assets/pet-placeholder.jpg'"
                      [alt]="rep.title"
                      class="w-full h-full object-cover"
                    />
                    <span class="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                      ✓ Resuelta
                    </span>
                  </div>
                  <div class="p-3.5 space-y-1">
                    <h3 class="text-sm font-bold text-slate-900 dark:text-white truncate">{{ rep.title }}</h3>
                    <p class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {{ rep.coloniaName }} · {{ formatDate(rep.createdAt) }}
                    </p>
                  </div>
                </a>
              }
            </div>
          }
        }

        @if (showSanctionModal()) {
          <app-quick-sanction-modal
            [targetType]="'USER_ACCOUNT'"
            [targetId]="p.id"
            [authorId]="p.id"
            [authorName]="p.fullName"
            [contentPreview]="'Acción administrativa desde el perfil de ' + p.fullName"
            (sanctioned)="onSanctioned($event)"
            (closed)="showSanctionModal.set(false)"
          />
        }
      }
    </div>
  `,
})
export class PublicProfileComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly userService = inject(UserService);
  readonly authService = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly confirmService = inject(ConfirmService);
  readonly navHistory = inject(NavigationHistoryService);
  private readonly seo = inject(SeoService);
  readonly brand = BRAND_CONFIG;

  profile = signal<PublicUserProfile | null>(null);
  isLoading = signal<boolean>(true);
  errorMessage = signal<string>('');
  activeTab = signal<ProfileSectionTab>('ACTIVE');
  showSanctionModal = signal<boolean>(false);

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id');
        if (id) {
          this.loadProfile(id);
        }
      });
  }

  private loadProfile(id: string): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.userService.getPublicProfile(id).subscribe({
      next: (data) => {
        this.profile.set(data);
        this.seo.update({
          title: `${data.fullName} — Perfil | Huellitas Unidas DH`,
          description: `Perfil comunitario de ${data.fullName} en Huellitas Unidas DH.`,
          canonicalPath: `/perfil/${data.id}`,
          robots: 'noindex, follow',
          ogType: 'profile',
        });
        this.isLoading.set(false);
        this.activeTab.set(
          data.stats.activePostsCount > 0 ? 'ACTIVE' : 'RESOLVED',
        );
      },
      error: (err) => {
        this.profile.set(null);
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar este perfil.',
        );
      },
    });
  }

  isOwnProfile(): boolean {
    const p = this.profile();
    const myId = this.authService.currentUser()?.id;
    return Boolean(p && myId && p.id === myId);
  }

  canModerateUser(p: PublicUserProfile): boolean {
    const myId = this.authService.currentUser()?.id;
    return Boolean(
      this.authService.isAdmin() &&
        p.id !== myId &&
        p.role !== UserRole.ADMIN,
    );
  }

  onSanctioned(_event: QuickSanctionEvent): void {
    this.showSanctionModal.set(false);
    const id = this.profile()?.id;
    if (id) this.loadProfile(id);
  }

  async purgeUser(p: PublicUserProfile): Promise<void> {
    const confirmed = await this.confirmService.confirm({
      title: 'Purgar todo el contenido',
      message: `¿Borrar en cascada todo el rastro público de ${p.fullName}?`,
      submessage:
        'Se suspenderá la cuenta y se retirarán sus publicaciones, comentarios, avistamientos y reportes pendientes.',
      confirmText: 'Sí, purgar todo',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;

    this.userService.purgeUserContent(p.id).subscribe({
      next: ({ summary }) => {
        this.notify.success(
          'Contenido purgado',
          `Retirados: ${summary.lostReportsRemoved} reporte(s), ${summary.petsRemoved} mascota(s) y ${summary.reportCommentsDeleted + summary.petCommentsDeleted} comentario(s).`,
        );
        this.loadProfile(p.id);
      },
      error: (err) => {
        this.notify.error(
          'Error al purgar',
          err?.error?.message || 'No se pudo completar la purga.',
        );
      },
    });
  }

  goBack(): void {
    this.navHistory.goBack(['/']);
  }

  getInitials(name?: string): string {
    if (!name) return 'H';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  getRoleLabel(role?: UserRole): string {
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

  getReportTypeLabel(type?: string): string {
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
      default:
        return 'Reporte';
    }
  }

  formatDate(dateStr?: string): string {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
}
