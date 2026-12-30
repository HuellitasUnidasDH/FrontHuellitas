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
  untracked,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, catchError, finalize, forkJoin, of } from 'rxjs';
import { PetService } from '../../core/services/pet.service';
import { LostPetService } from '../../core/services/lost-pet.service';
import { ColoniaService } from '../../core/services/colonia.service';
import { AdoptionService } from '../../core/services/adoption.service';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { DirectMessageService } from '../../core/services/direct-message.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { PushNotificationService } from '../../core/services/push-notification.service';
import { ScrollLockService } from '../../core/services/scroll-lock.service';
import { SeoService } from '../../core/services/seo.service';
import { Pet } from '../../core/models/pet.model';
import {
  AdoptionRequest,
  CreateAdoptionRequestPayload,
} from '../../core/models/adoption.model';
import {
  LostPetReport,
  LostPetType,
  PetSighting,
  PublicationComment,
} from '../../core/models/lost-pet.model';
import { Colonia } from '../../core/models/colonia.model';
import { BRAND_CONFIG } from '../../core/constants/brand.constants';
import {
  buildFacebookShareUrl,
  buildWhatsAppUrl,
  formatExactDateTime as formatSharedExactDateTime,
  isPrivilegedRescuerRole,
  openExternalSafe,
} from '../../core/utils/app-helpers.util';
import { findProfanityMatch } from '../../core/utils/content-moderation.util';
import { AdoptionRequestFormComponent } from '../adoptions/shared/adoption-request-form.component';
import { getStageMeta } from '../adoptions/shared/adoption-helpers.util';
import { ReportContentModalComponent } from '../../shared/components/report-content-modal/report-content-modal.component';
import {
  QuickSanctionEvent,
  QuickSanctionModalComponent,
} from '../../shared/components/quick-sanction-modal/quick-sanction-modal.component';
import { ContentReportReason, ReportTargetType } from '../../core/services/moderation.service';
import {
  PosterQrCategory,
  PosterQrModalComponent,
  PosterQrPayload,
} from '../../shared/components/poster-qr-modal/poster-qr-modal.component';
import { FeedFilterType, FeedPost } from './feed.models';
import {
  buildFeedPosts,
  filterFeedPosts,
  isFeedPostResolved,
} from './feed-mapper.util';
import { FeedCacheService } from './feed-cache.service';
import { FeedLightboxModalComponent } from './components/feed-lightbox-modal/feed-lightbox-modal.component';
import { FeedSightingModalComponent } from './components/feed-sighting-modal/feed-sighting-modal.component';
import { FeedPublicationModalComponent } from './components/feed-publication-modal/feed-publication-modal.component';
import { ReportDetailMapComponent } from '../../shared/components/report-detail-map/report-detail-map.component';

@Component({
  selector: 'app-community-feed',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    RouterModule,
    FormsModule,
    AdoptionRequestFormComponent,
    ReportContentModalComponent,
    QuickSanctionModalComponent,
    PosterQrModalComponent,
    FeedLightboxModalComponent,
    FeedSightingModalComponent,
    FeedPublicationModalComponent,
    ReportDetailMapComponent,
  ],
  templateUrl: './community-feed.component.html',
})
export class CommunityFeedComponent implements OnInit, OnDestroy {
  brand = BRAND_CONFIG;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly petService = inject(PetService);
  private readonly lostPetService = inject(LostPetService);
  private readonly coloniaService = inject(ColoniaService);
  private readonly adoptionService = inject(AdoptionService);
  public readonly authService = inject(AuthService);
  private readonly notify = inject(NotificationService);
  private readonly dmService = inject(DirectMessageService);
  private readonly confirmService = inject(ConfirmService);
  public readonly pushService = inject(PushNotificationService);
  private readonly scrollLock = inject(ScrollLockService);
  private readonly seo = inject(SeoService);
  private readonly feedCache = inject(FeedCacheService);

  // Push prompt wall modal state
  pushDeclineConfirmStep = signal<boolean>(false);

  // Data signals
  allPosts = signal<FeedPost[]>(this.feedCache.cachedPosts);
  colonias = signal<Colonia[]>(this.feedCache.cachedColonias);
  myAdoptionApps = signal<Map<string, AdoptionRequest>>(new Map());
  isLoading = signal<boolean>(this.feedCache.cachedPosts.length === 0);
  isRefreshingFeed = signal<boolean>(false);
  pendingNewPostsCount = signal<number>(0);
  isScrolledDown = signal<boolean>(false);
  private bufferedFreshPosts: FeedPost[] | null = null;
  private commentsPollingTimer: ReturnType<typeof setInterval> | null = null;
  private feedPollingTimer: ReturnType<typeof setInterval> | null = null;
  private isSilentFeedPolling = false;
  private lastFetchedTargetPostId: string | null = null;

  // Modals & UI controls
  lightboxPost = signal<FeedPost | null>(null);
  lightboxIndex = signal<number>(0);
  openCardMenuPostId = signal<string | null>(null);
  openCommentMenuId = signal<string | null>(null);
  private commentLongPressTimer: ReturnType<typeof setTimeout> | null = null;
  private commentPointerStart: { x: number; y: number } | null = null;
  reportModalTarget = signal<{
    targetType: ReportTargetType;
    targetId: string;
    title: string;
    subtitle: string;
    defaultReason?: ContentReportReason | null;
  } | null>(null);
  quickSanctionTarget = signal<{
    post: FeedPost;
    targetType: ReportTargetType;
    targetId: string;
    authorId?: string;
    authorName: string;
    contentPreview: string;
  } | null>(null);
  posterModalTarget = signal<PosterQrPayload | null>(null);
  expandedSightingsPostIds = signal<string[]>([]);
  selectedPetForAdoption = signal<Pet | null>(null);
  adoptionSubmittedSuccess = signal<boolean>(false);
  isSubmittingAdoption = signal<boolean>(false);
  selectedLostPetForSighting = signal<LostPetReport | null>(null);

  // Publication composer modal control (implementation lives in FeedPublicationModalComponent)
  isReportLostModalOpen = signal<boolean>(false);
  composerInitialType = signal<LostPetType>('ANIMAL_HERIDO');
  editingReportTarget = signal<LostPetReport | null>(null);

  // Filters
  activeFilter = signal<FeedFilterType>('ALL');
  searchQuery = signal<string>('');
  selectedColoniaId = signal<string>('');
  selectedSpecies = signal<string>('');
  highlightedPostId = signal<string | null>(null);
  singlePostModeId = signal<string | null>(null);
  filterGoodWithKids = signal<boolean>(false);
  filterGoodWithPets = signal<boolean>(false);
  showFiltersPanel = signal<boolean>(false);

  // Progressive pagination for large community feeds
  readonly visiblePageSize = signal<number>(20);

  isRescuerOrAdmin = computed(() =>
    isPrivilegedRescuerRole(this.authService.currentUser()?.role),
  );

  filteredPosts = computed(() =>
    filterFeedPosts(this.allPosts(), {
      singlePostModeId: this.singlePostModeId(),
      filter: this.activeFilter(),
      searchQuery: this.searchQuery(),
      coloniaId: this.selectedColoniaId(),
      species: this.selectedSpecies(),
      goodWithKids: this.filterGoodWithKids(),
      goodWithPets: this.filterGoodWithPets(),
    }),
  );

  visiblePosts = computed(() => {
    const list = this.filteredPosts();
    return this.singlePostModeId() ? list : list.slice(0, this.visiblePageSize());
  });

  remainingPostsCount = computed(() =>
    Math.max(0, this.filteredPosts().length - this.visiblePosts().length),
  );

  resolvedPostsCount = computed(
    () => this.allPosts().filter((p) => isFeedPostResolved(p)).length,
  );

  isPostResolved(post: FeedPost): boolean {
    return isFeedPostResolved(post);
  }

  loadMorePosts(): void {
    this.visiblePageSize.update((n) => n + 20);
  }

  constructor() {
    const hydrated = this.feedCache.hydrateFromSessionStorage();
    if (hydrated) {
      this.allPosts.set(hydrated.posts);
      this.isLoading.set(false);
      if (hydrated.colonias.length > 0) this.colonias.set(hydrated.colonias);
    }

    effect(() => {
      const currentPosts = this.allPosts();
      const currentColonias = this.colonias();
      untracked(() => {
        if (currentPosts.length > 0) {
          this.feedCache.cachedPosts = currentPosts;
          this.feedCache.saveLightweightSnapshot(currentPosts, currentColonias);
        }
        if (currentColonias.length > 0) this.feedCache.cachedColonias = currentColonias;
      });
    });

    effect(() => {
      const adoptionOpen = Boolean(this.selectedPetForAdoption());
      const sightingOpen = Boolean(this.selectedLostPetForSighting());
      const reportLostOpen = Boolean(this.isReportLostModalOpen());
      const lightboxOpen = Boolean(this.lightboxPost());
      const moderationOpen = Boolean(this.reportModalTarget());
      const quickSanctionOpen = Boolean(this.quickSanctionTarget());
      const pushWallOpen = Boolean(
        this.pushService.shouldShowWallModal() &&
          !reportLostOpen &&
          !adoptionOpen &&
          !sightingOpen &&
          !lightboxOpen &&
          !quickSanctionOpen,
      );
      untracked(() => {
        this.scrollLock.setLocked('feed-adoption', adoptionOpen);
        this.scrollLock.setLocked('feed-sighting', sightingOpen);
        this.scrollLock.setLocked('feed-report', reportLostOpen);
        this.scrollLock.setLocked('feed-lightbox', lightboxOpen);
        this.scrollLock.setLocked('feed-moderation', moderationOpen);
        this.scrollLock.setLocked('feed-quick-sanction', quickSanctionOpen);
        this.scrollLock.setLocked('feed-push-wall', pushWallOpen);
      });
    });
  }

  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    if (typeof window !== 'undefined') {
      this.isScrolledDown.set(window.scrollY > 280);
      if (!this.singlePostModeId() && window.scrollY > 40) {
        this.feedCache.savedScrollY = window.scrollY;
      }
    }
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openCardMenuPostId()) this.openCardMenuPostId.set(null);
    if (this.openCommentMenuId()) this.openCommentMenuId.set(null);
  }

  scrollToTop(): void {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  ngOnInit(): void {
    this.syncFilterFromRoute();
    this.loadColonias();
    if (this.authService.isAuthenticated()) this.loadMyAdoptionApplications();

    if (this.feedCache.cachedPosts.length > 0) {
      this.allPosts.set(this.feedCache.cachedPosts);
      this.isLoading.set(false);
      this.checkForNewPostsSilently();
    } else {
      this.loadFeed();
    }

    this.startAutoPolling();

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const routeId = params.get('id');
        if (routeId) {
          this.singlePostModeId.set(routeId.trim());
          if (this.allPosts().length > 0) this.focusTargetPost(routeId);
        } else if (!this.route.snapshot.queryParamMap.get('postId')) {
          const wasSingle = Boolean(this.singlePostModeId() || this.feedCache.lastOpenedPostId);
          this.singlePostModeId.set(null);
          if (wasSingle) this.restoreSavedFiltersAndScroll();
        }
      });

    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        if (params.get('compose') === 'EN_ADOPCION') {
          this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { compose: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
          setTimeout(() => this.openPublicationModal('EN_ADOPCION'), 40);
        }
        const postId = params.get('postId');
        if (postId) {
          this.singlePostModeId.set(postId.trim());
          if (this.allPosts().length > 0) this.focusTargetPost(postId);
        } else if (!this.route.snapshot.paramMap.get('id')) {
          const wasSingle = Boolean(this.singlePostModeId());
          this.singlePostModeId.set(null);
          if (wasSingle) this.restoreSavedFiltersAndScroll();
        }
      });
  }

  ngOnDestroy(): void {
    if (this.commentsPollingTimer) {
      clearInterval(this.commentsPollingTimer);
      this.commentsPollingTimer = null;
    }
    if (this.feedPollingTimer) {
      clearInterval(this.feedPollingTimer);
      this.feedPollingTimer = null;
    }
    this.scrollLock.unlock('feed-adoption');
    this.scrollLock.unlock('feed-sighting');
    this.scrollLock.unlock('feed-report');
    this.scrollLock.unlock('feed-lightbox');
    this.scrollLock.unlock('feed-moderation');
    this.scrollLock.unlock('feed-push-wall');
  }

  // ==========================================
  // FEED LOADING, POLLING & CACHE RESTORE
  // ==========================================
  loadColonias(): void {
    this.coloniaService.getAll().subscribe({
      next: (list) => this.colonias.set(list),
      error: () => {},
    });
  }

  private loadMyAdoptionApplications(): void {
    this.adoptionService.getMyApplications().subscribe({
      next: (apps) => {
        const map = new Map<string, AdoptionRequest>();
        for (const app of apps || []) {
          const existing = map.get(app.petId);
          const inactive = existing && (existing.status === 'RECHAZADA' || existing.status === 'CANCELADA');
          if (!existing || inactive) map.set(app.petId, app);
        }
        this.myAdoptionApps.set(map);
      },
      error: () => {},
    });
  }

  getAppliedRequestForPet(petId: string): AdoptionRequest | undefined {
    return this.myAdoptionApps().get(petId);
  }

  getShortStageLabel(status: AdoptionRequest['status']): string {
    return getStageMeta(status).label;
  }

  loadFeed(): void {
    this.isLoading.set(true);
    let petsFailed = false;
    let reportsFailed = false;
    forkJoin({
      pets: this.petService.getAdoptionCatalog().pipe(
        catchError(() => { petsFailed = true; return of([]); }),
      ),
      reports: this.lostPetService.getAll().pipe(
        catchError(() => { reportsFailed = true; return of([]); }),
      ),
    })
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe(({ pets, reports }) => {
        if (petsFailed && reportsFailed) return;
        const combined = buildFeedPosts(pets || [], reports || [], this.allPosts())
          .filter((p) => !this.feedCache.deletedPostIds.has(p.id));
        this.feedCache.registerKnownPosts(combined);
        this.allPosts.set(combined);
        if (!petsFailed && !reportsFailed) {
          this.pendingNewPostsCount.set(0);
          this.bufferedFreshPosts = null;
          const targetPostId =
            this.route.snapshot.paramMap.get('id') ||
            this.route.snapshot.queryParamMap.get('postId') ||
            this.singlePostModeId();
          if (targetPostId) this.focusTargetPost(targetPostId);
        }
      });
  }

  private startAutoPolling(): void {
    if (typeof window === 'undefined') return;
    this.commentsPollingTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      for (const post of this.allPosts().filter((p) => p.showComments && !p.isSubmittingComment)) {
        this.refreshPostComments(post);
      }
    }, 8000);
    this.feedPollingTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      this.checkForNewPostsSilently();
    }, 35000);
  }

  private checkForNewPostsSilently(): void {
    if (this.isLoading() || this.isRefreshingFeed() || this.isSilentFeedPolling) return;
    this.isSilentFeedPolling = true;
    forkJoin({
      pets: this.petService.getAdoptionCatalog().pipe(catchError(() => of(null))),
      reports: this.lostPetService.getAll().pipe(catchError(() => of(null))),
    })
      .pipe(finalize(() => (this.isSilentFeedPolling = false)))
      .subscribe(({ pets, reports }) => {
        if (!pets || !reports) return;
        const fresh = buildFeedPosts(pets, reports, this.allPosts())
          .filter((p) => !this.feedCache.deletedPostIds.has(p.id));
        if (this.allPosts().length === 0 || this.feedCache.knownPostIds.size === 0) {
          this.feedCache.registerKnownPosts(fresh);
          this.allPosts.set(fresh);
          this.bufferedFreshPosts = null;
          this.pendingNewPostsCount.set(0);
          return;
        }
        const unseen = fresh.filter((p) => !this.feedCache.knownPostIds.has(p.id));
        const trulyNew = unseen.filter((p) => {
          const ts = new Date(p.createdAt).getTime();
          return !Number.isNaN(ts) && ts > this.feedCache.latestSeenTimestamp;
        });
        for (const p of unseen) {
          const ts = new Date(p.createdAt).getTime();
          if (Number.isNaN(ts) || ts <= this.feedCache.latestSeenTimestamp) {
            this.feedCache.knownPostIds.add(p.id);
          }
        }
        if (trulyNew.length > 0) {
          this.bufferedFreshPosts = fresh;
          this.pendingNewPostsCount.set(trulyNew.length);
        } else {
          this.bufferedFreshPosts = null;
          this.pendingNewPostsCount.set(0);
          this.feedCache.registerKnownPosts(fresh);
          this.allPosts.set(fresh);
        }
      });
  }

  applyPendingFeedRefresh(): void {
    const scrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    if (!this.bufferedFreshPosts) {
      this.refreshFeedSilently(true);
      return;
    }
    this.feedCache.registerKnownPosts(this.bufferedFreshPosts);
    this.allPosts.set(this.bufferedFreshPosts);
    this.bufferedFreshPosts = null;
    this.pendingNewPostsCount.set(0);
    const singleId = this.singlePostModeId();
    if (singleId) {
      this.focusTargetPost(singleId);
    } else if (typeof window !== 'undefined') {
      requestAnimationFrame(() =>
        window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior }),
      );
    }
    this.notify.info('Muro actualizado con las publicaciones más recientes');
  }

  refreshFeedSilently(showToast = false): void {
    if (this.isRefreshingFeed()) return;
    this.isRefreshingFeed.set(true);
    const scrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    forkJoin({
      pets: this.petService.getAdoptionCatalog(),
      reports: this.lostPetService.getAll(),
    })
      .pipe(finalize(() => this.isRefreshingFeed.set(false)))
      .subscribe({
        next: ({ pets, reports }) => {
          const fresh = buildFeedPosts(pets || [], reports || [], this.allPosts())
            .filter((p) => !this.feedCache.deletedPostIds.has(p.id));
          this.feedCache.registerKnownPosts(fresh);
          this.allPosts.set(fresh);
          this.bufferedFreshPosts = null;
          this.pendingNewPostsCount.set(0);
          if (typeof window !== 'undefined') {
            requestAnimationFrame(() =>
              window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior }),
            );
          }
          if (showToast) this.notify.success('Muro actualizado sin perder tu posición');
        },
        error: () => {},
      });
  }

  // ==========================================
  // NAVIGATION & FILTERS
  // ==========================================
  syncFilterFromRoute(): void {
    const directId =
      this.route.snapshot.paramMap.get('id') ||
      this.route.snapshot.queryParamMap.get('postId');
    if (directId) {
      this.singlePostModeId.set(directId.trim());
      this.activeFilter.set('ALL');
      return;
    }
    this.singlePostModeId.set(null);
    const url = this.router.url;
    this.activeFilter.set(
      url.includes('perdidas') ? 'SE_BUSCA' : url.includes('adopciones') ? 'EN_ADOPCION' : 'ALL',
    );
  }

  exitSinglePostView(): void {
    this.singlePostModeId.set(null);
    this.restoreSavedFiltersAndScroll();
    this.router.navigate(['/']);
  }

  private restoreSavedFiltersAndScroll(): void {
    this.activeFilter.set(this.feedCache.savedFilter || 'ALL');
    this.searchQuery.set(this.feedCache.savedSearchQuery || '');
    this.selectedColoniaId.set(this.feedCache.savedColoniaId || '');
    this.selectedSpecies.set(this.feedCache.savedSpecies || '');
    this.filterGoodWithKids.set(this.feedCache.savedGoodWithKids || false);
    this.filterGoodWithPets.set(this.feedCache.savedGoodWithPets || false);

    const targetPostId = this.feedCache.lastOpenedPostId;
    const targetScrollY = this.feedCache.savedScrollY;
    if (targetPostId) {
      this.highlightedPostId.set(targetPostId);
      setTimeout(() => {
        if (this.highlightedPostId() === targetPostId && !this.singlePostModeId()) {
          this.highlightedPostId.set(null);
        }
      }, 2400);
    }
    if (typeof window === 'undefined') return;
    requestAnimationFrame(() => {
      setTimeout(() => {
        const postEl = targetPostId ? document.getElementById(`post-${targetPostId}`) : null;
        if (postEl) {
          if (targetScrollY > 0) {
            window.scrollTo({ top: targetScrollY, behavior: 'instant' as ScrollBehavior });
            const rect = postEl.getBoundingClientRect();
            if (rect.top < 60 || rect.bottom > window.innerHeight + 120) {
              postEl.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
            }
          } else {
            postEl.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
          }
          return;
        }
        if (targetScrollY > 0) {
          window.scrollTo({ top: targetScrollY, behavior: 'instant' as ScrollBehavior });
        }
      }, 30);
    });
  }

  openSinglePostView(post: FeedPost): void {
    if (typeof window !== 'undefined' && !this.singlePostModeId()) {
      this.feedCache.savedScrollY = window.scrollY;
    }
    this.feedCache.lastOpenedPostId = post.id;
    this.feedCache.savedFilter = this.activeFilter();
    this.feedCache.savedSearchQuery = this.searchQuery();
    this.feedCache.savedColoniaId = this.selectedColoniaId();
    this.feedCache.savedSpecies = this.selectedSpecies();
    this.feedCache.savedGoodWithKids = this.filterGoodWithKids();
    this.feedCache.savedGoodWithPets = this.filterGoodWithPets();
    if (post.kind === 'PET_ADOPTION' && post.petData?.id) {
      this.router.navigate(['/adopciones', post.petData.id]);
      return;
    }
    this.singlePostModeId.set(post.id);
    this.highlightedPostId.set(post.id);
    this.allPosts.update((list) => list.map((p) => (p.id === post.id ? { ...p, showComments: true } : p)));
    this.refreshPostComments(post);
    this.router.navigate(['/publicacion', post.id]);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private focusTargetPost(rawPostId: string): void {
    const cleanId = rawPostId.trim();
    if (!cleanId) return;
    if (cleanId.startsWith('pet-')) {
      this.router.navigate(['/adopciones', cleanId.slice(4)], { replaceUrl: true });
      return;
    }
    this.singlePostModeId.set(cleanId);
    if (this.bufferedFreshPosts?.length) {
      this.allPosts.set(this.bufferedFreshPosts);
      this.bufferedFreshPosts = null;
      this.pendingNewPostsCount.set(0);
    }
    const matched = this.allPosts().find(
      (p) => p.id === cleanId || p.id === `lost-${cleanId}` || p.id === `pet-${cleanId}` || p.lostData?.id === cleanId || p.petData?.id === cleanId,
    );
    if (matched?.kind === 'PET_ADOPTION' && matched.petData?.id) {
      this.router.navigate(['/adopciones', matched.petData.id], { replaceUrl: true });
      return;
    }
    if (!matched) {
      if (!this.isLoading() && this.lastFetchedTargetPostId !== cleanId) {
        this.lastFetchedTargetPostId = cleanId;
        this.loadFeed();
      }
      return;
    }
    this.lastFetchedTargetPostId = null;
    const canonicalId = matched.lostData?.id || matched.id.replace(/^(lost-|pet-)/, '');
    const locationPart = matched.lastSeenLocation || matched.coloniaName || this.brand.city;
    const postDescription = `${locationPart}. ${matched.description || ''}`.trim();
    this.seo.update({
      title: `${matched.title} | Huellitas Unidas DH`,
      description: postDescription,
      canonicalPath: `/publicacion/${canonicalId}`,
      ogType: 'article',
      image: matched.photos?.[0],
    });
    this.clearFilters();
    this.highlightedPostId.set(matched.id);
    this.allPosts.update((list) => list.map((p) => (p.id === matched.id ? { ...p, showComments: true } : p)));
    this.refreshPostComments(matched);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  setFilter(filter: FeedFilterType): void {
    this.activeFilter.set(filter);
    this.visiblePageSize.set(20);
    const tabMap: Partial<Record<FeedFilterType, string>> = {
      SE_BUSCA: 'perdidos',
      LOST: 'perdidos',
      EN_ADOPCION: 'adopciones',
      ADOPTION: 'adopciones',
      ANIMAL_HERIDO: 'heridos',
      EN_RESGUARDO: 'resguardo',
      CAMPANA_COMUNITARIA: 'campanas',
    };
    const tab = tabMap[filter];
    this.router.navigate([], { queryParams: tab ? { tab } : {}, replaceUrl: true });
  }

  toggleFiltersPanel(): void { this.showFiltersPanel.update((v) => !v); }
  toggleGoodWithKids(): void { this.filterGoodWithKids.update((v) => !v); this.visiblePageSize.set(20); }
  toggleGoodWithPets(): void { this.filterGoodWithPets.update((v) => !v); this.visiblePageSize.set(20); }
  onSearchChange(): void { this.visiblePageSize.set(20); }
  onColoniaChange(): void { this.visiblePageSize.set(20); }
  onSpeciesChange(): void { this.visiblePageSize.set(20); }

  hasActiveFilters(): boolean {
    return Boolean(
      this.searchQuery().trim() ||
        this.selectedColoniaId() ||
        this.selectedSpecies() ||
        this.filterGoodWithKids() ||
        this.filterGoodWithPets(),
    );
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.selectedColoniaId.set('');
    this.selectedSpecies.set('');
    this.filterGoodWithKids.set(false);
    this.filterGoodWithPets.set(false);
    this.activeFilter.set('ALL');
    this.visiblePageSize.set(20);
  }

  // ==========================================
  // COMPOSER MODAL DELEGATION
  // ==========================================
  onComposerClick(): void {
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para crear una publicación en el muro');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/' } });
      return;
    }
    this.openPublicationModal();
  }

  openPublicationModal(defaultType?: LostPetType): void {
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para crear una publicación en el muro');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/' } });
      return;
    }
    this.editingReportTarget.set(null);
    this.composerInitialType.set(defaultType || 'ANIMAL_HERIDO');
    this.isReportLostModalOpen.set(true);
  }

  openEditPostModal(post: FeedPost): void {
    if (post.kind === 'PET_ADOPTION' && post.petData) {
      this.router.navigate(['/pets/edit', post.petData.id]);
      return;
    }
    if (post.kind === 'LOST_PET' && post.lostData) {
      this.editingReportTarget.set(post.lostData);
      this.composerInitialType.set(post.lostData.type);
      this.isReportLostModalOpen.set(true);
    }
  }

  openReportLostModal(): void { this.openPublicationModal('SE_BUSCA'); }

  closeReportLostModal(): void {
    this.isReportLostModalOpen.set(false);
    this.editingReportTarget.set(null);
  }

  onPublicationUpserted(event: { mode: 'created' | 'updated'; post: FeedPost; closeModal: boolean }): void {
    const { mode, post, closeModal } = event;
    if (mode === 'updated') {
      this.allPosts.update((posts) => posts.map((p) => (p.id === post.id ? { ...p, ...post } : p)));
    } else {
      this.feedCache.registerKnownPosts([post]);
      const exists = this.allPosts().some((p) => p.id === post.id);
      if (exists) {
        this.allPosts.update((posts) => posts.map((p) => (p.id === post.id ? post : p)));
        this.notify.success('¡Tu reporte de emergencia se sumó en cascada al caso activo para priorizar su rescate!');
      } else {
        this.allPosts.update((posts) => [post, ...posts]);
        if (!closeModal) this.notify.success('¡Publicación realizada exitosamente en el Muro!');
      }
    }
    if (closeModal) this.closeReportLostModal();
  }

  // Push prompt wall modal
  async acceptPushFromWallModal(): Promise<void> {
    const ok = await this.pushService.enable();
    if (!ok && this.pushService.permission() === 'default') {
      this.pushDeclineConfirmStep.set(false);
    }
  }

  confirmDeclinePushModal(savePreference: boolean): void {
    this.pushDeclineConfirmStep.set(false);
    this.pushService.declinePrompt(savePreference);
  }

  // ==========================================
  // CAROUSEL, LIGHTBOX & POST ACTIONS
  // ==========================================
  getPostCurrentPhoto(post: FeedPost): string {
    return post.photos?.length ? post.photos[post.activePhotoIndex || 0] || post.photos[0] || post.photoUrl : post.photoUrl;
  }

  prevPostPhoto(post: FeedPost, event: Event): void {
    event.stopPropagation();
    if (!post.photos || post.photos.length <= 1) return;
    const nextIdx = ((post.activePhotoIndex || 0) - 1 + post.photos.length) % post.photos.length;
    this.allPosts.update((posts) => posts.map((p) => (p.id === post.id ? { ...p, activePhotoIndex: nextIdx } : p)));
  }

  nextPostPhoto(post: FeedPost, event: Event): void {
    event.stopPropagation();
    if (!post.photos || post.photos.length <= 1) return;
    const nextIdx = ((post.activePhotoIndex || 0) + 1) % post.photos.length;
    this.allPosts.update((posts) => posts.map((p) => (p.id === post.id ? { ...p, activePhotoIndex: nextIdx } : p)));
  }

  selectPostPhoto(post: FeedPost, index: number, event: Event): void {
    event.stopPropagation();
    this.allPosts.update((posts) => posts.map((p) => (p.id === post.id ? { ...p, activePhotoIndex: index } : p)));
  }

  openLightbox(post: FeedPost, index = 0): void {
    const photos = post.photos?.length ? post.photos : post.photoUrl ? [post.photoUrl] : [];
    if (!photos.length) return;
    this.lightboxPost.set({ ...post, photos });
    this.lightboxIndex.set(Math.max(0, Math.min(index, photos.length - 1)));
  }

  closeLightbox(): void { this.lightboxPost.set(null); this.lightboxIndex.set(0); }

  openSightingPhotoInLightbox(post: FeedPost, photoUrl: string): void {
    if (!photoUrl) return;
    this.lightboxPost.set({ ...post, photos: [photoUrl] });
    this.lightboxIndex.set(0);
  }

  isOwnPost(post: FeedPost): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;
    return post.kind === 'PET_ADOPTION' && post.petData
      ? (post.petData.ownerId || post.petData.owner?.id) === user.id
      : post.kind === 'LOST_PET' && post.lostData
        ? (post.lostData.reporterId || post.lostData.reporter?.id) === user.id
        : false;
  }

  canDeletePost(post: FeedPost): boolean {
    const user = this.authService.currentUser();
    return Boolean(user && (user.role === 'ADMIN' || this.isOwnPost(post)));
  }

  toggleCardMenu(postId: string, event: Event): void {
    event.stopPropagation();
    this.openCardMenuPostId.update((curr) => (curr === postId ? null : postId));
  }

  isSightingsExpanded(postId: string): boolean { return this.expandedSightingsPostIds().includes(postId); }

  toggleSightingsExpand(postId: string): void {
    this.expandedSightingsPostIds.update((list) =>
      list.includes(postId) ? list.filter((id) => id !== postId) : [...list, postId],
    );
  }

  openReportModal(post: FeedPost): void {
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para poder enviar un reporte a moderación.');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/' } });
      return;
    }
    const isPetPost = post.kind === 'PET_ADOPTION' && !!post.petData?.id;
    const targetId = isPetPost ? post.petData!.id : post.lostData?.id;
    if (!targetId) return;
    this.reportModalTarget.set({
      targetType: isPetPost ? 'PET_POST' : 'LOST_REPORT',
      targetId,
      title: post.title,
      subtitle: `${post.typeBadge} • ${post.coloniaName || this.brand.city}`,
    });
  }

  closeReportModal(): void { this.reportModalTarget.set(null); }

  openPosterModal(post: FeedPost): void {
    const category: PosterQrCategory =
      post.kind === 'PET_ADOPTION' ? 'EN_ADOPCION' : post.postType || post.lostData?.type || 'SE_BUSCA';
    const coloniaName =
      post.coloniaName || post.authorColonia || post.petData?.colonia?.name || post.lostData?.colonia?.name || this.brand.city;
    const activeIdx = post.activePhotoIndex || 0;
    this.posterModalTarget.set({
      id: post.id,
      category,
      petName: post.lostData?.petName || post.petData?.name || post.title,
      species: post.species,
      gender: post.gender,
      approxAge: post.approxAge || post.petData?.approximateAge || undefined,
      coloniaName,
      locationDetail: post.lastSeenLocation || post.lostData?.lastSeenLocation || post.petData?.colonia?.name || coloniaName,
      description: post.description || '',
      photoUrl: post.photos?.[activeIdx] || post.photoUrl || post.petData?.photoUrl || post.lostData?.photos?.[0] || '',
      photos: post.photos?.length ? post.photos : undefined,
      incidentDate: post.lostData?.incidentDate || post.createdAt,
      hasMapPin: this.hasMapLocation(post),
      contactPhone: post.kind === 'PET_ADOPTION' ? post.petData?.owner?.phone : post.contactPhone || post.lostData?.contactPhone,
      rewardOffered: post.rewardOffered,
      rewardDetails: post.rewardDetails,
      directUrl: this.getPostDirectUrl(post),
      city: this.brand.city,
      brandName: this.brand.name,
    });
  }

  openPosterModalForReport(report: LostPetReport): void {
    if (!report) return;
    const coloniaName = report.colonia?.name || this.colonias().find((c) => c.id === report.coloniaId)?.name || this.brand.city;
    this.posterModalTarget.set({
      id: report.id,
      category: report.type || 'SE_BUSCA',
      petName: report.petName || 'Mascota comunitaria',
      species: report.species,
      gender: report.gender,
      coloniaName,
      locationDetail: report.lastSeenLocation || coloniaName,
      description: report.distinctiveFeatures || '',
      photoUrl: report.photos?.[0] || '',
      photos: report.photos?.length ? report.photos : undefined,
      incidentDate: report.incidentDate || report.createdAt,
      hasMapPin: Boolean(
        (report.latitude != null && report.longitude != null) ||
          report.sightings?.some((s) => s.latitude != null && s.longitude != null),
      ),
      contactPhone: report.contactPhone,
      rewardOffered: report.rewardOffered,
      rewardDetails: report.rewardDetails,
      directUrl: `${typeof window !== 'undefined' ? window.location.origin : ''}/publicacion/${report.id}`,
      city: this.brand.city,
      brandName: this.brand.name,
    });
  }

  closePosterModal(): void { this.posterModalTarget.set(null); }

  async markPostResolved(post: FeedPost): Promise<void> {
    if (!post.lostData) return;
    const confirmed = await this.confirmService.confirm({
      title: '¿Marcar caso como Resuelto?',
      message: `¿Confirmas que el caso de "${post.lostData.petName || post.title}" ya fue resuelto o reencontrado?`,
      submessage: 'Se mostrará una insignia de Caso Resuelto en el muro para compartir la buena noticia con la comunidad.',
      confirmText: 'Sí, marcar resuelto',
      cancelText: 'Cancelar',
      type: 'success',
      icon: 'check',
    });
    if (!confirmed) return;
    this.lostPetService.updateStatus(post.lostData.id, 'REENCONTRADA').subscribe({
      next: (updated) => {
        this.allPosts.update((posts) =>
          posts.map((p) => (p.id === post.id ? { ...p, lostData: { ...p.lostData!, status: updated.status } } : p)),
        );
        this.notify.success('¡Excelente noticia! Caso marcado como resuelto');
      },
      error: (err) => this.notify.error(err.error?.message || 'No se pudo actualizar el estado'),
    });
  }

  async confirmDeactivatePost(post: FeedPost): Promise<void> {
    const petName = post.title || (post.kind === 'PET_ADOPTION' ? 'esta mascota' : 'este reporte');
    const confirmed = await this.confirmService.confirm({
      title: 'Dar de baja publicación',
      message: `¿Deseas dar de baja y desactivar la publicación "${petName}"?`,
      submessage: 'Dejará de mostrarse en el muro comunitario y búsquedas activas. El registro permanecerá resguardado de forma segura en la base de datos como evidencia y respaldo administrativo.',
      confirmText: 'Sí, dar de baja',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;
    const obs: Observable<unknown> | null =
      post.kind === 'PET_ADOPTION' && post.petData
        ? this.petService.delete(post.petData.id)
        : post.kind === 'LOST_PET' && post.lostData
          ? this.lostPetService.delete(post.lostData.id)
          : null;
    if (!obs) return;
    obs.subscribe({
      next: () => {
        this.feedCache.deletedPostIds.add(post.id);
        this.feedCache.knownPostIds.add(post.id);
        if (this.bufferedFreshPosts) {
          this.bufferedFreshPosts = this.bufferedFreshPosts.filter((p) => p.id !== post.id);
        }
        this.allPosts.update((posts) => posts.filter((p) => p.id !== post.id));
        this.notify.success('Publicación desactivada y archivada correctamente');
      },
      error: (err: { error?: { message?: string } }) =>
        this.notify.error(err?.error?.message || 'Error al desactivar la publicación'),
    });
  }

  // ==========================================
  // COMMENTS
  // ==========================================
  refreshPostComments(post: FeedPost): void {
    const obs =
      post.kind === 'LOST_PET' && post.lostData
        ? this.lostPetService.getComments(post.lostData.id)
        : post.kind === 'PET_ADOPTION' && post.petData
          ? this.petService.getComments(post.petData.id)
          : null;
    if (!obs) return;
    obs.subscribe({
      next: (fresh) => {
        if (!Array.isArray(fresh)) return;
        this.allPosts.update((posts) =>
          posts.map((p) => {
            if (p.id !== post.id) return p;
            const currIds = (p.comments || []).map((c) => c.id).join(',');
            const freshIds = fresh.map((c) => c.id).join(',');
            return currIds === freshIds && (p.comments || []).length === fresh.length ? p : { ...p, comments: fresh };
          }),
        );
      },
      error: () => {},
    });
  }

  toggleComments(post: FeedPost): void {
    const willOpen = !post.showComments;
    this.allPosts.update((posts) => posts.map((p) => (p.id === post.id ? { ...p, showComments: willOpen } : p)));
    if (willOpen) this.refreshPostComments(post);
  }

  submitComment(post: FeedPost): void {
    if (this.isPostResolved(post)) {
      this.notify.info(
        'Comentarios cerrados',
        'Esta publicación ya fue resuelta; los comentarios nuevos están desactivados.',
      );
      return;
    }
    const text = (post.newCommentText || '').trim();
    if (!text) return;
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para dejar un comentario');
      return;
    }
    if (findProfanityMatch(text)) {
      this.notify.warning(
        'Lenguaje no permitido',
        'Por favor mantén un ambiente respetuoso en los comentarios de Huellitas.',
      );
      return;
    }
    const commentObs =
      post.kind === 'LOST_PET' && post.lostData
        ? this.lostPetService.addComment(post.lostData.id, text)
        : post.kind === 'PET_ADOPTION' && post.petData
          ? this.petService.addComment(post.petData.id, text)
          : null;
    if (!commentObs) return;
    const tempId = `temp-${Date.now()}`;
    const currentUser = this.authService.currentUser();
    const optimistic: PublicationComment = {
      id: tempId,
      reportId: post.id,
      authorId: currentUser?.id || 'me',
      author: currentUser || undefined,
      content: text,
      createdAt: new Date().toISOString(),
    };
    this.allPosts.update((posts) =>
      posts.map((p) =>
        p.id === post.id
          ? { ...p, newCommentText: '', isSubmittingComment: false, showComments: true, comments: [...(p.comments || []), optimistic] }
          : p,
      ),
    );
    commentObs.subscribe({
      next: (comment) => {
        const enriched: PublicationComment = {
          id: comment.id,
          reportId: (comment as any).reportId || (comment as any).petId || post.id,
          authorId: comment.authorId,
          author: comment.author || currentUser || undefined,
          content: comment.content,
          createdAt: comment.createdAt || new Date().toISOString(),
        };
        this.allPosts.update((posts) =>
          posts.map((p) =>
            p.id === post.id
              ? { ...p, isSubmittingComment: false, comments: (p.comments || []).map((c) => (c.id === tempId ? enriched : c)) }
              : p,
          ),
        );
      },
      error: (err) => {
        this.allPosts.update((posts) =>
          posts.map((p) =>
            p.id === post.id
              ? { ...p, isSubmittingComment: false, newCommentText: text, comments: (p.comments || []).filter((c) => c.id !== tempId) }
              : p,
          ),
        );
        this.notify.error(err.error?.message || 'Error al enviar el comentario');
      },
    });
  }

  canDeleteComment(comment: PublicationComment): boolean {
    if (!comment?.id || String(comment.id).startsWith('temp-')) return false;
    const user = this.authService.currentUser();
    return Boolean(user && (user.role === 'ADMIN' || (comment.authorId || comment.author?.id) === user.id));
  }

  isAdminUser(): boolean {
    return this.authService.currentUser()?.role === 'ADMIN';
  }

  isOwnComment(comment: PublicationComment): boolean {
    const user = this.authService.currentUser();
    if (!user) return false;
    return (comment.authorId || comment.author?.id) === user.id;
  }

  canInteractWithComment(comment: PublicationComment): boolean {
    if (!this.authService.isAuthenticated()) return false;
    if (!comment?.id || String(comment.id).startsWith('temp-')) return false;
    return true;
  }

  canReportComment(comment: PublicationComment): boolean {
    return (
      this.canInteractWithComment(comment) &&
      !this.isAdminUser() &&
      !this.isOwnComment(comment)
    );
  }

  canSanctionCommentAuthor(comment: PublicationComment): boolean {
    return (
      this.canInteractWithComment(comment) &&
      this.isAdminUser() &&
      !this.isOwnComment(comment) &&
      comment.author?.role !== 'ADMIN'
    );
  }

  toggleCommentMenu(commentId: string, event?: Event): void {
    event?.stopPropagation();
    this.openCommentMenuId.update((curr) => (curr === commentId ? null : commentId));
  }

  onCommentPointerDown(comment: PublicationComment, event: PointerEvent): void {
    if (!this.canInteractWithComment(comment)) return;
    if (event.button === 2) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea')) return;

    this.clearCommentLongPress();
    this.commentPointerStart = { x: event.clientX, y: event.clientY };
    this.commentLongPressTimer = setTimeout(() => {
      this.openCommentMenuId.set(comment.id);
      this.commentLongPressTimer = null;
    }, 450);
  }

  onCommentPointerMove(event: PointerEvent): void {
    if (!this.commentPointerStart || !this.commentLongPressTimer) return;
    const dx = Math.abs(event.clientX - this.commentPointerStart.x);
    const dy = Math.abs(event.clientY - this.commentPointerStart.y);
    if (dx > 10 || dy > 10) {
      this.clearCommentLongPress();
    }
  }

  onCommentPointerUpOrLeave(): void {
    this.clearCommentLongPress();
  }

  onCommentContextMenu(comment: PublicationComment, event: MouseEvent): void {
    if (!this.canInteractWithComment(comment)) return;
    event.preventDefault();
    event.stopPropagation();
    this.openCommentMenuId.set(comment.id);
  }

  private clearCommentLongPress(): void {
    if (this.commentLongPressTimer) {
      clearTimeout(this.commentLongPressTimer);
      this.commentLongPressTimer = null;
    }
    this.commentPointerStart = null;
  }

  openCommentReportModal(post: FeedPost, comment: PublicationComment): void {
    this.openCommentMenuId.set(null);
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para poder reportar un comentario.');
      return;
    }
    this.reportModalTarget.set({
      targetType: post.kind === 'LOST_PET' ? 'REPORT_COMMENT' : 'PET_COMMENT',
      targetId: comment.id,
      title: `Comentario de ${comment.author?.fullName || 'Vecino solidario'}`,
      subtitle: (comment.content || '').slice(0, 120),
      defaultReason: 'LENGUAJE_OFENSIVO',
    });
  }

  openCommentQuickSanction(post: FeedPost, comment: PublicationComment): void {
    this.openCommentMenuId.set(null);
    if (!this.canSanctionCommentAuthor(comment)) return;
    this.quickSanctionTarget.set({
      post,
      targetType: post.kind === 'LOST_PET' ? 'REPORT_COMMENT' : 'PET_COMMENT',
      targetId: comment.id,
      authorId: comment.authorId || comment.author?.id,
      authorName: comment.author?.fullName || 'Usuario',
      contentPreview: comment.content || '',
    });
  }

  onQuickSanctionCompleted(event: QuickSanctionEvent): void {
    const target = this.quickSanctionTarget();
    this.quickSanctionTarget.set(null);
    if (!target) return;

    const suspendCascade =
      event.action === 'SUSPEND_USER' || event.action === 'DELETE_AND_SUSPEND';
    const bannedId = event.authorId || target.authorId;

    this.allPosts.update((posts) => {
      let nextPosts = posts;
      if (suspendCascade && bannedId) {
        nextPosts = posts.filter((p) => {
          const postAuthorId =
            p.lostData?.reporterId ||
            p.lostData?.reporter?.id ||
            p.petData?.ownerId ||
            p.petData?.owner?.id;
          return postAuthorId !== bannedId;
        });
      }
      return nextPosts.map((p) => {
        if (!p.comments?.length) return p;
        if (suspendCascade && bannedId) {
          return {
            ...p,
            comments: p.comments.filter(
              (c) => (c.authorId || c.author?.id) !== bannedId && c.id !== event.targetId,
            ),
          };
        }
        if (event.action === 'DELETE_CONTENT' && p.id === target.post.id) {
          return {
            ...p,
            comments: p.comments.filter((c) => c.id !== event.targetId),
          };
        }
        return p;
      });
    });
  }

  async deleteComment(post: FeedPost, comment: PublicationComment): Promise<void> {
    if (!comment?.id) return;
    const confirmed = await this.confirmService.confirm({
      title: '¿Eliminar comentario?',
      message: 'Este comentario se borrará de la publicación de forma permanente.',
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;
    const obs =
      post.kind === 'LOST_PET' && post.lostData
        ? this.lostPetService.deleteComment(post.lostData.id, comment.id)
        : post.kind === 'PET_ADOPTION' && post.petData
          ? this.petService.deleteComment(post.petData.id, comment.id)
          : null;
    if (!obs) return;
    obs.subscribe({
      next: () => {
        this.allPosts.update((posts) =>
          posts.map((p) => (p.id === post.id ? { ...p, comments: (p.comments || []).filter((c) => c.id !== comment.id) } : p)),
        );
        this.notify.success('Comentario eliminado');
      },
      error: (err) => this.notify.error(err?.error?.message || 'No tienes permiso o no se pudo eliminar el comentario'),
    });
  }

  // ==========================================
  // ADOPTIONS, SIGHTINGS & MESSAGING
  // ==========================================
  isOwnFeedPet(pet?: Pet): boolean {
    const myId = this.authService.currentUser()?.id;
    const ownerId = pet?.ownerId || pet?.owner?.id;
    return Boolean(myId && ownerId && myId === ownerId);
  }

  isFeedPetAdoptable(pet?: Pet): boolean {
    return !pet?.status || pet.status === 'DISPONIBLE' || pet.status === 'EN_PROCESO';
  }

  openAdoptionModal(pet: Pet): void {
    if (!this.isFeedPetAdoptable(pet)) {
      this.notify.warning('Esta mascota ya no está disponible para nuevas postulaciones.');
      return;
    }
    if (this.isOwnFeedPet(pet)) {
      this.notify.warning('No puedes postularte para adoptar tu propia publicación.');
      return;
    }
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para postularte a la adopción de una mascota');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/adopciones' } });
      return;
    }
    const existingApp = this.getAppliedRequestForPet(pet.id);
    if (existingApp && existingApp.status !== 'RECHAZADA' && existingApp.status !== 'CANCELADA') {
      this.notify.info('Ya tienes una postulación activa', 'Puedes consultar su avance en Mis Adopciones.');
      this.router.navigate(['/mis-adopciones']);
      return;
    }
    this.selectedPetForAdoption.set(pet);
    this.adoptionSubmittedSuccess.set(false);
  }

  closeAdoptionModal(): void {
    this.selectedPetForAdoption.set(null);
    this.adoptionSubmittedSuccess.set(false);
  }

  submitAdoptionRequest(payload: CreateAdoptionRequestPayload): void {
    const pet = this.selectedPetForAdoption();
    if (!pet) return;
    this.isSubmittingAdoption.set(true);
    this.adoptionService.createRequest(pet.id, payload).subscribe({
      next: (created) => {
        this.isSubmittingAdoption.set(false);
        this.adoptionSubmittedSuccess.set(true);
        if (created) {
          this.myAdoptionApps.update((prev) => new Map(prev).set(pet.id, created));
        }
        this.loadMyAdoptionApplications();
        this.notify.success('¡Solicitud de adopción enviada correctamente!');
      },
      error: (err) => {
        this.isSubmittingAdoption.set(false);
        this.notify.error(err.error?.message || 'Error al enviar la solicitud');
      },
    });
  }

  openSightingModal(report: LostPetReport): void {
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para reportar el avistamiento de esta mascota');
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: '/' } });
      return;
    }
    this.selectedLostPetForSighting.set(report);
  }

  closeSightingModal(): void { this.selectedLostPetForSighting.set(null); }

  onSightingCreated(enrichedSighting: PetSighting): void {
    const report = this.selectedLostPetForSighting();
    if (!report) return;
    const postId = `lost-${report.id}`;
    this.allPosts.update((posts) =>
      posts.map((p) => {
        if (p.id !== postId) return p;
        const updatedSightings = [...(p.sightings || []), enrichedSighting];
        const updatedLostData = p.lostData
          ? { ...p.lostData, sightings: updatedSightings }
          : p.lostData;
        return {
          ...p,
          sightings: updatedSightings,
          reportsCount: updatedSightings.length,
          lostData: updatedLostData,
        };
      }),
    );
    this.highlightedPostId.set(postId);
    this.closeSightingModal();
    this.notify.success(
      '¡Reporte guardado en la Bitácora!',
      'Ya es visible dentro de la tarjeta de la publicación y se notificó al autor.',
    );
  }

  canDeleteSighting(sighting: PetSighting): boolean {
    const user = this.authService.currentUser();
    return Boolean(user && (user.role === 'ADMIN' || (sighting.notifierId || sighting.notifier?.id) === user.id));
  }

  hasMapLocation(post: FeedPost): boolean {
    if (post.kind !== 'LOST_PET' || !post.lostData) return false;
    if (post.lostData.latitude != null && post.lostData.longitude != null) {
      return true;
    }
    return Boolean(
      post.sightings?.some((s) => s.latitude != null && s.longitude != null),
    );
  }

  async deleteSightingReport(post: FeedPost, sighting: PetSighting): Promise<void> {
    if (!post.lostData?.id || !sighting?.id) return;
    const confirmed = await this.confirmService.confirm({
      title: '¿Eliminar reporte de la bitácora?',
      message: `¿Deseas eliminar el reporte "${sighting.locationDescription}" de la bitácora de esta publicación?`,
      confirmText: 'Sí, eliminar',
      cancelText: 'Cancelar',
      type: 'danger',
      icon: 'trash',
    });
    if (!confirmed) return;
    this.lostPetService.deleteSighting(post.lostData.id, sighting.id).subscribe({
      next: () => {
        this.allPosts.update((posts) =>
          posts.map((p) => {
            if (p.id !== post.id) return p;
            const remaining = (p.sightings || []).filter((s) => s.id !== sighting.id);
            const updatedLostData = p.lostData
              ? { ...p.lostData, sightings: remaining }
              : p.lostData;
            return {
              ...p,
              sightings: remaining,
              reportsCount: Math.max(1, remaining.length),
              lostData: updatedLostData,
            };
          }),
        );
        this.notify.success('Reporte eliminado de la bitácora');
      },
      error: (err) => this.notify.error(err?.error?.message || 'No tienes permiso o no se pudo eliminar el reporte'),
    });
  }

  canMessagePostAuthor(post: FeedPost): boolean {
    const authorId = post.kind === 'PET_ADOPTION' ? post.petData?.ownerId || post.petData?.owner?.id : post.lostData?.reporterId || post.lostData?.reporter?.id;
    const myId = this.authService.currentUser()?.id;
    return Boolean(authorId && (!myId || authorId !== myId));
  }

  contactAuthorInApp(post: FeedPost, customMessage?: string): void {
    const recipientId = post.kind === 'PET_ADOPTION' ? post.petData?.ownerId || post.petData?.owner?.id : post.lostData?.reporterId || post.lostData?.reporter?.id;
    if (!recipientId) return;
    this.dmService.openChatWithContext({
      recipientId,
      recipientName: post.authorName,
      contextType: post.kind === 'PET_ADOPTION' ? 'PET' : 'LOST_REPORT',
      contextId: post.kind === 'PET_ADOPTION' ? post.petData?.id : post.lostData?.id,
      contextTitle: post.title,
      contextSubtitle: `${post.typeBadge} • ${post.coloniaName || 'Dolores Hidalgo'}`,
      contextImageUrl: post.photoUrl,
      contextTargetUrl: post.kind === 'PET_ADOPTION' && post.petData ? `/adopciones/${post.petData.id}` : `/publicacion/${post.id}`,
      contextWhatsappPhone: post.kind === 'PET_ADOPTION' ? undefined : post.contactPhone || undefined,
      prefilledDraft: customMessage,
    });
  }

  contactSelectedAdoptionPetOwnerInApp(): void {
    const pet = this.selectedPetForAdoption();
    if (!pet) return;
    const recipientId = pet.ownerId || pet.owner?.id;
    this.closeAdoptionModal();
    if (!recipientId) return;
    this.dmService.openChatWithContext({
      recipientId,
      recipientName: pet.owner?.fullName,
      contextType: 'ADOPTION_REQUEST',
      contextId: pet.id,
      contextTitle: `Solicitud de Adopción: ${pet.name}`,
      contextSubtitle: `${pet.species} • ${pet.colonia?.name || 'Dolores Hidalgo'}`,
      contextImageUrl: pet.photoUrl || pet.photos?.[0],
      contextTargetUrl: `/adopciones/${pet.id}`,
      prefilledDraft: `¡Hola! Acabo de registrar mi solicitud para adoptar a ${pet.name}. Me encantaría platicar sobre los siguientes pasos y agendar una visita.`,
    });
  }

  contactSightingNotifier(post: FeedPost, sighting: PetSighting): void {
    const targetUserId = sighting?.notifierId || sighting?.notifier?.id;
    if (!targetUserId) return;
    if (!this.authService.isAuthenticated()) {
      this.notify.warning('Inicia sesión para enviar un mensaje directo');
      this.router.navigate(['/auth/login']);
      return;
    }
    this.dmService.openChatWithContext({
      recipientId: targetUserId,
      recipientName: sighting.notifier?.fullName || 'Ciudadano solidario',
      contextType: 'LOST_PET',
      contextId: post.lostData?.id || post.id,
      contextTitle: `Reporte en: ${post.title}`,
      contextSubtitle: `Bitácora: ${sighting.locationDescription}`,
      contextImageUrl: sighting.photoUrl || post.photoUrl,
      contextTargetUrl: `/publicacion/${post.id}`,
      prefilledDraft: `¡Hola ${sighting.notifier?.fullName?.split(' ')[0] || ''}! Vi tu reporte "${sighting.locationDescription}" en la bitácora de la publicación (${post.title}). ¿Podemos coordinarnos por aquí?`,
    });
  }

  // ==========================================
  // SHARE & FORMAT HELPERS
  // ==========================================
  getAdoptionWhatsAppUrl(): string {
    const pet = this.selectedPetForAdoption();
    if (!pet?.owner?.phone || pet.owner.phone.replace(/\D/g, '').length < 10) return '';
    return buildWhatsAppUrl(
      pet.owner.phone,
      `¡Hola! Vi en ${this.brand.name} a ${pet.name} (${pet.species}) en adopción en Dolores Hidalgo. Me encantaría postularme para adoptarlo(a). ¿Podemos platicar sobre los requisitos?`,
    );
  }

  getDirectWhatsAppUrl(phone: string, message: string): string {
    return buildWhatsAppUrl(phone, message);
  }

  getPostDirectUrl(post: FeedPost): string {
    if (post.kind === 'PET_ADOPTION' && post.petData?.id) {
      return `${window.location.origin}/adopciones/${post.petData.id}`;
    }
    if (post.kind === 'LOST_PET' && post.lostData?.id) {
      return `${window.location.origin}/publicacion/${post.lostData.id}`;
    }
    return `${window.location.origin}/publicacion/${post.id.replace(/^(lost-|pet-)/, '')}`;
  }

  shareToFacebook(post: FeedPost): void {
    const postUrl = this.getPostDirectUrl(post);
    const shareSummary = `🐾 ${post.title}\n📍 Zona: ${post.lastSeenLocation || post.coloniaName || this.brand.city}\n\n"${post.description}"\n\n👉 Ver publicación directa en ${this.brand.name}: ${postUrl}`;
    if (navigator.clipboard) navigator.clipboard.writeText(shareSummary).catch(() => {});
    this.notify.info(
      'Tarjeta de Facebook lista (y texto copiado)',
      'La tarjeta del enlace cargará automáticamente la foto, título y datos de la mascota. Si gustas, también puedes presionar Ctrl+V arriba.',
    );
    openExternalSafe(buildFacebookShareUrl(postUrl, shareSummary));
  }

  copyPostLink(post: FeedPost): void {
    navigator.clipboard.writeText(this.getPostDirectUrl(post));
    this.notify.success('Enlace directo a la publicación copiado al portapapeles');
  }

  formatExactDateTime(dateStr: string): string { return formatSharedExactDateTime(dateStr); }
  formatRelativeTime(dateStr: string): string { return this.formatExactDateTime(dateStr); }
}
