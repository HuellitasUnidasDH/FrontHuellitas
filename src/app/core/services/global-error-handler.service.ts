import { ErrorHandler, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

declare global {
  interface Window {
    __HUELLITAS_ERROR_REPORTER__?: (payload: {
      message: string;
      stack?: string;
      url?: string;
      timestamp: string;
      production: boolean;
    }) => void;
  }
}

function redactSecrets(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
      '[JWT_REDACTED]',
    )
    .slice(0, 1000);
}

/**
 * Centralized error handler ready for external telemetry (e.g. Sentry) without
 * bundling a heavy SDK upfront. Strips JWTs/Bearer tokens before reporting.
 */
@Injectable({ providedIn: 'root' })
export class GlobalErrorHandlerService implements ErrorHandler {
  handleError(error: unknown): void {
    const rawMessage =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Unhandled client error';
    const rawStack = error instanceof Error ? error.stack : undefined;

    const payload = {
      message: redactSecrets(rawMessage),
      stack: rawStack ? redactSecrets(rawStack) : undefined,
      url: typeof window !== 'undefined' ? window.location.pathname : undefined,
      timestamp: new Date().toISOString(),
      production: environment.production,
    };

    if (typeof window !== 'undefined' && typeof window.__HUELLITAS_ERROR_REPORTER__ === 'function') {
      try {
        window.__HUELLITAS_ERROR_REPORTER__(payload);
      } catch {
        // Never allow telemetry failure to crash the app
      }
    }

    if (!environment.production) {
      console.error('[GlobalErrorHandler]', payload.message, error);
    }
  }
}
