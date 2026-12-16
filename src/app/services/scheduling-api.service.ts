import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../api/api-client';
import { MutationResult, Paginated, PageQuery } from '../models/api.models';
import {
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

  /* Events */
  listEvents(q: PageQuery): Observable<Paginated<EventRecord>> {
    return this.api.list<EventRecord>(`${BASE}/events`, q);
  }
  eventHighlights(): Observable<EventHighlights> {
    return this.api.get<EventHighlights>(`${BASE}/events/highlights`);
  }
  createEvent(b: EventRequest): Observable<MutationResult<EventRecord>> {
    return this.api.post(`${BASE}/events`, b);
  }
  updateEvent(id: string, b: EventRequest): Observable<MutationResult<EventRecord>> {
    return this.api.put(`${BASE}/events/${encodeURIComponent(id)}`, b);
  }
  deleteEvent(id: string): Observable<MutationResult<EventRecord>> {
    return this.api.delete(`${BASE}/events/${encodeURIComponent(id)}`);
  }

  /* Settings */
  getSettings(): Observable<SchedulingSettings> {
    return this.api.get<SchedulingSettings>(`${BASE}/settings`);
  }
  saveSettings(b: SchedulingSettings): Observable<MutationResult<SchedulingSettings>> {
    return this.api.put(`${BASE}/settings`, b);
  }
}
