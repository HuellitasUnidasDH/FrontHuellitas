import { Injectable, inject, signal, computed, effect, untracked } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, tap, catchError, finalize, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import {
  SocialNotification,
  SocialNotificationsResponse,
  SocialNotificationType,
} from '../models/social-notification.model';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { getNotificationPresentation } from '../utils/notification-presentation.util';

@Injectable({
  providedIn: 'root',
})
export class SocialNotificationService {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private toast = inject(NotificationService);
  private readonly URL = `${environment.apiUrl}/notifications`;

  private notificationsSignal = signal<SocialNotification[]>([]);
  private unreadCountSignal = signal<number>(0);
  private isLoadingSignal = signal<boolean>(false);
  private knownNotificationIds = new Set<string>();
  private initialLoadCompleted = false;

  public readonly notifications = this.notificationsSignal.asReadonly();
  public readonly unreadCount = this.unreadCountSignal.asReadonly();
  public readonly isLoading = this.isLoadingSignal.asReadonly();

  public readonly recentNotifications = computed(() =>
    this.notificationsSignal().slice(0, 6),
  );

  private pollingInterval: ReturnType<typeof setInterval> | null = null;
  private isRefreshingUnread = false;

  constructor() {
    effect(() => {
      const isAuth = this.authService.isAuthenticated();
      untracked(() => {
        if (isAuth) {
          this.loadNotifications().subscribe();
          this.startPolling();
        } else {
          this.stopPolling();
          this.knownNotificationIds.clear();
          this.initialLoadCompleted = false;
          this.notificationsSignal.set([]);
          this.unreadCountSignal.set(0);
        }
      });
    });
  }

  loadNotifications(filters?: {
    unreadOnly?: boolean;
    type?: SocialNotificationType;
  }): Observable<SocialNotificationsResponse> {
    if (!this.authService.isAuthenticated()) {
      return of({ items: [], unreadCount: 0, totalCount: 0 });
    }

    this.isLoadingSignal.set(true);
    let params = new HttpParams();
    if (filters?.unreadOnly) {
      params = params.set('unreadOnly', 'true');
    }
    if (filters?.type) {
      params = params.set('type', filters.type);
    }

    return this.http
      .get<ApiResponse<SocialNotificationsResponse>>(this.URL, { params })
      .pipe(
        map((res) => res.data),
        tap((data) => {
          const items = data.items || [];
          if (!filters?.unreadOnly && !filters?.type) {
            if (this.initialLoadCompleted) {
              const newlyArrived = items.filter(
                (n) => !n.isRead && !this.knownNotificationIds.has(n.id),
              );
              if (
                newlyArrived.length > 0 &&
                typeof document !== 'undefined' &&
                document.visibilityState === 'visible'
              ) {
                const latest = newlyArrived[0];
                const lastSwPushTs = Number((window as any).__lastHuellitasSwPushTs || 0);
                // Si el Service Worker no acaba de mostrar el toast hace menos de 4s, mostrar alerta en pantalla
                if (Date.now() - lastSwPushTs > 4000) {
                  const pres = getNotificationPresentation(latest);
                  if (pres.isSevereAlert) {
                    this.toast.warning(
                      pres.displayTitle,
                      latest.message || 'Revisa tu bandeja de notificaciones.',
                    );
                  } else if (pres.isModeration) {
                    this.toast.info(pres.displayTitle, latest.message || '');
                  } else {
                    const actor = latest.actor?.fullName || latest.actorNameFallback || 'Huellitas';
                    this.toast.info(`🔔 ${actor}`, `${latest.title}${latest.message ? ': ' + latest.message : ''}`);
                  }
                }
              }
            }
            for (const item of items) {
              this.knownNotificationIds.add(item.id);
            }
            this.initialLoadCompleted = true;
            this.notificationsSignal.set(items);
          }
          this.unreadCountSignal.set(data.unreadCount ?? 0);
          this.isLoadingSignal.set(false);
        }),
        catchError(() => {
          this.isLoadingSignal.set(false);
          return of({
            items: this.notificationsSignal(),
            unreadCount: this.unreadCountSignal(),
            totalCount: this.notificationsSignal().length,
          });
        }),
      );
  }

  refreshUnreadCount(): void {
    if (!this.authService.isAuthenticated() || this.isRefreshingUnread) return;
    this.isRefreshingUnread = true;
    this.http
      .get<ApiResponse<{ unreadCount: number }>>(`${this.URL}/unread-count`)
      .pipe(
        map((res) => res.data.unreadCount),
        catchError(() => of(this.unreadCountSignal())),
        finalize(() => {
          this.isRefreshingUnread = false;
        }),
      )
      .subscribe((count) => {
        const previous = this.unreadCountSignal();
        this.unreadCountSignal.set(count);
        if (count !== previous) {
          this.loadNotifications().subscribe();
        }
      });
  }

  markAsRead(id: string): Observable<SocialNotification | null> {
    // Actualización optimista inmediata en UI
    this.notificationsSignal.update((list) =>
      list.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    );
    this.recalculateLocalUnread();

    return this.http
      .patch<ApiResponse<SocialNotification>>(`${this.URL}/${id}/read`, {})
      .pipe(
        map((res) => res.data),
        catchError(() => of(null)),
      );
  }

  markAllAsRead(): Observable<{ message: string; updatedCount: number }> {
    this.notificationsSignal.update((list) =>
      list.map((n) => ({ ...n, isRead: true })),
    );
    this.unreadCountSignal.set(0);

    return this.http
      .patch<ApiResponse<{ message: string; updatedCount: number }>>(
        `${this.URL}/read-all`,
        {},
      )
      .pipe(
        map((res) => res.data),
        catchError(() => of({ message: 'Actualizado', updatedCount: 0 })),
      );
  }

  deleteNotification(id: string): Observable<{ message: string }> {
    this.notificationsSignal.update((list) => list.filter((n) => n.id !== id));
    this.recalculateLocalUnread();

    return this.http
      .delete<ApiResponse<{ message: string }>>(`${this.URL}/${id}`)
      .pipe(
        map((res) => res.data),
        catchError(() => of({ message: 'Eliminada' })),
      );
  }

  private recalculateLocalUnread(): void {
    const unread = this.notificationsSignal().filter((n) => !n.isRead).length;
    this.unreadCountSignal.set(unread);
  }

  private startPolling(): void {
    this.stopPolling();
    this.pollingInterval = setInterval(() => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState !== 'visible'
      ) {
        return;
      }
      this.refreshUnreadCount();
    }, 10000);

    if (typeof document !== 'undefined' && !(window as any).__huellitasNotifVisAttached) {
      (window as any).__huellitasNotifVisAttached = true;
      let resumeTimeout: any = null;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.authService.isAuthenticated()) {
          // Esperar 1.2 segundos al volver a la app para permitir que la red móvil/Wi-Fi del celular se reconecte
          clearTimeout(resumeTimeout);
          resumeTimeout = setTimeout(() => {
            if (
              typeof document !== 'undefined' &&
              document.visibilityState === 'visible' &&
              (typeof navigator === 'undefined' || navigator.onLine)
            ) {
              this.refreshUnreadCount();
            }
          }, 1200);
        }
      });
    }
  }

  private stopPolling(): void {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  }
}

