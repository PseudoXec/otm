import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { toApiError } from '../api/api-error';
import { mockApiInterceptor } from '../interceptors/mock-api.interceptor';
import { registerSchedulingMocks } from '../mock/scheduling.mock';
import { SchedulingApiService } from './scheduling-api.service';

describe('SchedulingApiService (mock backend)', () => {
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

  it('pages 55 events with today and later first, and filters by status and month', async () => {
    const p1 = await firstValueFrom(api.listEvents({ page: 1, pageSize: 10 }));
    expect(p1.total).toBe(55);
    expect(p1.items[0].date >= today()).toBe(true);
    const past = await firstValueFrom(api.listEvents({ page: 1, pageSize: 100, filters: { status: 'past' } }));
    expect(past.items.every((e) => e.date < today())).toBe(true);
    const hl = await firstValueFrom(api.eventHighlights());
    expect(hl.upcoming.length).toBeLessThanOrEqual(3);
    expect(hl.today.every((e) => e.date === today())).toBe(true);
  });

  it('adds, edits and deletes an event, with field errors on bad input', async () => {
    const bad = await fail(firstValueFrom(api.createEvent({ headerTitle: '', description: '', date: '', color: 'teal' })));
    expect(Object.keys(bad!.fieldErrors).sort()).toEqual(['date', 'headerTitle']);
    const ev = await firstValueFrom(api.createEvent({ headerTitle: 'Temp event', description: '', date: today(), color: 'blue' }));
    const upd = await firstValueFrom(api.updateEvent(ev.item.id, { headerTitle: 'Renamed', description: 'x', date: today(), color: 'rose' }));
    expect(upd.item.color).toBe('rose');
    await firstValueFrom(api.deleteEvent(ev.item.id));
  });

  it('saves settings and rejects a bad lead time', async () => {
    const bad = await fail(firstValueFrom(api.saveSettings({ defaultLeadTime: -1, leadTimeUnit: 'minutes before', defaultPriority: 'low' })));
    expect(bad?.fieldErrors['defaultLeadTime']).toBeTruthy();
    await firstValueFrom(api.saveSettings({ defaultLeadTime: 30, leadTimeUnit: 'hours before', defaultPriority: 'high' }));
    expect(await firstValueFrom(api.getSettings())).toEqual({ defaultLeadTime: 30, leadTimeUnit: 'hours before', defaultPriority: 'high' });
  });
});
