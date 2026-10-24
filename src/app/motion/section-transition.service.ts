import { DOCUMENT } from '@angular/common';
import { Injectable, Injector, afterNextRender, inject } from '@angular/core';
import { MotionProfileService } from './motion-profile.service';
import { MotionService } from './motion.service';

/**
 * Transitions between sections / tabs inside a dashboard (sidebar items), which switch
 * content with a signal instead of a route.
 *
 * The state change runs inside document.startViewTransition(); the callback resolves after
 * Angular has rendered the new section, so the browser snapshots old and new content.
 * The sidebar has its own view-transition-name (see _premium.scss), so only the content moves.
 * Direction follows the item order: moving down the list rises from below, moving up drops from above.
 */
@Injectable({ providedIn: 'root' })
export class SectionTransitionService {
  private readonly doc = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly motion = inject(MotionService);
  private readonly profile = inject(MotionProfileService);
  private seq = 0;

  /** Switch from `from` to `to` (positions in `order` decide the direction). */
  switch<T>(order: readonly T[], from: T, to: T, update: () => void): void {
    if (from === to) return;
    this.run(update, order.indexOf(to) >= order.indexOf(from) ? 'down' : 'up');
  }

  run(update: () => void, direction: 'down' | 'up'): void {
    const doc = this.doc as Document & { startViewTransition?: (cb: () => Promise<void>) => ViewTransition };
    if (typeof doc.startViewTransition !== 'function' || this.motion.prefersReducedMotion) {
      update();
      return;
    }
    const root = doc.documentElement;
    // a route transition is in flight: don't stack another one on top
    if (root.dataset['vt'] && !root.dataset['vt'].startsWith('section')) {
      update();
      return;
    }
    const id = ++this.seq;
    root.dataset['vt'] = `section-${direction}`;
    this.motion.entranceDelay = this.profile.lite ? 0.12 : 0.2;
    this.profile.probe(30);

    const transition = doc.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          update();
          // resolves once the new section is in the DOM; the timer only guards against a
          // state change that never renders (e.g. identical state)
          const guard = setTimeout(resolve, 600);
          afterNextRender(
            () => {
              clearTimeout(guard);
              this.motion.resetScroll();
              resolve();
            },
            { injector: this.injector },
          );
        }),
    );

    const noop = () => undefined;
    transition.ready.catch(noop);
    transition.updateCallbackDone.catch(noop);
    const done = () => {
      this.motion.entranceDelay = 0;
      if (id === this.seq) delete root.dataset['vt'];
    };
    transition.finished.then(done, done);
  }
}
