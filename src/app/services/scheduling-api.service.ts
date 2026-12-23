import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { OTM, OtmPaged, isoDay, mutation, to24h, otmQuery, toPaginated } from '../api/otm';
import { MutationResult, Paginated, PageQuery } from '../models/api.models';
import {
  EventColor,
  EventHighlights,
  EventRecord,
  EventRequest,
  NotifLogEntry,
  Person,
  PersonRequest,
  SchedulingSettings,
  StoredTask,
  TaskRequest
} from '../models/scheduling.models';

const BASE = `${OTM}/scheduling`;

interface TaskDto { id: number; title: string; notes?: string | null; dueDate?: string | null; time?: string | null; assigneeId?: number | null; priority?: string | null; done: boolean }
interface PersonDto { id: number; name: string; email?: string | null; phone?: string | null; emailNotifications: boolean; phoneNotifications: boolean; taskCount?: number }
interface SettingsDto { defaultLeadTime: number; leadTimeUnit: string; defaultPriority: string }
const toTask = (d: TaskDto): StoredTask => ({
  id: String(d.id), title: d.title, notes: d.notes ?? '', dateIso: isoDay(d.dueDate), time: to24h(d.time), assignedToId: d.assigneeId ? String(d.assigneeId) : '',
  priority: (d.priority?.toLowerCase() || 'medium') as StoredTask['priority'], done: d.done
});
const toPerson = (d: PersonDto): Person => ({
  id: String(d.id), name: d.name, email: d.email ?? '', phone: d.phone ?? '', emailNotifications: d.emailNotifications, phoneNotifications: d.phoneNotifications,
  taskCount: d.taskCount ?? 0, initials: d.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
});
const taskBody = (b: TaskRequest, done = false) => ({
  title: b.title, notes: b.notes, dueDate: b.dateIso, time: b.time, assigneeId: b.assignedToId ? Number(b.assignedToId) : null, priority: b.priority, done
});
function page<T>(rows: T[], q: PageQuery): Paginated<T> {
  const size = q.pageSize || rows.length || 1;
  const totalPages = Math.max(1, Math.ceil(rows.length / size));
  const n = Math.min(q.page || 1, totalPages);
  return { items: rows.slice((n - 1) * size, n * size), total: rows.length, page: n, pageSize: size, totalPages };
}

interface LogDto { id: number; taskId?: number | null; title: string; person?: string | null; dateTime: string; event: string; channel?: string | null; emailSent?: boolean; reminderLabel?: string | null }
const toLog = (d: LogDto): NotifLogEntry => ({
  id: String(d.id), taskId: d.taskId ? String(d.taskId) : undefined, title: d.title, person: d.person ?? '',
  datetime: new Date(d.dateTime).toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
  event: d.event as NotifLogEntry['event'], emailSent: d.emailSent, smsSent: /sms/i.test(d.channel ?? ''), reminderLabel: d.reminderLabel ?? undefined
});

interface EventDto {
  id: number; headerTitle: string; description: string; date: string; endDate?: string | null; location?: string | null;
  category?: string | null; organizer?: string | null; imageUrl?: string | null; color?: string | null; isActive: boolean;
}

const COLORS: EventColor[] = ['teal', 'blue', 'purple', 'amber', 'rose', 'slate'];
const today = () => new Date().toISOString().slice(0, 10);
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** Saved colour, else a steady one per category (no category = teal). */
const colorOf = (category?: string | null): EventColor => {
  if (!category) return 'teal';
  let h = 0;
  for (const c of category) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};
const mapEvent = (e: EventDto): EventRecord => ({
  id: String(e.id), headerTitle: e.headerTitle, description: e.description ?? '', date: isoDay(e.date), color: COLORS.includes(e.color as EventColor) ? (e.color as EventColor) : colorOf(e.category), isActive: e.isActive
});
const eventBody = (b: EventRequest) => ({
  headerTitle: b.headerTitle, description: b.description, date: b.date, endDate: null, location: null, category: null,
  organizer: null, imageUrl: null, color: b.color, isActive: true
});

/** Every Scheduling HTTP call lives here. Components never touch HttpClient. */
@Injectable({ providedIn: 'root' })
export class SchedulingApiService {
  private readonly api = inject(ApiClient);

  /** Reads every page (100 per page, at most 10). */
  private all<D>(path: string): Observable<D[]> {
    const get = (n: number) => this.api.get<OtmPaged<D>>(path, { PageNumber: n, PageSize: 100 });
    return get(1).pipe(
      switchMap((first) => {
        const last = Math.min(first.totalPages ?? 1, 10);
        const rest = Array.from({ length: Math.max(0, last - 1) }, (_, i) => get(i + 2));
        return rest.length ? forkJoin(rest).pipe(map((r) => [first, ...r])) : of([first]);
      }),
      map((pages) => pages.flatMap((p) => p.items ?? []))
    );
  }

  /* Tasks: filtered here, because the screens filter by status */
  listTasks(q: PageQuery): Observable<Paginated<StoredTask>> {
    const f = (q.filters ?? {}) as Record<string, string | undefined>;
    return forkJoin({ t: this.all<TaskDto>(`${BASE}/tasks`), p: this.all<PersonDto>(`${BASE}/people`) }).pipe(
      map(({ t, p }) => {
        const names = new Map(p.map((x) => [String(x.id), x.name.toLowerCase()]));
        const due = (x: StoredTask) => new Date(`${x.dateIso}T${x.time || '23:59'}`).getTime();
        const status = (x: StoredTask) => (x.done ? 'completed' : due(x) < Date.now() ? 'overdue' : 'upcoming');
        const term = q.search?.trim().toLowerCase();
        const rows = t.map(toTask).filter((x) =>
          (!f['from'] || x.dateIso >= f['from']) && (!f['to'] || x.dateIso <= f['to']) && (!f['status'] || status(x) === f['status']) &&
          (!term || [x.title, x.notes, names.get(x.assignedToId) ?? ''].some((v) => v.toLowerCase().includes(term)))
        );
        return page(rows.sort((a, b) => due(a) - due(b)), q);
      })
    );
  }
  createTask(b: TaskRequest): Observable<MutationResult<StoredTask>> {
    return this.api.post<TaskDto>(`${BASE}/tasks`, taskBody(b)).pipe(map((d) => mutation(toTask(d), 'Task created.')));
  }
  updateTask(id: string, b: TaskRequest): Observable<MutationResult<StoredTask>> {
    const url = `${BASE}/tasks/${encodeURIComponent(id)}`;
    return this.api.get<TaskDto>(url).pipe(
      switchMap((cur) => this.api.put<TaskDto>(url, taskBody(b, cur.done))),
      map((d) => mutation(toTask(d), 'Task updated.'))
    );
  }
  setTaskDone(id: string, done: boolean): Observable<MutationResult<StoredTask>> {
    return this.api.patch<TaskDto>(`${BASE}/tasks/${encodeURIComponent(id)}/done`, { done }).pipe(map((d) => mutation(toTask(d), done ? 'Task completed.' : 'Task reopened.')));
  }
  deleteTask(id: string): Observable<MutationResult<StoredTask>> {
    return this.api.delete<void>(`${BASE}/tasks/${encodeURIComponent(id)}`).pipe(map(() => mutation(toTask({ id: Number(id), title: '', done: false }), 'Task deleted.')));
  }

  /* People */
  listPeople(q: PageQuery): Observable<Paginated<Person>> {
    return this.api.get<OtmPaged<PersonDto>>(`${BASE}/people`, otmQuery(q)).pipe(map((r) => toPaginated(r, toPerson)));
  }
  createPerson(b: PersonRequest): Observable<MutationResult<Person>> {
    return this.api.post<PersonDto>(`${BASE}/people`, b).pipe(map((d) => mutation(toPerson(d), 'Person registered.')));
  }
  updatePerson(id: string, b: PersonRequest): Observable<MutationResult<Person>> {
    return this.api.put<PersonDto>(`${BASE}/people/${encodeURIComponent(id)}`, b).pipe(map((d) => mutation(toPerson(d), 'Person updated.')));
  }
  deletePerson(id: string): Observable<MutationResult<Person>> {
    return this.api.delete<void>(`${BASE}/people/${encodeURIComponent(id)}`).pipe(
      map(() => mutation(toPerson({ id: Number(id), name: '', emailNotifications: false, phoneNotifications: false }), 'Person removed.'))
    );
  }

  /* Notification log */
  listNotifications(): Observable<NotifLogEntry[]> {
    return this.api.get<OtmPaged<LogDto>>(`${OTM}/notification-log`, { PageNumber: 1, PageSize: 100 }).pipe(map((r) => (r.items ?? []).map(toLog)));
  }
  sendTestNotification(b: { personName: string; email: string; title: string; message: string }): Observable<NotifLogEntry> {
    return this.api.post<LogDto>(`${OTM}/notification-log/test`, b).pipe(map(toLog));
  }

  /* Events (real API: /api/Otm/events) */
  listEvents(q: PageQuery): Observable<Paginated<EventRecord>> {
    const f = q.filters ?? {};
    const status = f['status'] as string | undefined;
    const t = today();
    let from = f['from'] as string | undefined;
    let to = f['to'] as string | undefined;
    if (status === 'today') { from = t; to = t; }
    else if (status === 'upcoming') from = shiftDay(t, 1);
    else if (status === 'past') to = shiftDay(t, -1);
    return this.api
      .get<OtmPaged<EventDto>>(`${OTM}/events`, otmQuery(q, { FromDate: from, ToDate: to }))
      .pipe(map((r) => toPaginated(r, mapEvent)));
  }
  eventHighlights(): Observable<EventHighlights> {
    const t = today();
    return this.api.get<OtmPaged<EventDto>>(`${OTM}/events`, { PageNumber: 1, PageSize: 100, IsActive: true, FromDate: t }).pipe(
      map((r) => {
        const rows = (r.items ?? []).map(mapEvent).sort((a, b) => a.date.localeCompare(b.date) || a.headerTitle.localeCompare(b.headerTitle));
        // An event that started earlier but runs past today still counts as happening today.
        const ends = new Map((r.items ?? []).map((e) => [String(e.id), isoDay(e.endDate) || isoDay(e.date)]));
        return {
          today: rows.filter((e) => e.date <= t && (ends.get(e.id) ?? e.date) >= t),
          upcoming: rows.filter((e) => e.date > t).slice(0, 3)
        };
      })
    );
  }
  createEvent(b: EventRequest): Observable<MutationResult<EventRecord>> {
    const body = eventBody(b);
    return this.api.post<EventDto | null>(`${OTM}/events`, body).pipe(map((d) => mutation(mapEvent(d ?? ({ id: 0, ...body } as EventDto)), 'Event created.')));
  }
  updateEvent(id: string, b: EventRequest): Observable<MutationResult<EventRecord>> {
    const body = eventBody(b);
    return this.api.put<EventDto | null>(`${OTM}/events/${encodeURIComponent(id)}`, body).pipe(map((d) => mutation(mapEvent(d ?? ({ id: Number(id), ...body } as EventDto)), 'Event updated.')));
  }
  setEventActive(e: EventRecord, isActive: boolean): Observable<MutationResult<EventRecord>> {
    return this.api.patch<EventDto | null>(`${OTM}/events/${encodeURIComponent(e.id)}/status`, { isActive }).pipe(
      map((r) => mutation(r ? mapEvent(r) : { ...e, isActive }, isActive ? 'Event is now visible.' : 'Event is now hidden.'))
    );
  }
  deleteEvent(id: string): Observable<MutationResult<EventRecord>> {
    return this.api.delete<void>(`${OTM}/events/${encodeURIComponent(id)}`).pipe(map(() => mutation({ id, headerTitle: '', description: '', date: '', color: 'slate' as EventColor }, 'Event deleted.')));
  }

  /* Settings */
  getSettings(): Observable<SchedulingSettings> {
    return this.api.get<SettingsDto>(`${BASE}/settings`).pipe(map((d) => d as SchedulingSettings));
  }
  saveSettings(b: SchedulingSettings): Observable<MutationResult<SchedulingSettings>> {
    return this.api.put<SettingsDto>(`${BASE}/settings`, b).pipe(map((d) => mutation((d ?? b) as SchedulingSettings, 'Settings saved.')));
  }
}
