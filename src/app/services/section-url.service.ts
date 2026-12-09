import { Injectable, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';

/**
 * Keeps the active sidebar section in the address bar as `?section=exam` so that
 * refresh, the browser's Back / Forward buttons and shared links all land on the right section.
 * The default section is left out of the URL.
 */
@Injectable({ providedIn: 'root' })
export class SectionUrlService {
  private readonly router = inject(Router);
  private readonly titleService = inject(Title);

  /** Emits the section named in the URL (or the fallback) now, and again whenever it changes. */
  watch(route: ActivatedRoute, valid: readonly string[], fallback: string): Observable<string> {
    return route.queryParamMap.pipe(
      map((p) => {
        const v = p.get('section');
        return v && valid.includes(v) ? v : fallback;
      }),
      distinctUntilChanged()
    );
  }

  /** Puts a section into the URL (a new history entry, so Back returns to the previous section). */
  go(route: ActivatedRoute, id: string, fallback: string): void {
    void this.router.navigate([], {
      relativeTo: route,
      queryParams: { section: id === fallback ? null : id },
      queryParamsHandling: 'merge'
    });
  }

  /** Browser tab title: "Exam Management - Victoria MEAP". */
  setTitle(pageTitle: string, app = 'Victoria MEAP'): void {
    this.titleService.setTitle(`${pageTitle} - ${app}`);
  }
}
