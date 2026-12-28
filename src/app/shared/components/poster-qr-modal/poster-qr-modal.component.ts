import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NotificationService } from '../../../core/services/notification.service';
import { ScrollLockService } from '../../../core/services/scroll-lock.service';
import {
  PosterColorMode,
  PosterPhotoFit,
  PosterPngFormat,
  PosterPrintLayout,
  PosterQrCategory,
  PosterQrPayload,
  PosterRenderOptions,
  PosterTheme,
  formatPosterDateLabel,
  formatPosterPhone,
  getDefaultPrintLayoutForCategory,
  getPosterTheme,
  getQuickNotesForCategory,
  resolvePosterPhotos,
} from './poster-qr.models';
import { buildPosterPrintHtml } from './poster-print-html.util';
import { renderPosterToPngBlob } from './poster-canvas.util';

export type { PosterQrCategory, PosterQrPayload };

/**
 * Estudio interactivo para generar carteles comunitarios con Código QR escaneable.
 * Soporta vista previa fiel en vivo, selección de foto, encuadre, modo color / ahorro
 * de tinta (B/N), 3 formatos de impresión Carta (1 completo, con 6 tiras recortables,
 * o 2 media carta lado a lado), exportación PNG HD / Historia 9:16 y compartir nativo.
 */
@Component({
  selector: 'app-poster-qr-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './poster-qr-modal.component.html',
})
export class PosterQrModalComponent implements OnInit, OnDestroy {
  data = input.required<PosterQrPayload>();
  closed = output<void>();

  private notify = inject(NotificationService);
  private scrollLock = inject(ScrollLockService);

  qrDataUrl = signal<string>('');
  includePhone = signal<boolean>(true);
  showReward = signal<boolean>(true);
  customNote = signal<string>('');
  colorMode = signal<PosterColorMode>('COLOR');
  printLayout = signal<PosterPrintLayout>('SINGLE_TEAROFF');
  pngFormat = signal<PosterPngFormat>('POSTER_HD');
  photoFit = signal<PosterPhotoFit>('cover');
  selectedPhotoIndex = signal<number>(0);

  isExportingPng = signal<boolean>(false);
  isSharingNative = signal<boolean>(false);

  readonly tearOffItems = [1, 2, 3, 4, 5, 6];

  readonly posterTheme = computed<PosterTheme>(() =>
    getPosterTheme(this.data().category),
  );

  readonly quickNotes = computed<string[]>(() =>
    getQuickNotesForCategory(this.data().category),
  );

  readonly availablePhotos = computed<string[]>(() =>
    resolvePosterPhotos(this.data()),
  );

  readonly activePhotoUrl = computed<string>(() => {
    const photos = this.availablePhotos();
    if (photos.length === 0) return '';
    const idx = Math.min(Math.max(this.selectedPhotoIndex(), 0), photos.length - 1);
    return photos[idx];
  });

  readonly metaSummary = computed(() => {
    const d = this.data();
    return [d.species, d.gender, d.approxAge].filter(Boolean).join(' · ');
  });

  readonly formattedDate = computed(() =>
    formatPosterDateLabel(this.data().incidentDate),
  );

  readonly formattedPhone = computed(() =>
    formatPosterPhone(this.data().contactPhone),
  );

  readonly canNativeShare = computed(() => {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    );
  });

  constructor() {
    effect(() => {
      const payload = this.data();
      untracked(() => {
        this.includePhone.set(Boolean(payload.contactPhone));
        this.showReward.set(Boolean(payload.rewardOffered));
        this.printLayout.set(getDefaultPrintLayoutForCategory(payload.category));
        this.selectedPhotoIndex.set(0);
        this.generateQr(payload.directUrl);
      });
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }

  ngOnInit(): void {
    this.scrollLock.lock('poster-qr-modal', 'modal');
  }

  ngOnDestroy(): void {
    this.scrollLock.unlock('poster-qr-modal', 'modal');
  }

  close(): void {
    this.closed.emit();
  }

  applyQuickNote(note: string): void {
    this.customNote.set(note);
  }

  private getRenderOptions(): PosterRenderOptions {
    return {
      colorMode: this.colorMode(),
      printLayout: this.printLayout(),
      photoFit: this.photoFit(),
      selectedPhotoUrl: this.activePhotoUrl(),
      includePhone: this.includePhone(),
      showReward: this.showReward(),
      customNote: this.customNote(),
      qrDataUrl: this.qrDataUrl(),
      formattedPhone: this.formattedPhone(),
      metaSummary: this.metaSummary(),
      formattedDate: this.formattedDate(),
    };
  }

  private buildSafeFileName(): string {
    const slug = (this.data().petName || 'huellitas-cartel')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/(^-|-$)/g, '');
    const suffix = this.pngFormat() === 'STORY_9_16' ? 'historia' : 'cartel';
    const mode = this.colorMode() === 'INK_SAVER' ? '-bn' : '';
    return `${suffix}-${slug || 'huellitas'}${mode}.png`;
  }

  private async generateQr(url: string): Promise<void> {
    if (!url) return;
    try {
      const qrcodeModule = (await import('qrcode')) as unknown as {
        default?: typeof import('qrcode');
        toDataURL?: typeof import('qrcode').toDataURL;
      };
      const toDataURL = qrcodeModule.default?.toDataURL ?? qrcodeModule.toDataURL;
      if (!toDataURL) {
        throw new Error('QR generator unavailable');
      }
      // Nivel H de corrección de errores: más resistente a lluvia, dobleces y suciedad en postes
      const dataUrl = await toDataURL(url, {
        width: 420,
        margin: 1,
        errorCorrectionLevel: 'H',
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });
      this.qrDataUrl.set(dataUrl);
    } catch {
      this.notify.error('No se pudo generar el código QR para este enlace.');
    }
  }

  copyQrLink(): void {
    const url = this.data().directUrl;
    if (!url || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(url)
      .then(() => this.notify.success('Enlace directo copiado al portapapeles'))
      .catch(() => this.notify.warning('No se pudo copiar automáticamente el enlace.'));
  }

  async downloadPngPoster(): Promise<void> {
    if (this.isExportingPng() || !this.qrDataUrl()) return;
    this.isExportingPng.set(true);

    try {
      const blob = await renderPosterToPngBlob(
        this.data(),
        this.posterTheme(),
        this.getRenderOptions(),
        this.pngFormat(),
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = this.buildSafeFileName();
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      this.notify.success(
        this.pngFormat() === 'STORY_9_16'
          ? 'Historia vertical (9:16) descargada en HD'
          : 'Cartel PNG descargado en HD',
      );
    } catch {
      this.notify.error('No se pudo exportar el PNG. Usa la opción de Imprimir / PDF.');
    } finally {
      this.isExportingPng.set(false);
    }
  }

  async sharePosterNative(): Promise<void> {
    if (this.isSharingNative() || !this.qrDataUrl() || !this.canNativeShare()) return;
    this.isSharingNative.set(true);

    try {
      const blob = await renderPosterToPngBlob(
        this.data(),
        this.posterTheme(),
        this.getRenderOptions(),
        this.pngFormat(),
      );
      const file = new File([blob], this.buildSafeFileName(), { type: 'image/png' });
      if (!navigator.canShare({ files: [file] })) {
        await this.downloadPngPoster();
        return;
      }
      await navigator.share({
        title: `${this.posterTheme().bannerLabel}: ${this.data().petName}`,
        text: `${this.posterTheme().bannerLabel} en ${this.data().coloniaName || 'Dolores Hidalgo'}. Escanea el QR para ver detalles en vivo: ${this.data().directUrl}`,
        files: [file],
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        this.notify.warning('No se pudo compartir directamente. Descarga la imagen PNG.');
      }
    } finally {
      this.isSharingNative.set(false);
    }
  }

  /**
   * Abre una vista previa de impresión limpia en tamaño Carta (sin scripts inline),
   * enlaza botones de barra superior con addEventListener y espera la carga de imágenes
   * antes de abrir el cuadro de diálogo de impresión.
   */
  printPosterSheet(): void {
    const qrUrl = this.qrDataUrl();
    if (!qrUrl) return;

    const html = buildPosterPrintHtml(
      this.data(),
      this.posterTheme(),
      this.getRenderOptions(),
    );
    if (!html) {
      this.notify.error('No se pudo validar la imagen QR generada.');
      return;
    }

    const printWin = window.open('', '_blank', 'width=1024,height=920');
    if (!printWin) {
      this.notify.warning('Tu navegador bloqueó la ventana de impresión. Descarga el cartel en PNG.');
      return;
    }
    printWin.opener = null;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();

    const printBtn = printWin.document.getElementById('btn-print-poster');
    printBtn?.addEventListener('click', () => {
      printWin.focus();
      printWin.print();
    });
    const closeBtn = printWin.document.getElementById('btn-close-poster');
    closeBtn?.addEventListener('click', () => {
      printWin.close();
    });

    const images = Array.from(printWin.document.images || []);
    const waitForImages = Promise.all(
      images.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      }),
    );
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 2500));

    void Promise.race([waitForImages, timeout]).then(() => {
      try {
        if (!printWin.closed) {
          printWin.focus();
          printWin.print();
        }
      } catch {
        // Ignore if popup was closed before print triggered.
      }
    });
  }
}
