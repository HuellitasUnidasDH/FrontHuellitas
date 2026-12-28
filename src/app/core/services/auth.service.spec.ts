import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { StorageService } from './storage.service';
import { UserRole } from '../models/user.model';
import { environment } from '../../../environments/environment';

describe('AuthService HttpOnly cookie flow', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let storage: StorageService;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'auth/login', children: [] }]),
      ],
    });
    service = TestBed.inject(AuthService);
    storage = TestBed.inject(StorageService);
    httpMock = TestBed.inject(HttpTestingController);
    httpMock
      .match(`${environment.apiUrl}/users/privacy-policy`)
      .forEach((r) => r.flush({ data: null }));
  });

  afterEach(() => {
    httpMock
      .match(`${environment.apiUrl}/users/privacy-policy`)
      .forEach((r) => r.flush({ data: null }));
    localStorage.clear();
    sessionStorage.clear();
  });

  it('sends withCredentials on login and never stores refresh_token in web storage', () => {
    service
      .login({ email: 'ana@example.com', password: 'Password123!', rememberMe: true })
      .subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.withCredentials).toBe(true);
    req.flush({
      data: {
        accessToken: 'header.payload.sig',
        rememberMe: true,
        user: {
          id: 'user-1',
          email: 'ana@example.com',
          fullName: 'Ana Pérez',
          role: UserRole.USUARIO_GENERAL,
          isActive: true,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
      },
    });

    expect(storage.getItem('token')).toBe('header.payload.sig');
    expect(storage.getItem('refresh_token')).toBeNull();
    expect(localStorage.getItem('vet_reg_refresh_token')).toBeNull();
    expect(sessionStorage.getItem('vet_reg_refresh_token')).toBeNull();
  });

  it('calls refresh with withCredentials and X-Requested-With header without stored refresh_token', () => {
    let renewedToken = '';
    service.refreshToken().subscribe((res) => {
      renewedToken = res.accessToken;
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/refresh`);
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(req.request.body).toEqual({});
    req.flush({ data: { accessToken: 'new-access-jwt' } });

    expect(renewedToken).toBe('new-access-jwt');
    expect(storage.getItem('token')).toBe('new-access-jwt');
  });

  it('sends withCredentials on logout when a valid accessToken is present', () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const payload = btoa(JSON.stringify({ sub: 'user-1', role: 'USUARIO_GENERAL', exp: futureExp }));
    storage.setItem('token', `eyJ0eXAiOiJKV1QifQ.${payload}.sig`, true);

    service.logout(false);

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(req.request.withCredentials).toBe(true);
    req.flush({ data: { message: 'ok' } });
  });
});
