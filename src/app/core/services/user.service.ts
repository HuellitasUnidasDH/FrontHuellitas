import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User, UserRole } from '../models/user.model';
import { Pet } from '../models/pet.model';
import { LostPetReport } from '../models/lost-pet.model';
import { ApiResponse } from '../models/api-response.model';

export interface PurgeUserContentSummary {
  lostReportsRemoved: number;
  petsRemoved: number;
  reportCommentsDeleted: number;
  petCommentsDeleted: number;
  sightingsDeleted: number;
  adoptionRequestsCancelled: number;
  submittedReportsDismissed: number;
  pushSubscriptionsDeleted: number;
}

export interface UpdateUserPayload {
  email?: string;
  fullName?: string;
  phone?: string;
  role?: UserRole;
  isActive?: boolean;
  isBanned?: boolean;
  verificationLevel?: number;
}

export interface UpdateProfilePayload {
  fullName?: string;
  phone?: string;
  profilePhotoUrl?: string;
  coloniaId?: string;
}

export interface UserPublications {
  pets: Pet[];
  lostReports: LostPetReport[];
  adoptionRequests: any[];
}

export interface PublicProfilePetSummary {
  id: string;
  name: string;
  species: string;
  status: string;
  photoUrl: string | null;
  coloniaName: string;
  createdAt: string;
}

export interface PublicProfileReportSummary {
  id: string;
  title: string;
  type: string;
  species: string;
  status: string;
  photoUrl: string | null;
  coloniaName: string;
  lastSeenLocation: string;
  createdAt: string;
}

export interface PublicProfileAdminMeta {
  email: string;
  phone: string | null;
  isActive: boolean;
  isBanned: boolean;
  acceptedPrivacyVersion: string;
  priorSanctionsCount: number;
}

export interface PublicUserProfile {
  id: string;
  fullName: string;
  role: UserRole;
  profilePhotoUrl: string | null;
  verificationLevel: number;
  isPhoneVerified: boolean;
  coloniaName: string;
  createdAt: string;
  stats: {
    activePostsCount: number;
    resolvedPostsCount: number;
    totalPostsCount: number;
  };
  activePets: PublicProfilePetSummary[];
  resolvedPets: PublicProfilePetSummary[];
  activeReports: PublicProfileReportSummary[];
  resolvedReports: PublicProfileReportSummary[];
  adminMeta?: PublicProfileAdminMeta;
}

export interface PrivacyPolicyConfig {
  version: string;
  title: string;
  introBanner: string;
  content: string;
  updatedAt?: string;
}

export interface UpdatePrivacyPolicyPayload {
  newVersion?: string;
  title?: string;
  introBanner?: string;
  content?: string;
  invalidateUsers?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private http = inject(HttpClient);
  private readonly USERS_URL = `${environment.apiUrl}/users`;

  getAll(): Observable<User[]> {
    return this.http
      .get<ApiResponse<User[]>>(this.USERS_URL)
      .pipe(map((res) => res.data));
  }

  getProfile(): Observable<User> {
    return this.http
      .get<ApiResponse<User>>(`${this.USERS_URL}/me`)
      .pipe(map((res) => res.data));
  }

  updateProfile(payload: UpdateProfilePayload): Observable<User> {
    return this.http
      .patch<ApiResponse<User>>(`${this.USERS_URL}/me`, payload)
      .pipe(map((res) => res.data));
  }

  getMyPublications(): Observable<UserPublications> {
    return this.http
      .get<ApiResponse<UserPublications>>(`${this.USERS_URL}/me/publications`)
      .pipe(map((res) => res.data));
  }

  getPublicProfile(id: string): Observable<PublicUserProfile> {
    return this.http
      .get<ApiResponse<PublicUserProfile>>(`${this.USERS_URL}/${id}/public-profile`)
      .pipe(map((res) => res.data));
  }

  getById(id: string): Observable<User> {
    return this.http
      .get<ApiResponse<User>>(`${this.USERS_URL}/${id}`)
      .pipe(map((res) => res.data));
  }

  update(id: string, payload: UpdateUserPayload): Observable<User> {
    return this.http
      .patch<ApiResponse<User>>(`${this.USERS_URL}/${id}`, payload)
      .pipe(map((res) => res.data));
  }

  delete(id: string): Observable<void> {
    return this.http
      .delete<ApiResponse<{ message: string }>>(`${this.USERS_URL}/${id}`)
      .pipe(map(() => void 0));
  }

  purgeUserContent(
    id: string,
  ): Observable<{ message: string; summary: PurgeUserContentSummary }> {
    return this.http
      .post<ApiResponse<{ message: string; summary: PurgeUserContentSummary }>>(
        `${this.USERS_URL}/${id}/purge-content`,
        {},
      )
      .pipe(map((res) => res.data));
  }

  getPrivacyPolicy(): Observable<PrivacyPolicyConfig> {
    return this.http
      .get<ApiResponse<PrivacyPolicyConfig>>(`${this.USERS_URL}/privacy-policy`)
      .pipe(map((res) => res.data));
  }

  resetPrivacyTerms(
    payload: UpdatePrivacyPolicyPayload | string = '2026-v2.0',
  ): Observable<{ message: string; updatedUsersCount: number; policy: PrivacyPolicyConfig }> {
    const body: UpdatePrivacyPolicyPayload =
      typeof payload === 'string' ? { newVersion: payload, invalidateUsers: true } : payload;
    return this.http
      .post<ApiResponse<{ message: string; updatedUsersCount: number; policy: PrivacyPolicyConfig }>>(
        `${this.USERS_URL}/admin/reset-privacy`,
        body,
      )
      .pipe(map((res) => res.data));
  }
}
