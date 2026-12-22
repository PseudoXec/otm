import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countOf, listOf, str } from '../api/loose';
import { take } from '../testing/otm-http.testing';
import { ActivityApiService } from './activity-api.service';
import { StaffApiService } from './staff-api.service';

describe('loose response helpers', () => {
  it('finds a list whether it is bare or wrapped', () => {
    expect(listOf([{ a: 1 }])).toEqual([{ a: 1 }]);
    expect(listOf({ items: [{ a: 2 }] })).toEqual([{ a: 2 }]);
    expect(listOf({ data: [{ a: 3 }] })).toEqual([{ a: 3 }]);
    expect(listOf({ staff: [{ a: 4 }] }, 'staff')).toEqual([{ a: 4 }]);
    expect(listOf(null)).toEqual([]);
  });
  it('reads text and counts from several spellings', () => {
    expect(str({ id: 7 }, 'name', 'id')).toBe('7');
    expect(str({}, 'x')).toBe('');
    expect([countOf(5), countOf('12'), countOf({ count: 3 }), countOf({ unreadCount: 9 }), countOf(null), countOf('x')]).toEqual([5, 12, 3, 9, 0, 0]);
  });
});

describe('StaffApiService', () => {
  let svc: StaffApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(StaffApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists staff from a bare list or a wrapped one', async () => {
    const a = firstValueFrom(svc.list());
    take(http, 'GET', '/api/Auth/GetStaffForApproval').flush([
      { id: 'u1', email: 'ana@x.com', firstName: 'Ana', lastName: 'Reyes', office: 'MPDO', position: 'Clerk', isPositionApproved: false },
      { id: 'u2', email: 'ben@x.com', firstName: 'Ben', lastName: 'Lim', roles: ['Staff'], isPositionApproved: true }
    ]);
    const [ana, ben] = await a;
    expect(ana).toMatchObject({ id: 'u1', name: 'Ana Reyes', office: 'MPDO', position: 'Clerk', approved: false, role: '' });
    expect(ben).toMatchObject({ name: 'Ben Lim', role: 'Staff', approved: true });

    const b = firstValueFrom(svc.list());
    take(http, 'GET', '/api/Auth/GetStaffForApproval').flush({ data: [{ id: 'u3', email: 'c@x.com' }] });
    expect((await b)[0].email).toBe('c@x.com');
  });

  it('approves a position with the chosen role and changes a role', async () => {
    const member = { id: 'u1', email: 'ana@x.com', name: 'Ana Reyes', firstName: 'Ana', middleName: '', lastName: 'Reyes', suffix: '', phone: '0917', office: 'MPDO', position: 'Clerk', role: '', approved: false };
    const a = firstValueFrom(svc.approve(member, 'Staff'));
    const post = take(http, 'POST', '/api/Auth/approve-staff-position');
    expect(post.request.body).toEqual({ targetEmail: 'ana@x.com', assignedRole: 'Staff' });
    post.flush('Approved');
    await a;

    const c = firstValueFrom(svc.changeRole(member, 'Viewer'));
    const edit = take(http, 'POST', '/api/RoleEdit/EditStaffRole');
    expect(edit.request.body).toEqual({ id: 'u1', firstName: 'Ana', middleName: null, lastName: 'Reyes', suffix: null, email: 'ana@x.com', role: 'Viewer', phoneNumber: '0917', office: 'MPDO', assign: true });
    edit.flush('');
    await c;
  });
});

describe('ActivityApiService', () => {
  let svc: ActivityApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(ActivityApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads the feed with its paging and unread filter', async () => {
    const result = firstValueFrom(svc.feed({ page: 2, pageSize: 20, unreadOnly: true, search: '' }));
    const req = take(http, 'GET', '/api/ActivityStream/feed');
    expect([req.request.params.get('page'), req.request.params.get('pageSize'), req.request.params.get('unreadOnly')]).toEqual(['2', '20', 'true']);
    req.flush({ items: [{ id: 'a1', title: 'New applicant', message: 'Ana applied', createdAt: '2026-12-21T09:00:00Z', isRead: false, severity: 'info', department: 'MEAP', actionUrl: '/scholarship' }] });
    expect((await result)[0]).toMatchObject({ id: 'a1', title: 'New applicant', message: 'Ana applied', isRead: false, department: 'MEAP', actionUrl: '/scholarship' });
  });

  it('gives 0 unread when the count cannot be loaded', async () => {
    const ok = firstValueFrom(svc.unreadCount());
    take(http, 'GET', '/api/ActivityStream/unread-count').flush({ count: 4 });
    expect(await ok).toBe(4);
    const bad = firstValueFrom(svc.unreadCount());
    take(http, 'GET', '/api/ActivityStream/unread-count').flush({}, { status: 500, statusText: 'Server Error' });
    expect(await bad).toBe(0);
  });

  it('marks one or all as read with PUT', async () => {
    const one = firstValueFrom(svc.markRead('a1'));
    take(http, 'PUT', '/api/ActivityStream/mark-as-read/a1').flush('');
    await one;
    const all = firstValueFrom(svc.markAllRead());
    take(http, 'PUT', '/api/ActivityStream/mark-all-read').flush('');
    await all;
  });
});
