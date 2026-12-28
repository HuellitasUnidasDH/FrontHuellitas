import { Injectable, signal } from '@angular/core';

/**
 * Tracks slow API requests so the UI can show a subtle "waking server" indicator
 * during Render free-tier cold starts without disturbing fast interactions.
 */
@Injectable({
  providedIn: 'root',
})
export class ServerWakeupService {
  private static readonly WAKE_THRESHOLD_MS = 3500;
  private pendingCount = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly wakingSignal = signal<boolean>(false);

  public readonly isWakingServer = this.wakingSignal.asReadonly();

  trackRequestStart(): void {
    this.pendingCount += 1;
    if (this.pendingCount === 1 && !this.timer && !this.wakingSignal()) {
      this.timer = setTimeout(() => {
        this.timer = null;
        if (this.pendingCount > 0) {
          this.wakingSignal.set(true);
        }
      }, ServerWakeupService.WAKE_THRESHOLD_MS);
    }
  }

  trackRequestEnd(): void {
    this.pendingCount = Math.max(0, this.pendingCount - 1);
    if (this.pendingCount === 0) {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      if (this.wakingSignal()) {
        this.wakingSignal.set(false);
      }
    }
  }
}
