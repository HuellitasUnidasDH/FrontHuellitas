import { signal } from '@angular/core';

/**
 * Reusable live camera stream controller shared across feed, pet form, and chat modals.
 * Encapsulates getUserMedia lifecycle, facing mode toggling, canvas capture, and teardown.
 */
export class CameraController {
  readonly isActive = signal<boolean>(false);
  readonly facingMode = signal<'environment' | 'user'>('environment');
  readonly error = signal<string | null>(null);

  private stream: MediaStream | null = null;

  async start(
    videoElementId: string,
    unsupportedMessage = 'Tu navegador no permite vista previa en vivo. Usa la cámara nativa del teléfono.',
    permissionMessage = 'No se pudo acceder a la cámara en vivo. Verifica los permisos o usa "Abrir cámara del teléfono".',
  ): Promise<void> {
    this.stop();
    this.error.set(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      this.error.set(unsupportedMessage);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: this.facingMode() },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      this.stream = stream;
      this.isActive.set(true);

      setTimeout(() => {
        if (typeof document === 'undefined') return;
        const videoEl = document.getElementById(
          videoElementId,
        ) as HTMLVideoElement | null;
        if (videoEl && this.stream) {
          videoEl.srcObject = this.stream;
          videoEl.play().catch(() => {});
        }
      }, 60);
    } catch {
      this.isActive.set(false);
      this.error.set(permissionMessage);
    }
  }

  stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore track teardown errors
        }
      }
      this.stream = null;
    }
    this.isActive.set(false);
  }

  toggleFacingMode(videoElementId: string): void {
    this.facingMode.update((mode) =>
      mode === 'environment' ? 'user' : 'environment',
    );
    void this.start(videoElementId);
  }

  async captureToFile(
    videoElementId: string,
    filenamePrefix = 'camara',
    quality = 0.88,
  ): Promise<File | null> {
    if (typeof document === 'undefined') return null;
    const videoEl = document.getElementById(
      videoElementId,
    ) as HTMLVideoElement | null;
    if (!videoEl || !videoEl.videoWidth) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    return new Promise<File | null>((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          resolve(
            new File([blob], `${filenamePrefix}-${Date.now()}.jpg`, {
              type: 'image/jpeg',
            }),
          );
        },
        'image/jpeg',
        quality,
      );
    });
  }
}
