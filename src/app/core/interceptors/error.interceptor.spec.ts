import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { errorInterceptor } from './error.interceptor';
import { NotificationService } from '../services/notification.service';
import { environment } from '../../../environments/environment';

describe('errorInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let errorToastSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    errorToastSpy = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: NotificationService,
          useValue: {
            error: errorToastSpy,
            warning: vi.fn(),
            info: vi.fn(),
            success: vi.fn(),
          },
        },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    httpMock
      .match(`${environment.apiUrl}/users/privacy-policy`)
      .forEach((r) => r.flush({ data: null }));
  });

  afterEach(() => {
    httpMock
      .match(`${environment.apiUrl}/users/privacy-policy`)
      .forEach((r) => r.flush({ data: null }));
    httpMock.verify();
  });

  it('strips X-Silent header before sending the request over the network and suppresses 500 toast', () => {
    let receivedError = false;
    http
      .post(`${environment.apiUrl}/auth/logout`, {}, { headers: { 'X-Silent': '1' } })
      .subscribe({
        error: () => {
          receivedError = true;
        },
      });

    const req = httpMock.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(req.request.headers.has('X-Silent')).toBe(false);
    req.flush({ message: 'Server error' }, { status: 500, statusText: 'Internal Server Error' });

    expect(receivedError).toBe(true);
    expect(errorToastSpy).not.toHaveBeenCalled();
  });
});
