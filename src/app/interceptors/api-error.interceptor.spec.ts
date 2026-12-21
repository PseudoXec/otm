import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { toApiError } from '../api/api-error';
import { MockControlService } from '../mock/mock-control.service';
import { registerMockRoutes } from '../mock/mock-routes';
import { AuthService } from '../services/auth.service';
import { apiErrorInterceptor } from './api-error.interceptor';
import { mockApiInterceptor } from './mock-api.interceptor';

registerMockRoutes([{ method: 'GET', path: '/ping', handler: () => ({ body: { ok: true } }) }]);

describe('apiErrorInterceptor', () => {
  const handleSessionExpired = vi.fn();
  let http: HttpClient;
  let control: MockControlService;
  const original = { delay: environment.mockDelayMs, timeout: environment.requestTimeoutMs };
  const url = environment.apiBaseUrl + '/ping';

  beforeEach(() => {
    handleSessionExpired.mockClear();
    environment.mockDelayMs = 0;
    environment.requestTimeoutMs = original.timeout;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiErrorInterceptor, mockApiInterceptor])),
        { provide: AuthService, useValue: { handleSessionExpired, currentUser: () => ({}), isTestSession: () => false, refreshSession: () => throwError(() => new Error('no refresh token')) } }
      ]
    });
    http = TestBed.inject(HttpClient);
    control = TestBed.inject(MockControlService);
  });
  afterEach(() => {
    environment.mockDelayMs = original.delay;
    environment.requestTimeoutMs = original.timeout;
  });

  it('signs the user out on a 401 and still passes the error on', async () => {
    control.fail({ status: 401 });
    const err = await firstValueFrom(http.get(url)).catch((e) => toApiError(e));
    expect(handleSessionExpired).toHaveBeenCalledTimes(1);
    expect((err as { kind: string }).kind).toBe('unauthorized');
  });

  it.each([400, 403, 404, 500] as const)('leaves a %i for the screen to show', async (status) => {
    control.fail({ status });
    await firstValueFrom(http.get(url)).catch(() => null);
    expect(handleSessionExpired).not.toHaveBeenCalled();
  });

  it('passes good responses through untouched', async () => {
    expect(await firstValueFrom(http.get(url))).toEqual({ ok: true });
  });

  it('gives up after the timeout with a "taking too long" error that can be retried', async () => {
    environment.mockDelayMs = 200;
    environment.requestTimeoutMs = 20;
    const err = toApiError(await firstValueFrom(http.get(url)).catch((e) => e));
    expect(err.kind).toBe('timeout');
    expect(err.message).toMatch(/taking too long/i);
    expect(err.retryable).toBe(true);
    expect(handleSessionExpired).not.toHaveBeenCalled();
  });
});
