import { HttpBackend, HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NEVER, firstValueFrom, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { toApiError } from '../api/api-error';
import { AuthService } from '../services/auth.service';
import { apiErrorInterceptor } from './api-error.interceptor';

describe('apiErrorInterceptor', () => {
  const handleSessionExpired = vi.fn();
  let http: HttpClient;
  let ctrl: HttpTestingController;
  const originalTimeout = environment.requestTimeoutMs;
  const url = environment.apiBaseUrl + '/ping';

  beforeEach(() => {
    handleSessionExpired.mockClear();
    environment.requestTimeoutMs = originalTimeout;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { handleSessionExpired, currentUser: () => ({}), refreshSession: () => throwError(() => new Error('no refresh token')) } }
      ]
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { environment.requestTimeoutMs = originalTimeout; });

  it('signs the user out on a 401 and still passes the error on', async () => {
    const result = firstValueFrom(http.get(url)).catch((e) => toApiError(e));
    ctrl.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(((await result) as { kind: string }).kind).toBe('unauthorized');
    expect(handleSessionExpired).toHaveBeenCalledTimes(1);
  });

  it.each([400, 403, 404, 500] as const)('leaves a %i for the screen to show', async (status) => {
    const result = firstValueFrom(http.get(url)).catch(() => null);
    ctrl.expectOne(url).flush({}, { status, statusText: 'x' });
    await result;
    expect(handleSessionExpired).not.toHaveBeenCalled();
  });

  it('passes good responses through untouched', async () => {
    const result = firstValueFrom(http.get(url));
    ctrl.expectOne(url).flush({ ok: true });
    expect(await result).toEqual({ ok: true });
  });

  it('gives up after the timeout with a "taking too long" error that can be retried', async () => {
    environment.requestTimeoutMs = 20;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        { provide: HttpBackend, useValue: { handle: () => NEVER } }, // a server that never answers
        { provide: AuthService, useValue: { handleSessionExpired, currentUser: () => ({}) } }
      ]
    });
    const err = toApiError(await firstValueFrom(TestBed.inject(HttpClient).get(url)).catch((e) => e));
    expect(err.kind).toBe('timeout');
    expect(err.message).toMatch(/taking too long/i);
    expect(err.retryable).toBe(true);
    expect(handleSessionExpired).not.toHaveBeenCalled();
  });
});
