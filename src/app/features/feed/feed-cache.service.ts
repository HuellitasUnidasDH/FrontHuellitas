import { Injectable } from '@angular/core';
import { Colonia } from '../../core/models/colonia.model';
import { FeedFilterType, FeedPost } from './feed.models';

/**
 * Lightweight in-memory & sessionStorage cache for the community feed.
 * Clears cleanly on logout via AuthService so shared devices never retain prior user data.
 */
@Injectable({ providedIn: 'root' })
export class FeedCacheService {
  private static readonly SESSION_CACHE_KEY = 'huellitas_feed_light_cache_v1';
  private static readonly SNAPSHOT_TTL_MS = 20 * 60 * 1000;

  cachedPosts: FeedPost[] = [];
  cachedColonias: Colonia[] = [];
  knownPostIds = new Set<string>();
  deletedPostIds = new Set<string>();
  latestSeenTimestamp = 0;

  savedScrollY = 0;
  lastOpenedPostId: string | null = null;
  savedFilter: FeedFilterType = 'ALL';
  savedSearchQuery = '';
  savedColoniaId = '';
  savedSpecies = '';
  savedGoodWithKids = false;
  savedGoodWithPets = false;

  saveLightweightSnapshot(posts: FeedPost[], colonias: Colonia[]): void {
    if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
      return;
    }
    try {
      const stripHeavyUrl = (u?: string | null) =>
        u && u.length <= 1500 ? u : '';
      const lightPosts = posts.slice(0, 35).map((p) => ({
        ...p,
        photoUrl: stripHeavyUrl(p.photoUrl),
        photos: (p.photos || []).map(stripHeavyUrl).filter(Boolean),
        authorPhotoUrl: stripHeavyUrl(p.authorPhotoUrl),
        petData: p.petData
          ? {
              ...p.petData,
              photoUrl: stripHeavyUrl(p.petData.photoUrl),
              photos: (p.petData.photos || [])
                .map(stripHeavyUrl)
                .filter(Boolean),
            }
          : undefined,
        lostData: p.lostData
          ? {
              ...p.lostData,
              photos: (p.lostData.photos || [])
                .map(stripHeavyUrl)
                .filter(Boolean),
            }
          : undefined,
      }));
      sessionStorage.setItem(
        FeedCacheService.SESSION_CACHE_KEY,
        JSON.stringify({
          posts: lightPosts,
          colonias: colonias.slice(0, 120),
          savedAt: Date.now(),
        }),
      );
    } catch {
      // Ignore restricted sessionStorage errors
    }
  }

  hydrateFromSessionStorage(): { posts: FeedPost[]; colonias: Colonia[] } | null {
    if (this.cachedPosts.length > 0) {
      return { posts: this.cachedPosts, colonias: this.cachedColonias };
    }
    if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') {
      return null;
    }
    try {
      const raw = sessionStorage.getItem(FeedCacheService.SESSION_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        Array.isArray(parsed.posts) &&
        parsed.posts.length > 0 &&
        Date.now() - (parsed.savedAt || 0) < FeedCacheService.SNAPSHOT_TTL_MS
      ) {
        this.cachedPosts = parsed.posts;
        this.registerKnownPosts(parsed.posts);
        if (Array.isArray(parsed.colonias) && parsed.colonias.length > 0) {
          this.cachedColonias = parsed.colonias;
        }
        return { posts: this.cachedPosts, colonias: this.cachedColonias };
      }
    } catch {
      // Ignore parse errors
    }
    return null;
  }

  registerKnownPosts(posts: FeedPost[]): void {
    let maxTs = this.latestSeenTimestamp || Date.now();
    for (const p of posts) {
      this.knownPostIds.add(p.id);
      const ts = new Date(p.createdAt).getTime();
      if (!Number.isNaN(ts) && ts > maxTs) {
        maxTs = ts;
      }
    }
    this.latestSeenTimestamp = Math.max(maxTs, Date.now());
  }

  clearAll(): void {
    this.cachedPosts = [];
    this.cachedColonias = [];
    this.knownPostIds.clear();
    this.deletedPostIds.clear();
    this.latestSeenTimestamp = 0;
    this.savedScrollY = 0;
    this.lastOpenedPostId = null;
    this.savedFilter = 'ALL';
    this.savedSearchQuery = '';
    this.savedColoniaId = '';
    this.savedSpecies = '';
    this.savedGoodWithKids = false;
    this.savedGoodWithPets = false;
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(FeedCacheService.SESSION_CACHE_KEY);
      } catch {
        // ignore
      }
    }
  }
}
