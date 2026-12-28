import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Ally, AllyCategory } from '../../../../core/models/ally.model';
import { Colonia } from '../../../../core/models/colonia.model';
import { AllyService } from '../../../../core/services/ally.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { ALLY_CATEGORY_OPTIONS } from '../../admin-metadata';

@Component({
  selector: 'app-admin-ally-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-ally-modal.component.html',
})
export class AdminAllyModalComponent {
  private readonly allyService = inject(AllyService);
  private readonly notification = inject(NotificationService);

  isOpen = input<boolean>(false);
  ally = input<Ally | null>(null);
  colonias = input<Colonia[]>([]);
  saved = output<void>();
  closed = output<void>();

  readonly allyCategoryOptions = ALLY_CATEGORY_OPTIONS;
  readonly isSaving = signal(false);
  readonly attempted = signal(false);

  form: {
    businessName: string;
    category: AllyCategory;
    phone: string;
    whatsappPhone: string;
    coloniaId: string;
    address: string;
    description: string;
    hasPromotionForAdopters: boolean;
    promotionDescription: string;
  } = {
    businessName: '',
    category: 'VETERINARIA',
    phone: '',
    whatsappPhone: '',
    coloniaId: '',
    address: '',
    description: '',
    hasPromotionForAdopters: false,
    promotionDescription: '',
  };

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const target = this.ally();
      if (!open) return;
      untracked(() => {
        this.attempted.set(false);
        this.form = target
          ? {
              businessName: target.businessName,
              category: target.category,
              phone: target.phone,
              whatsappPhone: target.whatsappPhone || '',
              coloniaId: target.coloniaId || '',
              address: target.address,
              description: target.description || '',
              hasPromotionForAdopters: target.hasPromotionForAdopters,
              promotionDescription: target.promotionDescription || '',
            }
          : {
              businessName: '',
              category: 'VETERINARIA',
              phone: '',
              whatsappPhone: '',
              coloniaId: '',
              address: '',
              description: '',
              hasPromotionForAdopters: false,
              promotionDescription: '',
            };
      });
    });
  }

  save(): void {
    this.attempted.set(true);
    if (!this.form.businessName.trim() || !this.form.phone.trim() || !this.form.address.trim()) {
      this.notification.warning('Campos obligatorios', 'Indica nombre, teléfono y dirección del aliado.');
      return;
    }

    const payload: Partial<Ally> = {
      businessName: this.form.businessName.trim(),
      category: this.form.category,
      phone: this.form.phone.trim(),
      whatsappPhone: this.form.whatsappPhone.trim() || undefined,
      coloniaId: this.form.coloniaId || undefined,
      address: this.form.address.trim(),
      description: this.form.description.trim() || undefined,
      hasPromotionForAdopters: this.form.hasPromotionForAdopters,
      promotionDescription: this.form.hasPromotionForAdopters
        ? this.form.promotionDescription.trim() || undefined
        : undefined,
    };

    this.isSaving.set(true);
    const editId = this.ally()?.id;
    const request$ = editId
      ? this.allyService.update(editId, payload)
      : this.allyService.create(payload);

    request$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.notification.success(
          editId ? 'Aliado actualizado' : 'Aliado registrado',
          `${payload.businessName} guardado correctamente.`,
        );
        this.saved.emit();
        this.closed.emit();
      },
      error: () => {
        this.isSaving.set(false);
        this.notification.error('Error', 'No se pudo guardar la información del aliado.');
      },
    });
  }
}
