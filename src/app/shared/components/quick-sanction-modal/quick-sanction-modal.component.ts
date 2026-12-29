import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ContentReportReason,
  ModerationAction,
  ModerationService,
  ReportTargetType,
} from '../../../core/services/moderation.service';
import { PurgeUserContentSummary } from '../../../core/services/user.service';
import { NotificationService } from '../../../core/services/notification.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ScrollLockService } from '../../../core/services/scroll-lock.service';

export interface QuickSanctionEvent {
  action: ModerationAction;
  targetId: string;
  authorId?: string;
  purgeSummary?: PurgeUserContentSummary;
}

interface SanctionLevelOption {
  action: ModerationAction;
  tier: string;
  title: string;
  description: string;
  destructive: boolean;
  requiresConfirm: boolean;
  activeClass: string;
}

@Component({
  selector: 'app-quick-sanction-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div
      class="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-md animate-fadeIn overflow-y-auto overscroll-contain"
      (click)="closed.emit()"
    >
      <div
        class="liquid-glass rounded-3xl p-5 sm:p-6 max-w-lg w-full shadow-2xl border border-amber-500/30 space-y-4 my-auto max-h-[90dvh] overflow-y-auto overscroll-contain"
        (click)="$event.stopPropagation()"
      >
        <!-- Header -->
        <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-slate-800">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <svg class="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </svg>
            </div>
            <div>
              <p class="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                Moderación Rápida · Administrador
              </p>
              <h3 class="text-base font-black text-slate-900 dark:text-white leading-tight">
                Sancionar a {{ authorName() }}
              </h3>
            </div>
          </div>

          <button
            type="button"
            (click)="closed.emit()"
            class="w-8 h-8 rounded-full bg-slate-200/80 dark:bg-slate-800/80 hover:bg-rose-500 hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <!-- Evidence preview -->
        @if (contentPreview()) {
          <div class="p-3 rounded-2xl bg-slate-100/90 dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800 space-y-1">
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Evidencia registrada
            </span>
            <p class="text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed break-words line-clamp-4">
              «{{ contentPreview() }}»
            </p>
          </div>
        }

        <!-- Escalation levels -->
        <div class="space-y-2">
          <label class="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Nivel de sanción (Escalera de moderación)
          </label>
          <div class="space-y-1.5">
            @for (lvl of levels; track lvl.action) {
              <button
                type="button"
                (click)="selectedAction.set(lvl.action)"
                class="w-full p-3 rounded-2xl border text-left transition-all cursor-pointer"
                [ngClass]="
                  selectedAction() === lvl.action
                    ? lvl.activeClass
                    : 'bg-white/60 dark:bg-slate-900/45 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                "
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-black text-slate-900 dark:text-white">
                    {{ lvl.title }}
                  </span>
                  <span
                    class="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0"
                    [ngClass]="
                      lvl.destructive
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    "
                  >
                    {{ lvl.tier }}
                  </span>
                </div>
                <p class="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                  {{ lvl.description }}
                </p>
              </button>
            }
          </div>
        </div>

        <!-- Reason selector -->
        <div class="space-y-1.5">
          <label class="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Motivo principal
          </label>
          <select
            [ngModel]="selectedReason()"
            (ngModelChange)="selectedReason.set($event)"
            class="w-full px-3 py-2 text-xs rounded-xl liquid-glass-input text-slate-900 dark:text-white"
          >
            <option value="LENGUAJE_OFENSIVO">Lenguaje ofensivo, insultos o acoso</option>
            <option value="SPAM">Spam o contenido repetitivo</option>
            <option value="MALTRATO_ANIMAL">Maltrato animal o apología de violencia</option>
            <option value="INTENTO_DE_COBRO">Intento de cobro o estafa</option>
            <option value="DATOS_FALSOS">Datos falsos o suplantación</option>
            <option value="OTRO">Otro incumplimiento de convivencia</option>
          </select>
        </div>

        <!-- Quick notes -->
        <div class="space-y-1.5">
          <label class="block text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Justificación (se guarda en auditoría y avisa al usuario)
          </label>
          <div class="flex flex-wrap gap-1.5">
            @for (chip of quickNotes; track chip) {
              <button
                type="button"
                (click)="adminNotes.set(chip)"
                class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer transition-colors text-left"
              >
                + {{ chip }}
              </button>
            }
          </div>
          <textarea
            [ngModel]="adminNotes()"
            (ngModelChange)="adminNotes.set($event)"
            rows="2"
            maxlength="1000"
            placeholder="Nota opcional para el historial de sanciones..."
            class="w-full px-3 py-2 text-xs rounded-xl liquid-glass-input text-slate-900 dark:text-white"
          ></textarea>
        </div>

        <!-- Actions -->
        <div class="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
          <button
            type="button"
            (click)="closed.emit()"
            class="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            (click)="submit()"
            [disabled]="isSubmitting()"
            class="flex-1 py-2.5 px-4 rounded-xl text-xs font-black shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all"
            [ngClass]="
              isDestructiveSelected()
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20'
            "
          >
            @if (isSubmitting()) {
              <span class="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
              <span>Aplicando...</span>
            } @else {
              <span>Aplicar sanción ahora</span>
            }
          </button>
        </div>
      </div>
    </div>
  `,
})
export class QuickSanctionModalComponent implements OnInit, OnDestroy {
  private readonly moderationService = inject(ModerationService);
  private readonly notify = inject(NotificationService);
  private readonly confirmService = inject(ConfirmService);
  private readonly scrollLock = inject(ScrollLockService);
  private readonly lockKey = `quick-sanction-${Math.random().toString(36).slice(2, 8)}`;

  targetType = input.required<ReportTargetType>();
  targetId = input.required<string>();
  authorId = input<string | undefined>(undefined);
  authorName = input.required<string>();
  contentPreview = input<string>('');

  closed = output<void>();
  sanctioned = output<QuickSanctionEvent>();

  selectedAction = signal<ModerationAction>('DELETE_CONTENT');
  selectedReason = signal<ContentReportReason>('LENGUAJE_OFENSIVO');
  adminNotes = signal<string>('');
  isSubmitting = signal<boolean>(false);

  readonly quickNotes: string[] = [
    'Lenguaje ofensivo o insultos hacia la comunidad.',
    'Falta de respeto reiterada pese a normas de convivencia.',
    'Contenido spam o ajeno al propósito de Huellitas.',
  ];

  readonly levels: SanctionLevelOption[] = [
    {
      action: 'WARN_AUTHOR',
      tier: 'Nivel 1',
      title: 'Advertencia formal',
      description: 'Envía aviso al usuario y suma una marca en su historial sin borrar el comentario.',
      destructive: false,
      requiresConfirm: false,
      activeClass: 'border-amber-500/60 bg-amber-500/10 ring-2 ring-amber-500/30',
    },
    {
      action: 'DELETE_CONTENT',
      tier: 'Nivel 2',
      title: 'Eliminar comentario',
      description: 'Retira el comentario de inmediato, guarda evidencia y notifica al autor.',
      destructive: true,
      requiresConfirm: false,
      activeClass: 'border-orange-500/60 bg-orange-500/10 ring-2 ring-orange-500/30',
    },
    {
      action: 'SUSPEND_USER',
      tier: 'Nivel 3',
      title: 'Suspender cuenta',
      description: 'Cierra la sesión del usuario al instante y bloquea su acceso.',
      destructive: true,
      requiresConfirm: true,
      activeClass: 'border-rose-500/60 bg-rose-500/10 ring-2 ring-rose-500/30',
    },
    {
      action: 'DELETE_AND_SUSPEND',
      tier: 'Nivel 4 · Purga total',
      title: 'Sanción máxima: Eliminar + Suspender + Purga en cascada',
      description: 'Borra este comentario, suspende la cuenta y retira todo su contenido público en Huellitas.',
      destructive: true,
      requiresConfirm: true,
      activeClass: 'border-rose-600/80 bg-rose-500/15 ring-2 ring-rose-500/40',
    },
  ];

  ngOnInit(): void {
    this.scrollLock.lock(this.lockKey);
  }

  ngOnDestroy(): void {
    this.scrollLock.unlock(this.lockKey);
  }

  isDestructiveSelected(): boolean {
    return this.levels.some((l) => l.action === this.selectedAction() && l.destructive);
  }

  async submit(): Promise<void> {
    const chosen = this.levels.find((l) => l.action === this.selectedAction());
    if (chosen?.requiresConfirm) {
      const confirmed = await this.confirmService.confirm({
        title: `Confirmar: ${chosen.title}`,
        message: `¿Aplicar "${chosen.title}" a ${this.authorName()}?`,
        submessage: chosen.description,
        confirmText: 'Sí, sancionar',
        cancelText: 'Cancelar',
        type: 'danger',
        icon: 'shield',
      });
      if (!confirmed) return;
    }

    this.isSubmitting.set(true);
    this.moderationService
      .quickSanction({
        targetType: this.targetType(),
        targetId: this.targetId(),
        action: this.selectedAction(),
        reason: this.selectedReason(),
        adminNotes: this.adminNotes().trim() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.isSubmitting.set(false);
          const purge = res.purgeSummary;
          const detail = purge
            ? `Purga en cascada: ${purge.lostReportsRemoved} reporte(s), ${purge.petsRemoved} mascota(s), ${purge.reportCommentsDeleted + purge.petCommentsDeleted} comentario(s) y ${purge.sightingsDeleted} avistamiento(s) retirados.`
            : 'La acción quedó registrada en la bitácora de moderación.';
          this.notify.success('Sanción aplicada', detail);
          this.sanctioned.emit({
            action: this.selectedAction(),
            targetId: this.targetId(),
            authorId: res.targetAuthorId || this.authorId(),
            purgeSummary: purge,
          });
          this.closed.emit();
        },
        error: (err: { error?: { message?: string | string[] } }) => {
          this.isSubmitting.set(false);
          const rawMsg = err?.error?.message;
          const msg = Array.isArray(rawMsg)
            ? rawMsg[0]
            : rawMsg || 'No se pudo aplicar la sanción.';
          this.notify.error('Error al sancionar', msg);
        },
      });
  }
}
