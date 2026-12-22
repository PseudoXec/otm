import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { Json, bool, countOf, listOf, str } from '../api/loose';

export interface ActivityItem {
  id: string;
  title: string;
  message: string;
  time: string;
  severity: string;
  department: string;
  eventType: string;
  actionUrl: string;
  isRead: boolean;
}

/** The spec does not describe the feed, so names are read loosely; fix the keys here if the API differs. */
export function mapActivity(o: Json): ActivityItem {
  return {
    id: str(o, 'id', 'activityId'),
    title: str(o, 'title', 'eventType'),
    message: str(o, 'message', 'description', 'summary'),
    time: str(o, 'createdAt', 'timestamp', 'createdAtUtc', 'time'),
    severity: str(o, 'severity'),
    department: str(o, 'department'),
    eventType: str(o, 'eventType'),
    actionUrl: str(o, 'actionUrl', 'url'),
    isRead: bool(o, 'isRead', 'read') ?? false
  };
}

/** The signed-in user's activity feed (ActivityStream). */
@Injectable({ providedIn: 'root' })
export class ActivityApiService {
  private readonly api = inject(ApiClient);

  feed(o: { page: number; pageSize: number; unreadOnly: boolean; search: string }): Observable<ActivityItem[]> {
    return this.api
      .get<unknown>('/api/ActivityStream/feed', { page: o.page, pageSize: o.pageSize, unreadOnly: o.unreadOnly || undefined, search: o.search || undefined })
      .pipe(map((b) => listOf(b, 'feed', 'activities').map(mapActivity)));
  }
  unreadCount(): Observable<number> {
    return this.api.get<unknown>('/api/ActivityStream/unread-count').pipe(map(countOf), catchError(() => of(0)));
  }
  markRead(id: string): Observable<void> {
    return this.api.putText(`/api/ActivityStream/mark-as-read/${encodeURIComponent(id)}`).pipe(map(() => undefined));
  }
  markAllRead(): Observable<void> {
    return this.api.putText('/api/ActivityStream/mark-all-read').pipe(map(() => undefined));
  }
}
