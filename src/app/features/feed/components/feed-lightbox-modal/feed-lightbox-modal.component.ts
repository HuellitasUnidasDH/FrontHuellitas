import { ChangeDetectionStrategy, Component, HostListener, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FeedPost } from '../../feed.models';

@Component({
  selector: 'app-feed-lightbox-modal',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 z-[90] bg-slate-950/92 backdrop-blur-xl flex flex-col items-center justify-between p-4 sm:p-6 animate-fadeIn select-none overscroll-contain"
      (click)="closed.emit()"
    >
      <div class="w-full max-w-5xl flex items-center justify-between gap-4 text-white z-10" (click)="$event.stopPropagation()">
        <div class="min-w-0">
          <h3 class="text-sm sm:text-base font-black truncate">{{ post().title }}</h3>
          <p class="text-[11px] text-slate-300 truncate">
            {{ post().coloniaName || 'Dolores Hidalgo' }} • Foto {{ index() + 1 }} de {{ post().photos.length }}
          </p>
        </div>
        <button
          type="button"
          (click)="closed.emit()"
          class="w-9 h-9 rounded-full bg-white/15 hover:bg-rose-600 text-white flex items-center justify-center text-sm font-black transition-colors cursor-pointer flex-shrink-0"
          title="Cerrar visor"
        >
          ✕
        </button>
      </div>

      <div class="relative flex-1 w-full max-w-5xl flex items-center justify-center my-2 overflow-hidden" (click)="$event.stopPropagation()">
        @if (post().photos.length > 1) {
          <button
            type="button"
            (click)="prev()"
            class="absolute left-2 sm:left-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-slate-900/80 hover:bg-emerald-500 text-white hover:text-slate-950 flex items-center justify-center text-xl font-black shadow-xl transition-all cursor-pointer"
            title="Foto anterior"
          >
            ‹
          </button>
        }

        <img
          [src]="post().photos[index()]"
          [alt]="post().title"
          class="max-h-[75vh] max-w-full object-contain rounded-2xl shadow-2xl border border-white/10 transition-all"
        />

        @if (post().photos.length > 1) {
          <button
            type="button"
            (click)="next()"
            class="absolute right-2 sm:right-4 z-20 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-slate-900/80 hover:bg-emerald-500 text-white hover:text-slate-950 flex items-center justify-center text-xl font-black shadow-xl transition-all cursor-pointer"
            title="Siguiente foto"
          >
            ›
          </button>
        }
      </div>

      @if (post().photos.length > 1) {
        <div class="flex items-center justify-center gap-2 overflow-x-auto max-w-full py-1 z-10" (click)="$event.stopPropagation()">
          @for (img of post().photos; track $index) {
            <button
              type="button"
              (click)="indexChange.emit($index)"
              class="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden border-2 transition-all cursor-pointer flex-shrink-0"
              [ngClass]="index() === $index ? 'border-emerald-400 scale-105 shadow-lg' : 'border-transparent opacity-50 hover:opacity-90'"
            >
              <img [src]="img" alt="Miniatura galería" class="w-full h-full object-cover" />
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class FeedLightboxModalComponent {
  post = input.required<FeedPost>();
  index = input<number>(0);
  closed = output<void>();
  indexChange = output<number>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.arrowleft')
  onArrowLeft(): void {
    this.prev();
  }

  @HostListener('document:keydown.arrowright')
  onArrowRight(): void {
    this.next();
  }

  prev(): void {
    const len = this.post().photos.length;
    if (len <= 1) return;
    this.indexChange.emit((this.index() - 1 + len) % len);
  }

  next(): void {
    const len = this.post().photos.length;
    if (len <= 1) return;
    this.indexChange.emit((this.index() + 1) % len);
  }
}
