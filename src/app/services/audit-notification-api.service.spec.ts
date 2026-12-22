import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { paged, take } from '../testing/otm-http.testing';
import { AUDIT_ENTITY, AuditLogApiService } from './audit-log-api.service';
import { NotificationApiService } from './notification-api.service';

const log = (o: object = {}) => ({
  id: 4, timestampUtc: '2026-12-21T01:00:00Z', timestampPht: '2026-12-21 09:00', correlationId: 'abc', userId: 'u1', userName: 'Staff One',
  userRoles: 'Admin', ipAddress: '10.0.0.5', userAgent: 'x', httpMethod: 'PUT', requestPath: '/api/Otm/drivers/7', module: 'Drivers',
  action: 'Update', entityType: 'Driver', entityId: '7', summary: 'Updated driver', oldValuesJson: '{"a":1}', newValuesJson: '{"a":2}',
  outcome: 'Success', failureReason: null, ...o
});

describe('AuditLogApiService', () => {
  let svc: AuditLogApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(AuditLogApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists the audit log with its filters as API params and maps each entry', async () => {
    const result = firstValueFrom(svc.list({ page: 2, pageSize: 20, search: 'driver', filters: { module: 'Drivers', action: 'Update', outcome: 'Success', from: '2026-12-01', to: '2026-12-21' } }));
    const req = take(http, 'GET', '/api/Otm/audit-logs');
    const p = req.request.params;
    expect([p.get('PageNumber'), p.get('PageSize'), p.get('SearchTerm')]).toEqual(['2', '20', 'driver']);
    expect([p.get('Module'), p.get('Action'), p.get('Outcome'), p.get('FromDate'), p.get('ToDate')]).toEqual(['Drivers', 'Update', 'Success', '2026-12-01', '2026-12-21']);
    req.flush(paged([log(), log({ id: 5, outcome: 'Failure', failureReason: 'Not found', oldValuesJson: null })], { pageNumber: 2, pageSize: 20, totalCount: 42, totalPages: 3 }));
    const r = await result;
    expect(r).toMatchObject({ total: 42, page: 2, totalPages: 3 });
    expect(r.items[0]).toMatchObject({ id: '4', time: '2026-12-21 09:00', userName: 'Staff One', module: 'Drivers', entityType: 'Driver', entityId: '7', outcome: 'Success', failureReason: '' });
    expect(r.items[1]).toMatchObject({ failureReason: 'Not found', oldValues: '' });
  });

  it('loads one record\'s history by its type and id', async () => {
    const result = firstValueFrom(svc.forEntity(AUDIT_ENTITY.driver, '7'));
    take(http, 'GET', '/api/Otm/audit-logs/entity/Driver/7').flush([log()]);
    expect((await result)[0].summary).toBe('Updated driver');
  });

  it('treats an empty history as an empty list', async () => {
    const result = firstValueFrom(svc.forEntity('Vehicle', '3'));
    take(http, 'GET', '/api/Otm/audit-logs/entity/Vehicle/3').flush(null);
    expect(await result).toEqual([]);
  });
});

describe('NotificationApiService', () => {
  let svc: NotificationApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(NotificationApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('broadcasts to everyone and accepts a plain-text answer', async () => {
    const result = firstValueFrom(svc.broadcast({ title: 'Fiesta', message: 'Dec 25', data: { eventId: '9' } }));
    const req = take(http, 'POST', '/api/Notification/broadcast');
    expect(req.request.body).toEqual({ title: 'Fiesta', message: 'Dec 25', targetAudience: 'All', actionUrl: null, additionalData: { eventId: '9' } });
    req.flush('Sent');
    expect(await result).toBeUndefined();
  });

  it('counts registered devices from a list or a count field, and gives null on any failure', async () => {
    const a = firstValueFrom(svc.deviceCount());
    take(http, 'GET', '/api/Notification/devices').flush([{ token: 'a' }, { token: 'b' }]);
    expect(await a).toBe(2);

    const b = firstValueFrom(svc.deviceCount());
    take(http, 'GET', '/api/Notification/devices').flush({ count: 7 });
    expect(await b).toBe(7);

    const c = firstValueFrom(svc.deviceCount());
    take(http, 'GET', '/api/Notification/devices').flush({}, { status: 500, statusText: 'Server Error' });
    expect(await c).toBeNull();
  });
});
