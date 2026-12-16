import { DOCUMENT } from '@angular/common';
import { Injectable, NgZone, inject } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  ViewTransitionInfo,
} from '@angular/router';
import gsap from 'gsap';
import { MotionProfileService } from './motion-profile.service';
import { isUrlStateNavigation } from '../api/url-state';
import { MotionService } from './motion.service';

const BRAND_MARK = '<img src="images/logo.png" alt="" aria-hidden="true" />';

/** How a navigation should feel. Set on <html data-vt> and styled in styles/_premium.scss. */
type TransitionKind = 'auth' | 'forward' | 'back' | 'lateral';

/** Route depth: sign-in -> hub -> dashboards. Deeper = forward, shallower = back. */
const DEPTH: Record<string, number> = {
  login: 0,
  'pending-access': 1,
  portal: 1,
  scholarship: 2,
  'travel-order': 2,
  scheduling: 2,
};

/** Route -> id of the portal row it was launched from (see dashboards.config.ts) */
const DASHBOARD_OF_ROUTE: Record<string, string> = {
  scholarship: 'scholarship',
  scheduling: 'scheduling',
  'travel-order': 'travel_order',
};

const SHARED_CARD = 'vt-card';
const SHARED_TITLE = 'vt-title';

/** Show the load intro once per browser tab session instead of on every full load. */
const INTRO_ONCE = true;

/**
 * Route transitions.
 *  - Native: Angular's withViewTransitions() drives document.startViewTransition;
 *    the look lives in styles/_premium.scss (::view-transition-*).
 *  - Fallback (no startViewTransition): a GSAP "curtain" wipes up over the old
 *    view on NavigationStart and lifts off on NavigationEnd.
 * Both paths reset scroll and move focus to the page heading.
 */
@Injectable({ providedIn: 'root' })
export class RouteTransitionService {
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly doc = inject(DOCUMENT);
  private readonly motion = inject(MotionService);
  private readonly profile = inject(MotionProfileService);

  private curtain?: HTMLElement;
  private coverTween?: gsap.core.Tween;
  private covered = false;
  private firstNavigation = true;
  private transitionSeq = 0;

  get supportsViewTransitions(): boolean {
    return typeof this.doc.startViewTransition === 'function';
  }

  /** Called from the router's onViewTransitionCreated (native path). */
  onViewTransitionCreated(info: ViewTransitionInfo): void {
    const t = info.transition;
    const noop = () => undefined;
    // skipTransition() / interrupted navigations reject these promises; that is expected
    t.ready.catch(noop);
    t.finished.catch(noop);
    const playing = t.finished.then(noop, noop);
    this.playing = playing;
    void playing.then(() => {
      if (this.playing === playing) this.playing = null;
    });

    // A list's page / search / filters being written to the address bar is not a page change:
    // no animation (the CSS for data-vt="silent" turns it off), and the scroll position and focus stay put.
    // The transition is not skipped: skipTransition() rejects its promises and Angular logs that as an error.
    if (isUrlStateNavigation(this.router.currentNavigation()?.extras?.info)) {
      const root = this.doc.documentElement;
      root.dataset['vt'] = 'silent';
      t.finished.finally(() => {
        if (root.dataset['vt'] === 'silent') delete root.dataset['vt'];
      }).catch(noop);
      return;
    }

    if (this.motion.prefersReducedMotion) {
      // No skipTransition(): it rejects with an AbortError. The reduced-motion CSS
      // removes every ::view-transition animation, so it completes immediately.
      // Still reset scroll and focus once the new view is mounted
      t.updateCallbackDone.then(() => this.motion.onRouteEnter()).catch(noop);
      return;
    }

    const from = this.leaf(info.from);
    const to = this.leaf(info.to);
    const kind = this.kindOf(from, to);
    const root = this.doc.documentElement;
    const id = ++this.transitionSeq;
    const tagged: HTMLElement[] = [];

    root.dataset['vt'] = kind;
    this.motion.entranceDelay = this.profile.lite ? 0.25 : 0.4;
    // re-check the device while a real transition plays (no-op once lite / after 3 probes)
    this.profile.probe(30);

    // Old page: still in the DOM right now, so it can be tagged before the browser snapshots it.
    // lite keeps the (small) title morph and drops the large card morph
    const card = !this.profile.lite;
    if (kind === 'forward' && DASHBOARD_OF_ROUTE[to]) {
      this.tagPortalRow(DASHBOARD_OF_ROUTE[to], tagged, card);
    } else if (kind === 'back' && DASHBOARD_OF_ROUTE[from]) {
      this.tagPageHeader(tagged, card);
    }

    // New page: tag once it is mounted (the callback resolves before the new snapshot is taken)
    t.updateCallbackDone
      .then(() => {
        this.motion.resetScroll();
        if (kind === 'forward' && DASHBOARD_OF_ROUTE[to]) this.tagPageHeader(tagged, card);
        else if (kind === 'back' && DASHBOARD_OF_ROUTE[from]) this.tagPortalRow(DASHBOARD_OF_ROUTE[from], tagged, card);
      })
      .catch(noop);

    // `ready` fires once the pseudo-elements exist
    t.ready.then(() => this.motion.focusHeading()).catch(noop);

    const cleanup = () => {
      this.motion.entranceDelay = 0;
      tagged.forEach((el) => el.style.removeProperty('view-transition-name'));
      // a newer transition owns the attribute now; only clear our own
      if (id === this.transitionSeq) delete root.dataset['vt'];
    };
    t.finished.then(cleanup, cleanup);
  }

  /** Deepest activated route path of a snapshot ('' for the root). */
  /** The page transition that is playing right now (null when none). */
  private playing: Promise<void> | null = null;

  /**
   * Resolves when no page transition is playing. List-state address updates wait for this, so a new
   * transition never cuts a playing one short.
   */
  whenIdle(): Promise<void> {
    return this.playing ?? Promise.resolve();
  }

  /** True while a list-state (page / search / filter) navigation is running: the fallback curtain stays down. */
  private silentNavigation = false;

  private leaf(snapshot: ActivatedRouteSnapshot): string {
    let node = snapshot;
    while (node.firstChild) node = node.firstChild;
    return node.routeConfig?.path ?? '';
  }

  private kindOf(from: string, to: string): TransitionKind {
    if (from === 'login') return 'auth'; // signing in: opens as a circle from the click
    const a = DEPTH[from];
    const b = DEPTH[to];
    if (a === undefined || b === undefined) return 'forward';
    if (b > a) return 'forward';
    if (b < a) return 'back';
    return 'lateral';
  }

  /** Give the portal row for a dashboard (and its title) their shared names. */
  private tagPortalRow(dashboardId: string, tagged: HTMLElement[], withCard: boolean): void {
    const row = this.doc.querySelector<HTMLElement>(`.dashboard-card[data-dash-id="${dashboardId}"]`);
    if (!row) return;
    this.motion.settle(row);
    if (withCard) this.name(row, SHARED_CARD, tagged);
    this.name(row.querySelector<HTMLElement>('.dash-card-title'), SHARED_TITLE, tagged);
  }

  /** Give a dashboard's page header (and its heading) their shared names. */
  private tagPageHeader(tagged: HTMLElement[], withCard: boolean): void {
    const h1 = this.doc.querySelector<HTMLElement>('main h1.page-title, main h1');
    const header = h1?.closest<HTMLElement>('.app-header, .page-header');
    if (!h1 || !header) return;
    this.motion.settle(header);
    if (withCard) this.name(header, SHARED_CARD, tagged);
    this.name(h1, SHARED_TITLE, tagged);
  }

  private name(el: HTMLElement | null, name: string, tagged: HTMLElement[]): void {
    if (!el) return;
    el.style.setProperty('view-transition-name', name);
    tagged.push(el);
  }

  /** Load intro: the curtain in index.html lifts once the app is up. Call before MotionService.init. */
  intro(): void {
    const el = this.doc.getElementById('intro-curtain');
    if (!el) return;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let seen = false;
    try {
      seen = INTRO_ONCE && sessionStorage.getItem('otm-intro') === '1';
      sessionStorage.setItem('otm-intro', '1');
    } catch {
      /* storage unavailable: just play it */
    }
    if (reduced || seen) {
      el.remove();
      return;
    }
    // reveals wait for the curtain to lift
    // (the intro lasts about 2.6s: the curtain starts lifting at ~1.8s)
    this.motion.entranceDelay = this.profile.lite ? 1.2 : 1.8;
    const mark = el.querySelector('.intro-mark');
    const lines = el.querySelectorAll('.intro-line');
    gsap
      .timeline({
        onComplete: () => {
          el.remove();
          this.motion.entranceDelay = 0;
        },
      })
      .from(mark, { scale: 0.7, opacity: 0, duration: 0.6, ease: 'power3.out' })
      .from(lines, { y: 16, opacity: 0, duration: 0.55, ease: 'power3.out', stagger: 0.12 }, '-=0.3')
      .to(el, { clipPath: 'inset(0 0 100% 0)', duration: 0.8, ease: 'power3.inOut' }, '+=0.35')
      .timeScale(this.profile.lite ? 1.6 : 1);
  }

  /** Fallback wiring. Call from afterNextRender, outside NgZone. */
  init(): void {
    // The transition opens from wherever the user clicked (centre for keyboard navigation)
    const root = this.doc.documentElement;
    this.doc.addEventListener(
      'pointerdown',
      (e: PointerEvent) => {
        root.style.setProperty('--vt-x', `${e.clientX}px`);
        root.style.setProperty('--vt-y', `${e.clientY}px`);
      },
      { capture: true, passive: true },
    );
    this.doc.addEventListener('keydown', () => {
      root.style.removeProperty('--vt-x');
      root.style.removeProperty('--vt-y');
    }, { capture: true, passive: true });

    if (this.supportsViewTransitions) return;

    this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.silentNavigation = isUrlStateNavigation(this.router.currentNavigation()?.extras?.info);
        if (this.silentNavigation || this.firstNavigation || this.motion.prefersReducedMotion) return;
        this.cover();
      } else if (event instanceof NavigationEnd) {
        const wasFirst = this.firstNavigation;
        this.firstNavigation = false;
        if (this.silentNavigation) {
          this.silentNavigation = false;
          return;
        }
        if (wasFirst || this.motion.prefersReducedMotion) return;
        // let the new view mount, then lift the curtain
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            this.motion.onRouteEnter();
            this.uncover();
          }),
        );
      } else if (event instanceof NavigationCancel || event instanceof NavigationError) {
        this.firstNavigation = false;
        this.uncover();
      }
    });
  }

  private ensureCurtain(): HTMLElement {
    if (!this.curtain) {
      const el = this.doc.createElement('div');
      el.className = 'route-curtain';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = BRAND_MARK;
      this.doc.body.appendChild(el);
      this.curtain = el;
    }
    return this.curtain;
  }

  private cover(): void {
    this.zone.runOutsideAngular(() => {
      const el = this.ensureCurtain();
      const mark = el.querySelector('img');
      this.covered = true;
      this.motion.entranceDelay = 0.8;
      gsap.killTweensOf([el, mark]);
      const x = this.doc.documentElement.style.getPropertyValue('--vt-x') || '50%';
      const y = this.doc.documentElement.style.getPropertyValue('--vt-y') || '50%';
      this.coverTween = gsap.fromTo(
        el,
        { clipPath: `circle(0px at ${x} ${y})` },
        { clipPath: `circle(160vmax at ${x} ${y})`, duration: 0.8, ease: 'expo.inOut', overwrite: true },
      );
      gsap.to(mark, { opacity: 1, duration: 0.3, delay: 0.2 });
    });
  }

  private uncover(): void {
    if (!this.covered || !this.curtain) return;
    this.covered = false;
    const el = this.curtain;
    const mark = el.querySelector('img');
    const lift = () =>
      this.zone.runOutsideAngular(() => {
        gsap.killTweensOf([el, mark]);
        gsap.to(mark, { opacity: 0, duration: 0.2 });
        gsap.set(el, { clipPath: 'inset(0% 0 0% 0)' }); // same full cover, now tweenable to the wipe
        gsap.to(el, {
          clipPath: 'inset(0% 0 100% 0)',
          duration: 0.7,
          ease: 'expo.inOut',
          delay: 0.1,
          onComplete: () => {
            gsap.set(el, { clipPath: 'inset(100% 0 0 0)' });
            this.motion.entranceDelay = 0;
          },
        });
      });
    // fast routes resolve before the curtain has closed: finish covering first
    const closing = this.coverTween;
    if (closing?.isActive()) closing.eventCallback('onComplete', lift);
    else lift();
  }
}
