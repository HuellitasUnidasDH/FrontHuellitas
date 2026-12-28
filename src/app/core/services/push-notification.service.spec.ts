import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { PushNotificationService } from './push-notification.service';
import { environment } from '../../../environments/environment';

describe('PushNotificationService', () => {
  let service: PushNotificationService;
  let httpMock: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        PushNotificationService,
      ],
    });
    service = TestBed.inject(PushNotificationService);
    httpMock = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    // Flush startup privacy-policy fetch emitted by AuthService constructor
    httpMock.match(`${environment.apiUrl}/users/privacy-policy`).forEach((r) => r.flush({ data: null }));
  });

  afterEach(() => {
    httpMock.match(`${environment.apiUrl}/users/privacy-policy`).forEach((r) => r.flush({ data: null }));
  });

  it('should be created with safe initial state', () => {
    expect(service).toBeTruthy();
    expect(typeof service.supported()).toBe('boolean');
    expect(service.subscribed()).toBe(false);
    expect(service.busy()).toBe(false);
    expect(service.preferences()).toBeNull();
  });

  it('should reflect initial status correctly', () => {
    const status = service.status();
    expect(['unsupported', 'blocked', 'off', 'on']).toContain(status);
  });

  it('should not invite push notifications if unauthenticated', () => {
    expect(service.shouldShowWallModal()).toBe(false);
  });

  it('should handle enable failure gracefully without throwing', async () => {
    const success = await service.enable();
    expect(typeof success).toBe('boolean');
    expect(service.busy()).toBe(false);
  });

  it('should handle disable safely without throwing', async () => {
    await expect(service.disable()).resolves.toBeUndefined();
    expect(service.subscribed()).toBe(false);
  });

  it('should send explicit Bearer and X-Silent headers during unsubscribeBeforeLogout', async () => {
    const originalNav = navigator.serviceWorker;
    const mockUnsubscribe = () => Promise.resolve(true);
    const mockSub = { endpoint: 'https://push.example.com/sub/123', unsubscribe: mockUnsubscribe };
    const mockReg = { pushManager: { getSubscription: () => Promise.resolve(mockSub) } };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: () => Promise.resolve(mockReg),
        addEventListener: () => {},
      },
    });
    service.supported.set(true);

    service.unsubscribeBeforeLogout('pre-clear-jwt-token');
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 10));

    const req = httpMock.expectOne(`${environment.apiUrl}/push/subscribe`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.headers.get('Authorization')).toBe('Bearer pre-clear-jwt-token');
    expect(req.request.headers.get('X-Silent')).toBe('1');
    expect(req.request.body).toEqual({ endpoint: 'https://push.example.com/sub/123' });
    req.flush({ success: true });

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: originalNav,
    });
    expect(router).toBeTruthy();
  });
});
