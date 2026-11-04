import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';
import { MonoTypeOperatorFunction, Observable, defer } from 'rxjs';
import { finalize } from 'rxjs/operators';

/** Waits this long before showing the bar, so instant calls don't flicker. */
const SHOW_DELAY_MS = 120;

/**
 * Tracks everything that is "in flight" (route navigations, data calls, HTTP
 * requests) and drives the slim progress bar at the top of the page.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private pending = 0;
  private showTimer?: ReturnType<typeof setTimeout>;
  private trickleTimer?: ReturnType<typeof setInterval>;
  private hideTimer?: ReturnType<typeof setTimeout>;

  /** 0–100, what the top bar draws. */
  readonly progress = signal(0);
  readonly visible = signal(false);
  /** True while at least one operation is running. */
  readonly busy = signal(false);
  readonly isIdle = computed(() => !this.busy());

  constructor() {
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationStart) this.begin();
      else if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError) this.end();
    });
  }

  begin(): void {
    this.pending++;
    this.busy.set(true);
    if (!this.isBrowser || this.pending > 1) return;
    clearTimeout(this.hideTimer);
    clearTimeout(this.showTimer);
    this.showTimer = setTimeout(() => {
      this.visible.set(true);
      this.progress.set(8);
      clearInterval(this.trickleTimer);
      // creep towards 90% – never claims to be finished before it really is
      this.trickleTimer = setInterval(() => {
        const p = this.progress();
        this.progress.set(p + (90 - p) * 0.12);
      }, 180);
    }, SHOW_DELAY_MS);
  }

  end(): void {
    this.pending = Math.max(0, this.pending - 1);
    if (this.pending > 0) return;
    this.busy.set(false);
    if (!this.isBrowser) return;
    clearTimeout(this.showTimer);
    clearInterval(this.trickleTimer);
    if (!this.visible()) return;
    this.progress.set(100);
    this.hideTimer = setTimeout(() => {
      this.visible.set(false);
      this.progress.set(0);
    }, 280);
  }

  /** rxjs operator: `obs.pipe(loading.track())` keeps the bar running until it settles. */
  track<T>(): MonoTypeOperatorFunction<T> {
    return (source: Observable<T>) =>
      defer(() => {
        this.begin();
        return source.pipe(finalize(() => this.end()));
      });
  }
}
