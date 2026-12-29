import {
  Component,
  DestroyRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { PwaService } from '../../../core/services/pwa.service';
import { SocialNotificationService } from '../../../core/services/social-notification.service';
import { DirectMessageService } from '../../../core/services/direct-message.service';
import { ScrollLockService } from '../../../core/services/scroll-lock.service';
import { DirectConversation } from '../../../core/models/direct-message.model';
import {
  SocialNotification,
  SocialNotificationType,
} from '../../../core/models/social-notification.model';
import { UserRole } from '../../../core/models/user.model';
import { BRAND_CONFIG } from '../../../core/constants/brand.constants';
import {
  formatActorRoleLabel,
  isPrivilegedRescuerRole,
  sanitizeInternalPath,
} from '../../../core/utils/app-helpers.util';
import {
  NotificationPresentation,
  getNotificationPresentation,
} from '../../../core/utils/notification-presentation.util';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './navbar.component.html',
  styleUrl: './navbar.component.css'
})
export class NavbarComponent implements OnInit, OnDestroy {
  authService = inject(AuthService);
  themeService = inject(ThemeService);
  pwaService = inject(PwaService);
  socialNotifications = inject(SocialNotificationService);
  dmService = inject(DirectMessageService);
  private scrollLock = inject(ScrollLockService);
  private destroyRef = inject(DestroyRef);
  private router = inject(Router);
  brand = BRAND_CONFIG;

  constructor() {
    effect(() => {
      this.scrollLock.setLocked('navbar-drawer', this.isMobileMenuOpen(), 'drawer');
    });

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.closeAllDropdowns();
      });
  }

  isScrolled = signal(false);
  isMobileMenuOpen = signal(false);
  isMoreMenuOpen = signal(false);
  isUserMenuOpen = signal(false);
  isNotifMenuOpen = signal(false);
  isMessagesMenuOpen = signal(false);

  isRescuerOrAdmin = computed(() =>
    isPrivilegedRescuerRole(this.authService.currentUser()?.role),
  );

  toggleMoreMenu(event: Event): void {
    event.stopPropagation();
    this.isUserMenuOpen.set(false);
    this.isNotifMenuOpen.set(false);
    this.isMessagesMenuOpen.set(false);
    this.isMobileMenuOpen.set(false);
    this.isMoreMenuOpen.update((v) => !v);
  }

  toggleUserMenu(event: Event): void {
    event.stopPropagation();
    this.isMoreMenuOpen.set(false);
    this.isNotifMenuOpen.set(false);
    this.isMessagesMenuOpen.set(false);
    this.isMobileMenuOpen.set(false);
    this.isUserMenuOpen.update((v) => !v);
  }

  toggleMessagesMenu(event: Event): void {
    event.stopPropagation();
    this.isMoreMenuOpen.set(false);
    this.isUserMenuOpen.set(false);
    this.isNotifMenuOpen.set(false);
    this.isMobileMenuOpen.set(false);
    const nextState = !this.isMessagesMenuOpen();
    this.isMessagesMenuOpen.set(nextState);
    if (nextState) {
      this.dmService.loadConversations().subscribe();
    }
  }

  toggleNotifMenu(event: Event): void {
    event.stopPropagation();
    this.isMoreMenuOpen.set(false);
    this.isUserMenuOpen.set(false);
    this.isMessagesMenuOpen.set(false);
    this.isMobileMenuOpen.set(false);
    const nextState = !this.isNotifMenuOpen();
    this.isNotifMenuOpen.set(nextState);
    if (nextState) {
      this.socialNotifications.loadNotifications().subscribe();
    }
  }

  openConversationFromPopover(conv: DirectConversation): void {
    this.dmService.activeConversation.set(conv);
    this.closeAllDropdowns();
    this.router.navigate(['/mensajes'], { queryParams: { convId: conv.id } });
  }

  openNotificationFromPopover(notif: SocialNotification): void {
    if (!notif.isRead) {
      this.socialNotifications.markAsRead(notif.id).subscribe();
    }
    this.closeAllDropdowns();
    const pres = getNotificationPresentation(notif);
    const targetUrl = pres.resolvedTargetUrl || '/notificaciones';
    this.router.navigateByUrl(sanitizeInternalPath(targetUrl, '/notificaciones'));
  }

  getNotifPresentation(notif: SocialNotification): NotificationPresentation {
    return getNotificationPresentation(notif);
  }

  getNotifIcon(type: SocialNotificationType): string {
    switch (type) {
      case SocialNotificationType.MODERATION_ALERT:
        return 'Aviso de Moderación';
      case SocialNotificationType.MODERATION_UPDATE:
        return 'Resolución de Reporte';
      case SocialNotificationType.COMMENT_ON_POST:
      case SocialNotificationType.COMMENT_ON_PET:
        return 'Comentario';
      case SocialNotificationType.SIGHTING_REPORTED:
        return 'Alerta';
      case SocialNotificationType.ADOPTION_REQUEST_RECEIVED:
        return 'Adopción';
      case SocialNotificationType.ADOPTION_REQUEST_STATUS:
        return 'Actualización';
      case SocialNotificationType.FOLLOWUP_PROOF_SUBMITTED:
        return 'Seguimiento';
      case SocialNotificationType.GROUP_ACTIVITY:
        return 'Familia y Álbum';
      default:
        return 'Aviso';
    }
  }

  closeAllDropdowns(): void {
    this.isMoreMenuOpen.set(false);
    this.isUserMenuOpen.set(false);
    this.isNotifMenuOpen.set(false);
    this.isMessagesMenuOpen.set(false);
    this.isMobileMenuOpen.set(false);
  }

  logoutAndClose(): void {
    this.closeAllDropdowns();
    this.authService.logout();
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    this.closeAllDropdowns();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeAllDropdowns();
  }

  toggleMobileMenu(event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.isMoreMenuOpen.set(false);
    this.isUserMenuOpen.set(false);
    this.isNotifMenuOpen.set(false);
    this.isMessagesMenuOpen.set(false);
    this.isMobileMenuOpen.update((v) => !v);
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    if (typeof window !== 'undefined') {
      this.isScrolled.set(window.scrollY > 20);
    }
  }

  ngOnInit(): void {
    if (typeof window !== 'undefined') {
      this.isScrolled.set(window.scrollY > 20);
    }
    this.dmService.startPolling(15000);
  }

  ngOnDestroy(): void {
    this.dmService.stopPolling();
    this.scrollLock.unlock('navbar-drawer', 'drawer');
  }

  getFirstName(fullName?: string): string {
    if (!fullName) return 'Usuario';
    return fullName.trim().split(' ')[0];
  }

  getRoleBadge(role?: UserRole): string {
    if (role === UserRole.RESCATISTA_VERIFICADO) return 'Rescatista';
    return formatActorRoleLabel(role, 'Ciudadano');
  }
}
