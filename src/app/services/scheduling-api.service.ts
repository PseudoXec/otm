import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { OTM, OtmPaged, isoDay, mutation, otmQuery, toPaginated } from '../api/otm';
import { MutationResult, Paginated, PageQuery } from '../models/api.models';
import {
  EventColor,
  EventHighlights,
  EventRecord,
  EventRequest,
  Person,
  PersonRequest,
  SchedulingSettings,
  StoredTask,
  TaskRequest
} from '../models/scheduling.models';

const BASE = '/scheduling';

interface EventDto {
  id: number; headerTitle: string; description: string; date: string; endDate?: string | null; location?: string | null;
  category?: string | null; organizer?: string | null; imageUrl?: string | null; isActive: boolean;
}

const COLORS: EventColor[] = ['teal', 'blue', 'purple', 'amber', 'rose', 'slate'];
const today = () => new Date().toISOString().slice(0, 10);
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** The API has no colour, so each category gets a steady one (no category = teal). */
const colorOf = (category?: string | null): EventColor => {
  if (!category) return 'teal';
  let h = 0;
  for (const c of category) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
};
const mapEvent = (e: EventDto): EventRecord => ({
  id: String(e.id), headerTitle: e.headerTitle, description: e.description ?? '', date: isoDay(e.date), color: colorOf(e.category), isActive: e.isActive
});
const eventBody = (b: EventRequest) => ({
  headerTitle: b.headerTitle, description: b.description, date: b.date, endDate: null, location: null, category: null,
  organizer: null, imageUrl: null, isActive: true
});

/** Every Scheduling HTTP call lives here. Components never touch HttpClient. */
@Injectable({ providedIn: 'root' })
export class SchedulingApiService {
  private readonly api = inject(ApiClient);

  /* Tasks */
  listTasks(q: PageQuery): Observable<Paginated<StoredTask>> {
    return this.api.list<StoredTask>(`${BASE}/tasks`, q);
  }
  createTask(b: TaskRequest): Observable<MutationResult<StoredTask>> {
    return this.api.post(`${BASE}/tasks`, b);
  }
  updateTask(id: string, b: TaskRequest): Observable<MutationResult<StoredTask>> {
    return this.api.put(`${BASE}/tasks/${encodeURIComponent(id)}`, b);
  }
  setTaskDone(id: string, done: boolean): Observable<MutationResult<StoredTask>> {
    return this.api.put(`${BASE}/tasks/${encodeURIComponent(id)}/done`, { done });
  }
  deleteTask(id: string): Observable<MutationResult<StoredTask>> {
    return this.api.delete(`${BASE}/tasks/${encodeURIComponent(id)}`);
  }

  /* People */
  listPeople(q: PageQuery): Observable<Paginated<Person>> {
    return this.api.list<Person>(`${BASE}/people`, q);
  }
  createPerson(b: PersonRequest): Observable<MutationResult<Person>> {
    return this.api.post(`${BASE}/people`, b);
  }
  updatePerson(id: string, b: PersonRequest): Observable<MutationResult<Person>> {
    return this.api.put(`${BASE}/people/${encodeURIComponent(id)}`, b);
  }
  deletePerson(id: string): Observable<MutationResult<Person>> {
    return this.api.delete(`${BASE}/people/${encodeURIComponent(id)}`);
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
    return this.api.get<SchedulingSettings>(`${BASE}/settings`);
  }
  saveSettings(b: SchedulingSettings): Observable<MutationResult<SchedulingSettings>> {
    return this.api.put(`${BASE}/settings`, b);
  }
}
