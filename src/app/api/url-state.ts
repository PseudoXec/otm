import { DestroyRef, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, skip } from 'rxjs/operators';
import { RouteTransitionService } from '../motion/route-transition.service';

/**
 * Keeps a list's search, page and filters in the address bar (?q=maria&page=3&status=overdue), so a
 * refresh, the Back and Forward buttons and a shared link all land on the same view.
 *
 * Use it like this (call in a field initializer):
 *   readonly search = signal(readParam(this.route, 'q') ?? '');          // start from the URL
 *   readonly page   = signal(readPage(this.route, 'page'));
 *   private readonly url = bindUrlState(this.route, [
 *     { key: 'q',    get: () => this.searchCommitted(), set: (v) => this.search.set(v ?? ''), default: '' },
 *     { key: 'page', get: () => this.page(),            set: (v) => this.page.set(toPage(v)),  default: 1 },
 *   ], () => this.activeTab() === 'records');
 *   // and in the "back to page 1 when a filter changes" effect: if (this.url.restoring) return;
 *
 * Rules the helper follows:
 *  - a value equal to its default is left out of the URL (clean addresses)
 *  - searches are written when the 300ms debounce commits, not on every keystroke
 *  - URL updates replace the current history entry, so Back doesn't step through every keystroke or page
 *  - these updates are silent: no page transition, no scroll to top (see RouteTransitionService)
 *  - when the list is not showing (`active()` false) or its component is destroyed, its params are removed from the URL
 */

/** Marker on router.navigate({ info }) so the page-transition code can tell a list-state update from a real page change. */
export const URL_STATE_NAV = { urlState: true } as const;

export function isUrlStateNavigation(info: unknown): boolean {
  return !!info && typeof info === 'object' && (info as { urlState?: unknown }).urlState === true;
}

/** The value in the URL the page was opened with (null when absent). Use it to start a signal. */
export function readParam(route: ActivatedRoute, key: string): string | null {
  return route.snapshot.queryParamMap.get(key);
}

/** One of the allowed values, or the fallback. */
export function readEnumParam<T extends string>(route: ActivatedRoute, key: string, allowed: readonly T[], fallback: T): T {
  const v = readParam(route, key);
  return v !== null && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

/** A page number from text; anything that isn't a whole number of 1 or more becomes 1. */
export function toPage(raw: string | null): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}
export function readPage(route: ActivatedRoute, key: string): number {
  return toPage(readParam(route, key));
}

export interface UrlBinding {
  key: string;
  /** The committed value that belongs in the URL (for a search box: the debounced value). */
  get: () => string | number;
  /** Apply a value that came from the URL (Back/Forward or an edited address). `null` means the param is gone. */
  set: (raw: string | null) => void;
  /** The value that means "nothing selected"; it is left out of the URL. */
  default: string | number;
}

export interface UrlStateHandle {
  /** True for a moment after the URL (not the user) changed the list. The "reset to page 1" effect must not run then. */
  readonly restoring: boolean;
}

const RESTORE_WINDOW_MS = 700;

export function bindUrlState(
  route: ActivatedRoute,
  bindings: readonly UrlBinding[],
  active: () => boolean = () => true,
): UrlStateHandle {
  const router = inject(Router);
  const transitions = inject(RouteTransitionService);
  let restoringUntil = 0;
  let flushing = false;
  let destroyed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const handle: UrlStateHandle = {
    get restoring() {
      return Date.now() < restoringUntil;
    },
  };

  const wanted = (): Record<string, string | null> => {
    const on = !destroyed && active();
    const out: Record<string, string | null> = {};
    for (const b of bindings) {
      const v = String(b.get());
      out[b.key] = on && v !== String(b.default) && v !== '' ? v : null;
    }
    return out;
  };

  const flush = (want: Record<string, string | null>): void => {
    if (router.currentNavigation()) return; // busy: the NavigationEnd listener below re-checks
    if (handle.restoring) {
      // the URL just changed the list; let the search settle before writing anything back
      clearTimeout(retry);
      retry = setTimeout(() => apply(untracked(wanted)), restoringUntil - Date.now() + 50);
      return;
    }
    const current = router.parseUrl(router.url).queryParams as Record<string, string | undefined>;
    const patch: Record<string, string | null> = {};
    let dirty = false;
    for (const b of bindings) {
      if ((want[b.key] ?? null) !== (current[b.key] ?? null)) {
        patch[b.key] = want[b.key] ?? null;
        dirty = true;
      }
    }
    if (dirty) {
      void router.navigate([], {
        relativeTo: route,
        queryParams: patch,
        queryParamsHandling: 'merge',
        replaceUrl: true,
        info: URL_STATE_NAV,
      });
    }
  };

  /**
   * Writes the list state to the address bar. Changes made in the same moment (a search and the page reset
   * it causes) become one update, and it waits until any page transition that is playing has finished.
   */
  const apply = (_want: Record<string, string | null>): void => {
    if (flushing) return;
    flushing = true;
    void transitions.whenIdle().then(() => {
      flushing = false;
      flush(untracked(wanted));
    });
  };

  // the list went away (another section opened): take its params out of the address
  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    apply(untracked(wanted));
  });

  // list state -> address bar
  effect(() => {
    const want = wanted();
    untracked(() => apply(want));
  });
  // a navigation finished (maybe another one overwrote ours): make sure the address still matches
  router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => apply(untracked(wanted)));

  // address bar -> list state (Back / Forward, an edited address). The first emission is the address the page
  // opened with, which the signals already started from, so it is skipped (it also fires before later fields exist).
  route.queryParamMap.pipe(skip(1), takeUntilDestroyed()).subscribe((params) => {
    if (!untracked(active)) return;
    let changed = false;
    for (const b of bindings) {
      const raw = params.get(b.key);
      if (String(untracked(b.get)) !== (raw ?? String(b.default))) {
        untracked(() => b.set(raw));
        changed = true;
      }
    }
    if (changed) restoringUntil = Date.now() + RESTORE_WINDOW_MS;
  });

  return handle;
}
