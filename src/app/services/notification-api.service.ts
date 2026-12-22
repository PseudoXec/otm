import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';

export interface BroadcastRequest {
  title: string;
  message: string;
  /** Opens this page when the notification is tapped, if the app supports it. */
  actionUrl?: string;
  /** Extra values sent along with the notification, e.g. the event id. */
  data?: Record<string, string>;
}

/** Push notifications to residents' devices (mobile app / web). */
@Injectable({ providedIn: 'root' })
export class NotificationApiService {
  private readonly api = inject(ApiClient);

  /** Sends one notification to everyone with a registered device. */
  broadcast(b: BroadcastRequest): Observable<void> {
    return this.api
      .postText('/api/Notification/broadcast', {
        title: b.title,
        message: b.message,
        targetAudience: 'All',
        actionUrl: b.actionUrl ?? null,
        additionalData: b.data ?? null
      })
      .pipe(map(() => undefined));
  }

  /** How many devices are registered, or null when the server does not say. */
  deviceCount(): Observable<number | null> {
    return this.api.get<unknown>('/api/Notification/devices').pipe(
      map((r) => {
        if (Array.isArray(r)) return r.length;
        const o = r as { count?: number; totalCount?: number; devices?: unknown[] } | null;
        return o?.count ?? o?.totalCount ?? (Array.isArray(o?.devices) ? o!.devices!.length : null);
      }),
      catchError(() => of(null))
    );
  }
}
