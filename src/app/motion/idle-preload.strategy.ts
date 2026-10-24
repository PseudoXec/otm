import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, of, timer } from 'rxjs';
import { mergeMap } from 'rxjs/operators';

/**
 * Preloads lazy routes shortly after start-up so the first navigation doesn't stall on
 * downloading and parsing the dashboard chunk in the middle of a transition.
 * Skipped when the user has data-saver on or is on a 2g-class connection.
 */
@Injectable({ providedIn: 'root' })
export class IdlePreloadStrategy implements PreloadingStrategy {
  preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? '')) return of(null);
    // after the intro and first paint, one chunk at a time
    return timer(2500).pipe(mergeMap(() => load()));
  }
}
