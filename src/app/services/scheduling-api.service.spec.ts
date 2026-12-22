import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { toApiError } from '../api/api-error';
import { mockApiInterceptor } from '../interceptors/mock-api.interceptor';
import { registerSchedulingMocks } from '../mock/scheduling.mock';
import { SchedulingApiService } from './scheduling-api.service';
import { paged, take } from '../testing/otm-http.testing';

describe('SchedulingApiService (mock backend: tasks, people, settings)', () => {
  let api: SchedulingApiService;
  const fail = (p: Promise<unknown>) => p.then(() => null, (e) => toApiError(e));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  beforeAll(() => registerSchedulingMocks());
  beforeEach(() => {
    environment.mockDelayMs = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([mockApiInterceptor]))] });
    api = TestBed.inject(SchedulingApiService);
  });

  it('pages 60 tasks, oldest due first', async () => {
    const p1 = await firstValueFrom(api.listTasks({ page: 1, pageSize: 10 }));
    expect(p1.total).toBe(60);
    expect(p1.totalPages).toBe(6);
    const due = p1.items.map((t) => t.dateIso + t.time);
    expect([...due].sort()).toEqual(due);
  });

  it('filters tasks by status, search and calendar window', async () => {
    const upcoming = await firstValueFrom(api.listTasks({ page: 1, pageSize: 100, filters: { status: 'upcoming' } }));
    expect(upcoming.items.length).toBeGreaterThan(0);
    expect(upcoming.items.every((t) => !t.done)).toBe(true);
    const completed = await firstValueFrom(api.listTasks({ page: 1, pageSize: 100, filters: { status: 'completed' } }));
    expect(completed.items.every((t) => t.done)).toBe(true);
    const bySearch = await firstValueFrom(api.listTasks({ page: 1, pageSize: 100, search: 'Site inspection' }));
    expect(bySearch.total).toBeGreaterThan(0);
    const win = await firstValueFrom(api.listTasks({ page: 1, pageSize: 100, filters: { from: today(), to: today() } }));
    expect(win.items.every((t) => t.dateIso === today())).toBe(true);
  });

  it('maps task validation errors to their fields', async () => {
    const err = await fail(firstValueFrom(api.createTask({ title: '', notes: '', dateIso: '', time: '', assignedToId: '', priority: 'low' })));
    expect(err?.kind).toBe('validation');
    expect(Object.keys(err!.fieldErrors).sort()).toEqual(['assignedToId', 'dateIso', 'time', 'title']);
  });

  it('creates, completes, updates and deletes a task', async () => {
    const people = await firstValueFrom(api.listPeople({ page: 1, pageSize: 100 }));
    const body = { title: 'Temp task', notes: '', dateIso: today(), time: '10:00', assignedToId: people.items[0].id, priority: 'high' as const };
    const created = await firstValueFrom(api.createTask(body));
    expect(created.item.done).toBe(false);
    const done = await firstValueFrom(api.setTaskDone(created.item.id, true));
    expect(done.item.done).toBe(true);
    const upd = await firstValueFrom(api.updateTask(created.item.id, { ...body, title: 'Renamed' }));
    expect(upd.item.title).toBe('Renamed');
    await firstValueFrom(api.deleteTask(created.item.id));
    expect((await fail(firstValueFrom(api.deleteTask(created.item.id))))?.kind).toBe('not-found');
  });

  it('rejects a duplicate email and bad phone on the right fields', async () => {
    const people = await firstValueFrom(api.listPeople({ page: 1, pageSize: 100 }));
    const dup = await fail(firstValueFrom(api.createPerson({ name: 'New Person', email: people.items[0].email.toUpperCase(), phone: '', emailNotifications: true, phoneNotifications: false })));
    expect(dup?.fieldErrors['email']?.[0]).toMatch(/already registered/);
    const bad = await fail(firstValueFrom(api.createPerson({ name: 'New Person', email: '', phone: '123', emailNotifications: false, phoneNotifications: true })));
    expect(bad?.fieldErrors['phone']?.[0]).toMatch(/valid mobile number/);
  });

  it('blocks removing a person who has tasks', async () => {
    const people = await firstValueFrom(api.listPeople({ page: 1, pageSize: 100 }));
    const busy = people.items.find((p) => p.taskCount > 0)!;
    const err = await fail(firstValueFrom(api.deletePerson(busy.id)));
    expect(err?.message).toMatch(/Can't remove/);
  });

  it('saves settings and rejects a bad lead time', async () => {
    const bad = await fail(firstValueFrom(api.saveSettings({ defaultLeadTime: -1, leadTimeUnit: 'minutes before', defaultPriority: 'low' })));
    expect(bad?.fieldErrors['defaultLeadTime']).toBeTruthy();
    await firstValueFrom(api.saveSettings({ defaultLeadTime: 30, leadTimeUnit: 'hours before', defaultPriority: 'high' }));
    expect(await firstValueFrom(api.getSettings())).toEqual({ defaultLeadTime: 30, leadTimeUnit: 'hours before', defaultPriority: 'high' });
  });
});

describe('SchedulingApiService events (real API)', () => {
  let api: SchedulingApiService;
  let http: HttpTestingController;
  const fail = (p: Promise<unknown>) => p.then(() => null, (e) => toApiError(e));
  const day = (offset = 0) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
  const event = (o: object = {}) => ({ id: 1, headerTitle: 'Town Fiesta', description: 'Food and music', date: '2026-12-25T00:00:00', endDate: null, location: null, category: 'Festival', organizer: null, imageUrl: null, isActive: true, ...o });

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(SchedulingApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists events with PascalCase paging and maps date, active flag and a steady colour', async () => {
    const result = firstValueFrom(api.listEvents({ page: 3, pageSize: 10, search: 'fiesta' }));
    const req = take(http, 'GET', '/api/Otm/events');
    expect(req.request.params.get('PageNumber')).toBe('3');
    expect(req.request.params.get('SearchTerm')).toBe('fiesta');
    req.flush(paged([event(), event({ id: 2, category: null, isActive: false })], { pageNumber: 3, pageSize: 10, totalCount: 22, totalPages: 3 }));
    const r = await result;
    expect(r).toMatchObject({ total: 22, page: 3, totalPages: 3 });
    expect(r.items[0]).toMatchObject({ id: '1', date: '2026-12-25', isActive: true });
    expect(r.items[0].color).toMatch(/^(teal|blue|purple|amber|rose|slate)$/);
    expect(r.items[1]).toMatchObject({ color: 'teal', isActive: false });
  });

  it('turns the status filter into a date window', async () => {
    const ask = async (status: string) => {
      const p = firstValueFrom(api.listEvents({ page: 1, pageSize: 10, filters: { status } }));
      const req = take(http, 'GET', '/api/Otm/events');
      const win = { from: req.request.params.get('FromDate'), to: req.request.params.get('ToDate') };
      req.flush(paged([]));
      await p;
      return win;
    };
    expect(await ask('today')).toEqual({ from: day(), to: day() });
    expect(await ask('upcoming')).toEqual({ from: day(1), to: null });
    expect(await ask('past')).toEqual({ from: null, to: day(-1) });
  });

  it('splits highlights into today (including events still running) and the next three upcoming', async () => {
    const result = firstValueFrom(api.eventHighlights());
    const req = take(http, 'GET', '/api/Otm/events');
    expect(req.request.params.get('IsActive')).toBe('true');
    expect(req.request.params.get('FromDate')).toBe(day());
    req.flush(paged([
      event({ id: 1, headerTitle: 'Started yesterday', date: `${day(-1)}T00:00:00`, endDate: `${day(1)}T00:00:00` }),
      event({ id: 2, headerTitle: 'Today only', date: `${day()}T00:00:00` }),
      event({ id: 3, headerTitle: 'Later A', date: `${day(2)}T00:00:00` }),
      event({ id: 4, headerTitle: 'Later B', date: `${day(3)}T00:00:00` }),
      event({ id: 5, headerTitle: 'Later C', date: `${day(4)}T00:00:00` }),
      event({ id: 6, headerTitle: 'Later D', date: `${day(5)}T00:00:00` })
    ]));
    const r = await result;
    expect(r.today.map((e) => e.headerTitle).sort()).toEqual(['Started yesterday', 'Today only']);
    expect(r.upcoming.map((e) => e.headerTitle)).toEqual(['Later A', 'Later B', 'Later C']);
  });

  it('creates, edits, switches and deletes an event with the API field names', async () => {
    const c = firstValueFrom(api.createEvent({ headerTitle: 'Temp event', description: 'x', date: '2026-12-30', color: 'blue' }));
    const post = take(http, 'POST', '/api/Otm/events');
    expect(post.request.body).toEqual({ headerTitle: 'Temp event', description: 'x', date: '2026-12-30', endDate: null, location: null, category: null, organizer: null, imageUrl: null, isActive: true });
    post.flush(event({ id: 9, headerTitle: 'Temp event' }));
    const created = await c;
    expect(created.item).toMatchObject({ id: '9', headerTitle: 'Temp event' });
    expect(created.message).toBe('Event created.');

    const u = firstValueFrom(api.updateEvent('9', { headerTitle: 'Renamed', description: '', date: '2026-12-31', color: 'rose' }));
    const put = take(http, 'PUT', '/api/Otm/events/9');
    expect(put.request.body).toMatchObject({ headerTitle: 'Renamed', date: '2026-12-31' });
    put.flush(null);
    expect((await u).item.headerTitle).toBe('Renamed');

    const off = firstValueFrom(api.setEventActive({ id: '9', headerTitle: 'Renamed', description: '', date: '2026-12-31', color: 'rose', isActive: true }, false));
    const patch = take(http, 'PATCH', '/api/Otm/events/9/status');
    expect(patch.request.body).toEqual({ isActive: false });
    patch.flush(null);
    const r = await off;
    expect(r.item.isActive).toBe(false);
    expect(r.message).toBe('Event is now hidden.');

    const d = firstValueFrom(api.deleteEvent('9'));
    take(http, 'DELETE', '/api/Otm/events/9').flush(null);
    expect((await d).message).toBe('Event deleted.');
  });

  it('hands a server validation error back with its field', async () => {
    const p = fail(firstValueFrom(api.createEvent({ headerTitle: '', description: '', date: '', color: 'teal' })));
    take(http, 'POST', '/api/Otm/events').flush({ title: 'One or more validation errors occurred.', errors: { HeaderTitle: ['The HeaderTitle field is required.'] } }, { status: 400, statusText: 'Bad Request' });
    const err = await p;
    expect(err?.fieldErrors['headerTitle']?.[0]).toMatch(/required/);
  });
});
