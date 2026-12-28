import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService, DEFAULT_PRIVACY_POLICY_CONFIG } from '../../../../core/services/auth.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { UserService } from '../../../../core/services/user.service';

@Component({
  selector: 'app-admin-privacy-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-privacy-modal.component.html',
})
export class AdminPrivacyModalComponent {
  private readonly authService = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly notification = inject(NotificationService);

  isOpen = input<boolean>(false);
  saved = output<void>();
  closed = output<void>();

  readonly isSaving = signal(false);
  readonly attempted = signal(false);

  form = {
    version: '2026-v1.0',
    title: DEFAULT_PRIVACY_POLICY_CONFIG.title,
    introBanner: DEFAULT_PRIVACY_POLICY_CONFIG.introBanner,
    content: DEFAULT_PRIVACY_POLICY_CONFIG.content,
    invalidateUsers: true,
  };

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (!open) return;
      untracked(() => {
        const active = this.authService.privacyPolicy();
        this.attempted.set(false);
        this.form = {
          version: active.version || '2026-v2.0',
          title: active.title || DEFAULT_PRIVACY_POLICY_CONFIG.title,
          introBanner: active.introBanner || DEFAULT_PRIVACY_POLICY_CONFIG.introBanner,
          content: active.content || DEFAULT_PRIVACY_POLICY_CONFIG.content,
          invalidateUsers: true,
        };
        this.userService.getPrivacyPolicy().subscribe({
          next: (policy) => {
            if (policy?.content && this.isOpen()) {
              this.form = {
                version: policy.version || '2026-v2.0',
                title: policy.title || DEFAULT_PRIVACY_POLICY_CONFIG.title,
                introBanner: policy.introBanner || DEFAULT_PRIVACY_POLICY_CONFIG.introBanner,
                content: policy.content || DEFAULT_PRIVACY_POLICY_CONFIG.content,
                invalidateUsers: true,
              };
            }
          },
          error: () => {},
        });
      });
    });
  }

  restoreDefault(): void {
    this.form = {
      ...this.form,
      title: DEFAULT_PRIVACY_POLICY_CONFIG.title,
      introBanner: DEFAULT_PRIVACY_POLICY_CONFIG.introBanner,
      content: DEFAULT_PRIVACY_POLICY_CONFIG.content,
    };
    this.notification.info('Texto restaurado', 'Se cargó la redacción predeterminada del Aviso de Privacidad.');
  }

  save(): void {
    if (!this.authService.isAdmin()) return;
    this.attempted.set(true);
    if (!this.form.version.trim() || !this.form.content.trim()) {
      this.notification.warning('Campos obligatorios', 'Indica la versión legal y el contenido del Aviso de Privacidad.');
      return;
    }

    this.isSaving.set(true);
    this.userService
      .resetPrivacyTerms({
        newVersion: this.form.version.trim(),
        title: this.form.title.trim() || DEFAULT_PRIVACY_POLICY_CONFIG.title,
        introBanner: this.form.introBanner.trim(),
        content: this.form.content.trim(),
        invalidateUsers: this.form.invalidateUsers,
      })
      .subscribe({
        next: (res) => {
          this.isSaving.set(false);
          if (res?.policy) {
            this.authService.applyUpdatedPrivacyPolicy(res.policy);
          } else {
            this.authService.refreshPrivacyPolicy();
          }
          this.notification.success(
            'Aviso de Privacidad Actualizado',
            res?.message || 'Se guardó el nuevo Aviso de Privacidad y se actualizó la versión legal.',
          );
          this.saved.emit();
          this.closed.emit();
        },
        error: () => {
          this.isSaving.set(false);
          this.notification.error('Error', 'No se pudo actualizar el Aviso de Privacidad.');
        },
      });
  }
}
