import { Signal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, Subject, merge, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { ApiError } from '../models/api.models';
import { toApiError } from './api-error';

export type LoadState = 'loading' | 'ready' | 'error';

export interface ResourceLoader {
  state: Signal<LoadState>;
  error: Signal<ApiError | null>;
  /** Run the same query again (the Retry button, or after a save/delete). */
  reload(): void;
}

/**
 * Loads data whenever `query` changes. A newer query cancels the older request, so a slow
 * response can never overwrite a fresher one. Call in a field initializer.
 *
 *   readonly loader = createLoader(this.query, (q) => this.api.list(q), (r) => this.rows.set(r.items));
 *   template: loader.state() === 'loading' | 'error' | 'ready'; (retry)="loader.reload()"
 */
export function createLoader<Q, R>(
  query: Signal<Q>,
  fetch: (q: Q) => Observable<R>,
  onResult: (r: R) => void
): ResourceLoader {
  const state = signal<LoadState>('loading');
  const error = signal<ApiError | null>(null);
  const reload$ = new Subject<void>();

  merge(toObservable(query), reload$.pipe(map(() => query())))
    .pipe(
      tap(() => state.set('loading')),
      switchMap((q) =>
        fetch(q).pipe(
          map((r) => ({ ok: true as const, r })),
          catchError((e) => of({ ok: false as const, e }))
        )
      ),
      takeUntilDestroyed()
    )
    .subscribe((out) => {
      if (out.ok) {
        error.set(null);
        onResult(out.r);
        state.set('ready');
      } else {
        error.set(toApiError(out.e));
        state.set('error');
      }
    });

  return { state: state.asReadonly(), error: error.asReadonly(), reload: () => reload$.next() };
}
