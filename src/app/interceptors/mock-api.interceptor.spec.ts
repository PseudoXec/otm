import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { MockControlService } from '../mock/mock-control.service';
import { registerMockRoutes } from '../mock/mock-routes';
import { paginate, seedRows } from '../mock/mock-utils';
import { toApiError } from '../api/api-error';
import { mockApiInterceptor } from './mock-api.interceptor';

interface Row { id: number; name: string }
const rows = seedRows<Row>(55, (i) => ({ id: i, name: `Row ${i}` }));

registerMockRoutes([
  { method: 'GET', path: '/rows', handler: ({ params }) => ({ body: paginate(rows, params, ['name']) }) },
  { method: 'GET', path: '/rows/:id', handler: ({ params }) => ({ body: rows.find((r) => String(r.id) === params['id']) }) }
]);

describe('mockApiInterceptor', () => {
  let http: HttpClient;
  let control: MockControlService;

  beforeEach(() => {
    environment.mockDelayMs = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([mockApiInterceptor]))] });
    http = TestBed.inject(HttpClient);
    control = TestBed.inject(MockControlService);
  });

  const url = (p: string) => environment.apiBaseUrl + p;

  it('serves registered routes and paginates 50+ rows', async () => {
    const res = await firstValueFrom(http.get<{ items: Row[]; total: number; totalPages: number }>(url('/rows?page=2&pageSize=20')));
    expect(res.total).toBe(55);
    expect(res.totalPages).toBe(3);
    expect(res.items[0].id).toBe(21);
  });

  it('filters by search', async () => {
    const res = await firstValueFrom(http.get<{ total: number }>(url('/rows?search=Row 5')));
    expect(res.total).toBe(7); // Row 5 and Row 50..55
  });

  it('answers 404 for unknown routes', async () => {
    await expect(firstValueFrom(http.get(url('/nope')))).rejects.toMatchObject({ status: 404 });
  });

  it.each([400, 401, 403, 404, 500] as const)('simulates a forced %i once', async (status) => {
    control.fail({ status, fieldErrors: status === 400 ? { name: ['Required'] } : undefined });
    const err = await firstValueFrom(http.get(url('/rows'))).catch((e) => toApiError(e));
    expect((err as { status: number }).status).toBe(status);
    if (status === 400) expect((err as { fieldErrors: unknown }).fieldErrors).toEqual({ name: ['Required'] });
    // next call is back to normal
    await expect(firstValueFrom(http.get(url('/rows')))).resolves.toBeTruthy();
  });

  it('marks only server/offline errors as retryable', async () => {
    control.fail({ status: 500 });
    const e500 = await firstValueFrom(http.get(url('/rows'))).catch((e) => toApiError(e));
    control.fail({ status: 403 });
    const e403 = await firstValueFrom(http.get(url('/rows'))).catch((e) => toApiError(e));
    expect((e500 as { retryable: boolean }).retryable).toBe(true);
    expect((e403 as { retryable: boolean }).retryable).toBe(false);
    vi.restoreAllMocks();
  });
});
