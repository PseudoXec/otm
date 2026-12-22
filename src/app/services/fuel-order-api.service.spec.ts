import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { paged, take } from '../testing/otm-http.testing';
import { FuelOrderApiService } from './fuel-order-api.service';

describe('FuelOrderApiService', () => {
  let svc: FuelOrderApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(FuelOrderApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists fuel orders with a date window and maps PO number and date', async () => {
    const result = firstValueFrom(svc.list({ page: 1, pageSize: 15, search: 'cruz', filters: { from: '2026-12-01', to: '2026-12-31' } }));
    const req = take(http, 'GET', '/api/Otm/fuel-purchase-orders');
    expect([req.request.params.get('SearchTerm'), req.request.params.get('FromDate'), req.request.params.get('ToDate')]).toEqual(['cruz', '2026-12-01', '2026-12-31']);
    req.flush(paged([{ id: 5, fuelQuantity: 20, purpose: 'Inspection', requestingPerson: 'Mr. Cruz', dateRequested: '2026-12-01T00:00:00' }]));
    expect((await result).items[0]).toEqual({ id: '5', poNo: 'PO-5', quantity: 20, purpose: 'Inspection', requestingPerson: 'Mr. Cruz', dateIso: '2026-12-01', date: 'Dec 1, 2026' });
  });

  it('creates, edits and deletes with the API field names', async () => {
    const body = { quantity: 25, purpose: 'Delivery', requestingPerson: 'Ms. Lim', date: '2026-12-03' };
    const c = firstValueFrom(svc.create(body));
    const post = take(http, 'POST', '/api/Otm/fuel-purchase-orders');
    expect(post.request.body).toEqual({ fuelQuantity: 25, purpose: 'Delivery', requestingPerson: 'Ms. Lim', dateRequested: '2026-12-03' });
    post.flush({ id: 8, fuelQuantity: 25, purpose: 'Delivery', requestingPerson: 'Ms. Lim', dateRequested: '2026-12-03T00:00:00' });
    expect((await c).item.poNo).toBe('PO-8');

    const u = firstValueFrom(svc.update('8', { ...body, quantity: 30 }));
    const put = take(http, 'PUT', '/api/Otm/fuel-purchase-orders/8');
    expect(put.request.body).toMatchObject({ fuelQuantity: 30 });
    put.flush(null);
    expect((await u).item).toMatchObject({ id: '8', quantity: 30 });

    const d = firstValueFrom(svc.remove('8'));
    take(http, 'DELETE', '/api/Otm/fuel-purchase-orders/8').flush(null);
    expect((await d).message).toBe('Fuel order deleted.');
  });
});
