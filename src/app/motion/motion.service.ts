import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { MotionProfileService } from './motion-profile.service';

/**
 * Motion layer for the whole app: smooth scroll (Lenis), scroll-triggered
 * entrance choreography (GSAP + ScrollTrigger).
 *
 * Nothing here changes component structure. Elements are discovered by
 * selector and animated in place; a MutationObserver picks up views that
 * render later (route changes, *ngIf, section tabs).
 *
 * Rules the whole file follows:
 *  - runs outside NgZone, created from afterNextRender (see App)
 *  - animates transform / opacity / clip-path only
 *  - content is never hidden by CSS; hidden start states are set by GSAP and
 *    a safety timer reveals anything still hidden, so a failure can't blank UI
 *  - prefers-reduced-motion: no Lenis, no hidden states, no transitions
 */

const SEL = {
  /** Static copy: split into masked lines (DOM is replaced, so only for text that never changes) */
  lines: '.reveal-lines',
  /** Bound titles: wiped in place, no DOM mutation, safe with Angular interpolation */
  title: 'h1:not(.reveal-lines)',
  small: '.eyebrow, .page-subtitle, .hero-subtitle, .auth-subtitle, .panel-subtitle, .reveal-up',
  rule: '.ledger-rule',
  media: '.reveal-media',
  blocks:
    'app-stat-card, .kpi-card, .dashboard-card, .card-panel, .sch-card-panel, .table-card, ' +
    '.meap-table-container, .reg-card, .summary-card, .toolbar-container, .access-state-card, ' +
    '.page-header, .reveal-block',
  rows: '.meap-table tbody tr',
  /** Portal ledger rows: revealed through a curtain mask instead of a plain fade */
  ledger: '.dashboard-card',
  /** Cards that open from the centre through an expanding mask */
  maskOpen: '.auth-card',
  /** Scroll parallax layers: data-parallax="0.15" (drift) and data-parallax-scale="0.1" (zoom) */
  parallax: '[data-parallax]',
} as const;

const IN_MODAL = '[role="dialog"], .modal-panel, .custom-modal-dialog, .modal-backdrop, .custom-modal-backdrop';

@Injectable({ providedIn: 'root' })
export class MotionService {
  private readonly doc = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly profile = inject(MotionProfileService);

  /** Seconds to wait before entrances start (set while a route transition is playing) */
  entranceDelay = 0;

  private lenis?: Lenis;
  private tick?: (time: number) => void;
  private observer?: MutationObserver;
  private mql?: MediaQueryList;
  private reduced = false;
  private started = false;
  private readonly seen = new WeakSet<Element>();
  private readonly hidden = new Set<Element>();
  private progressBar?: HTMLElement;
  private progressObserver?: ResizeObserver;
  private layoutObserver?: ResizeObserver;
  private readonly parallaxTweens = new Map<Element, gsap.core.Tween>();
  private refreshCall?: gsap.core.Tween;
  private scanFrame = 0;

  get prefersReducedMotion(): boolean {
    return this.reduced;
  }

  /** Call from afterNextRender, inside runOutsideAngular. */
  init(root: HTMLElement): void {
    if (this.started || typeof matchMedia !== 'function') return;
    this.started = true;

    gsap.registerPlugin(ScrollTrigger, SplitText);

    this.mql = matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = this.mql.matches;
    this.mql.addEventListener('change', this.onPreferenceChange);

    if (!this.reduced && !this.lite) this.enableDesktopExtras();
    this.profile.onDowngrade(() => this.enterLite());

    // Mutations come in bursts (a table renders hundreds of nodes): scan once per frame, not per mutation
    this.observer = new MutationObserver(() => {
      if (this.scanFrame) return;
      this.scanFrame = requestAnimationFrame(() => {
        this.scanFrame = 0;
        this.scan();
        this.scheduleRefresh();
      });
    });
    this.observer.observe(root, { childList: true, subtree: true });
    // skeletons -> real data change the page height after the triggers were measured:
    // re-measure whenever the layout settles so panels already on screen reveal at once
    if (typeof ResizeObserver === 'function') {
      this.layoutObserver = new ResizeObserver(() => this.scheduleRefresh());
      this.layoutObserver.observe(root);
    }


    this.scan();
    this.destroyRef.onDestroy(() => this.destroy());
  }

  /** True when the device can't comfortably run the full effect set. */
  get lite(): boolean {
    return this.profile.lite;
  }

  /** Lenis loop + progress bar: pointless on touch screens (no smooth-wheel there) and costly on weak devices. */
  private enableDesktopExtras(): void {
    if (typeof matchMedia === 'function' && !matchMedia('(pointer: fine)').matches) return;
    this.startSmoothScroll();
    this.createProgressBar();
  }

  /** Switch off the heavy extras while the app is running (frame-time probe found a slow device). */
  private enterLite(): void {
    this.stopSmoothScroll();
    this.parallaxTweens.forEach((tw, el) => {
      tw.scrollTrigger?.kill();
      tw.kill();
      gsap.set(el, { clearProps: 'transform' });
    });
    this.parallaxTweens.clear();
    this.progressObserver?.disconnect();
    this.progressBar?.remove();
    this.progressBar = undefined;
  }

  /** Reset scroll, move focus to the page heading and re-measure triggers. */
  onRouteEnter(): void {
    this.resetScroll();
    this.focusHeading();
    if (this.started) ScrollTrigger.refresh();
  }

  /** New pages always open at the top (call before the view-transition snapshot of the new page). */
  resetScroll(): void {
    if (this.lenis) this.lenis.scrollTo(0, { immediate: true, force: true });
    else this.doc.defaultView?.scrollTo(0, 0);
  }

  /** Move focus to the page heading so route changes are announced and keyboard users start at the top. */
  focusHeading(): void {
    const h1 = this.doc.querySelector<HTMLElement>('main h1, h1');
    if (h1) {
      if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
      h1.focus({ preventScroll: true });
    }
  }

  /**
   * Take an element out of the entrance choreography and show it as-is. Used for
   * shared-element transitions, where the browser needs the real, fully visible
   * element to morph into.
   */
  settle(el: Element): void {
    const nodes = [el, ...Array.from(el.querySelectorAll('*'))];
    gsap.killTweensOf(nodes);
    gsap.set(nodes, { clearProps: 'transform,opacity,clipPath' });
    nodes.forEach((n) => {
      this.seen.add(n);
      this.hidden.delete(n);
    });
  }

  // ---------------------------------------------------------------- scroll

  private startSmoothScroll(): void {
    if (this.lenis) return;
    this.lenis = new Lenis({
      lerp: 0.1,
      smoothWheel: true,
      // pages whose content scrolls inside a container (dashboard .main-content, panels) keep native wheel scrolling
      allowNestedScroll: true,
      // keep native scrolling inside modals, tables and form controls
      prevent: (node: HTMLElement) =>
        !!node.closest?.(`[data-lenis-prevent], ${IN_MODAL}, textarea, select, .meap-table-container, .table-responsive`),
    });
    this.lenis.on('scroll', ScrollTrigger.update);
    this.tick = (time: number) => this.lenis?.raf(time * 1000);
    gsap.ticker.add(this.tick);
    gsap.ticker.lagSmoothing(0);
  }

  private stopSmoothScroll(): void {
    if (this.tick) gsap.ticker.remove(this.tick);
    this.lenis?.destroy();
    this.lenis = undefined;
    this.tick = undefined;
  }

  // ------------------------------------------------------------ choreography

  /** Find new, un-animated elements and give each a hidden start state + entrance. */
  /** Debounced ScrollTrigger.refresh so scroll-revealed blocks never wait on stale measurements. */
  private scheduleRefresh(): void {
    if (this.reduced) return;
    this.refreshCall?.kill();
    this.refreshCall = gsap.delayedCall(0.12, () => ScrollTrigger.refresh());
  }

  private scan(): void {
    if (this.reduced) return;
    // drop triggers whose element left the DOM (route changes)
    ScrollTrigger.getAll().forEach((t) => {
      const el = t.trigger as Element | undefined;
      if (el && !el.isConnected) t.kill();
    });
    this.parallaxTweens.forEach((tween, el) => {
      if (el.isConnected) return;
      tween.scrollTrigger?.kill();
      tween.kill();
      this.parallaxTweens.delete(el);
    });
    const fresh = (selector: string): HTMLElement[] =>
      Array.from(this.doc.querySelectorAll<HTMLElement>(selector)).filter(
        (el) => !this.seen.has(el) && !el.closest(IN_MODAL),
      );
    const claim = (els: HTMLElement[]) => els.forEach((el) => this.seen.add(el));
    const delay = this.entranceDelay;
    const lite = this.lite;
    const rise = (y: number) => [{ opacity: 0, y }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }] as const;

    // Static copy -> masked lines (lite: one plain rise, no text splitting)
    const lines = fresh(SEL.lines);
    claim(lines);
    if (lite) this.entrance(lines, ...rise(16), delay, 0.05);
    else lines.forEach((el) => this.splitLines(el, delay));

    // Titles: clip wipe + rise (lite: opacity + rise, no clip-path)
    const titles = fresh(SEL.title);
    claim(titles);
    if (lite) this.entrance(titles, ...rise(16), delay, 0.04);
    else this.entrance(titles, { clipPath: 'inset(0 0 100% 0)', y: 28 }, { clipPath: 'inset(0 0 0% 0)', y: 0, duration: 1, ease: 'expo.out' }, delay, 0.05);

    // Eyebrows / subtitles
    const small = fresh(SEL.small);
    claim(small);
    this.entrance(small, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8, ease: 'expo.out' }, delay + 0.12, 0.06);

    // Ledger rule draws left -> right
    const rules = fresh(SEL.rule);
    claim(rules);
    this.entrance(rules, { scaleX: 0 }, { scaleX: 1, duration: 1.1, ease: 'expo.inOut' }, delay + 0.2, 0);

    // Media: clip-path reveal with a settling zoom
    const media = fresh(SEL.media);
    claim(media);
    if (lite) this.entrance(media, ...rise(0), delay, 0.04);
    else media.forEach((el) => this.revealMedia(el, delay));

    // Cards, panels, tables: scroll-triggered, batched so siblings stagger
    // A block nested inside another block (e.g. the table inside its panel) rides along with its parent
    // instead of waiting on its own scroll trigger, so it is never hidden while the panel is visible.
    const blocks = fresh(SEL.blocks).filter((el) => !el.parentElement?.closest(SEL.blocks));
    claim(blocks);
    const ledger = blocks.filter((el) => el.matches(SEL.ledger));
    this.batchOnScroll(
      blocks.filter((el) => !ledger.includes(el)),
      delay + 0.1,
    );
    if (lite) this.batchOnScroll(ledger, delay + 0.1);
    else this.revealLedger(ledger, delay + 0.15);

    // Login card opens from the centre through an expanding mask
    const masks = fresh(SEL.maskOpen);
    claim(masks);
    if (lite) this.entrance(masks, ...rise(18), delay + 0.05, 0);
    else masks.forEach((el) => this.openMask(el, delay + 0.1));

    // Scroll-linked depth layers (lite: layers stay static)
    const layers = fresh(SEL.parallax);
    claim(layers);
    if (!lite) this.setupParallax(layers);

    // First rows of a table
    const rows = fresh(SEL.rows).slice(0, lite ? 6 : 10);
    claim(rows);
    this.entrance(rows, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.6, ease: 'expo.out' }, delay + 0.25, 0.035);
  }

  private entrance(
    els: HTMLElement[],
    from: gsap.TweenVars,
    to: gsap.TweenVars,
    delay: number,
    stagger: number,
  ): void {
    if (!els.length) return;
    this.hide(els, from);
    gsap.to(els, {
      ...to,
      delay,
      stagger,
      clearProps: 'transform,opacity,clipPath',
      onComplete: () => els.forEach((el) => this.hidden.delete(el)),
    });
  }

  /** Nearest ancestor that really scrolls (the dashboard's .main-content on desktop); null = the window. */
  private scrollerOf(el: HTMLElement): HTMLElement | null {
    const view = this.doc.defaultView;
    for (let p = el.parentElement; p && p !== this.doc.body && p !== this.doc.documentElement; p = p.parentElement) {
      const oy = view?.getComputedStyle(p).overflowY;
      if (oy === 'auto' || oy === 'scroll') return p;
    }
    return null;
  }

  private batchOnScroll(els: HTMLElement[], delay: number): void {
    if (!els.length) return;
    const lite = this.lite;
    this.hide(els, lite ? { opacity: 0, y: 20 } : { opacity: 0, y: 48, scale: 0.985 });
    // ScrollTrigger watches the window by default. Where the page scrolls inside a container, panels below the
    // fold would never "enter" the window viewport and sat hidden until the safety timer. Batch per scroller.
    const groups = new Map<HTMLElement | null, HTMLElement[]>();
    els.forEach((el) => {
      const sc = this.scrollerOf(el);
      groups.set(sc, [...(groups.get(sc) ?? []), el]);
    });
    groups.forEach((group, scroller) => {
      ScrollTrigger.batch(group, {
        ...(scroller ? { scroller } : {}),
        start: 'top 92%',
        once: true,
        onEnter: (all) => {
          // elements settled for a shared-element transition are already visible
          const batch = all.filter((el) => this.hidden.has(el));
          if (!batch.length) return;
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: lite ? 0.55 : 0.8,
            ease: lite ? 'power3.out' : 'expo.out',
            delay,
            stagger: lite ? 0.05 : 0.08,
            clearProps: 'transform,opacity',
            onComplete: () => batch.forEach((el) => this.hidden.delete(el)),
          });
        },
      });
    });
  }

  private revealLedger(rows: HTMLElement[], delay: number): void {
    if (!rows.length) return;
    const kids = rows.flatMap((row) => Array.from(row.children) as HTMLElement[]);
    this.hide(rows, { clipPath: 'inset(0 100% 0 0)' });
    this.hide(kids, { opacity: 0, x: -22 });
    ScrollTrigger.batch(rows, {
      start: 'top 94%',
      once: true,
      onEnter: (all) => {
        const batch = all.filter((el) => this.hidden.has(el));
        if (!batch.length) return;
        const content = batch.flatMap((row) => Array.from(row.children) as HTMLElement[]);
        gsap
          .timeline({ delay })
          .to(batch, {
            clipPath: 'inset(0 0% 0 0)',
            duration: 1.15,
            ease: 'expo.inOut',
            stagger: 0.12,
            clearProps: 'clipPath',
            onComplete: () => batch.forEach((el) => this.hidden.delete(el)),
          })
          .to(
            content,
            {
              opacity: 1,
              x: 0,
              duration: 0.9,
              ease: 'expo.out',
              stagger: 0.04,
              clearProps: 'transform,opacity',
              onComplete: () => content.forEach((el) => this.hidden.delete(el)),
            },
            0.3,
          );
      },
    });
  }

  /** Expanding rounded mask from the centre; the card's own content follows with a short stagger. */
  private openMask(el: HTMLElement, delay: number): void {
    const radius = getComputedStyle(el).borderRadius || '0px';
    const parts = Array.from(el.children) as HTMLElement[];
    this.hide([el], { clipPath: `inset(46% 42% 46% 42% round ${radius})` });
    this.hide(parts, { opacity: 0, y: 14 });
    gsap
      .timeline({ delay })
      .to(el, {
        clipPath: `inset(0% 0% 0% 0% round ${radius})`,
        duration: 1.1,
        ease: 'expo.inOut',
        clearProps: 'clipPath',
        onComplete: () => {
          this.hidden.delete(el);
        },
      })
      .to(
        parts,
        {
          opacity: 1,
          y: 0,
          duration: 0.8,
          ease: 'expo.out',
          stagger: 0.06,
          clearProps: 'transform,opacity',
          onComplete: () => parts.forEach((p) => this.hidden.delete(p)),
        },
        0.35,
      );
  }

  /**
   * Scroll parallax: transform-only drift (and optional zoom) driven by page scroll.
   * Positive speed lags behind the content (background feel), negative runs ahead.
   * The tween starts at rest and is capped to the first 1200px of scroll.
   */
  private setupParallax(els: HTMLElement[]): void {
    els.forEach((el) => {
      const speed = parseFloat(el.dataset['parallax'] ?? '0.1') || 0;
      const zoom = parseFloat(el.dataset['parallaxScale'] ?? '0') || 0;
      const range = () => Math.max(1, Math.min(ScrollTrigger.maxScroll(window), 1200));
      const tween = gsap.fromTo(
        el,
        { y: 0, scale: 1 },
        {
          y: () => speed * range(),
          scale: 1 + zoom,
          ease: 'none',
          transformOrigin: '50% 50%',
          scrollTrigger: { start: 0, end: () => `+=${range()}`, scrub: 0.6, invalidateOnRefresh: true },
        },
      );
      this.parallaxTweens.set(el, tween);
    });
  }

  private splitLines(el: HTMLElement, delay: number): void {
    const fontsReady = this.doc.fonts?.ready ?? Promise.resolve();
    this.hidden.add(el);
    fontsReady.then(() => {
      SplitText.create(el, {
        type: 'lines',
        mask: 'lines',
        linesClass: 'reveal-line',
        autoSplit: true,
        aria: 'auto',
        onSplit: (self) =>
          gsap.from(self.lines, {
            yPercent: 110,
            duration: 1.1,
            ease: 'expo.out',
            delay,
            stagger: 0.09,
            onComplete: () => {
            this.hidden.delete(el);
          },
          }),
      });
    });
  }

  private revealMedia(el: HTMLElement, delay: number): void {
    const img = el.querySelector<HTMLElement>('img, svg, .reveal-media-inner');
    this.hide([el], { clipPath: 'inset(100% 0 0 0)' });
    gsap.to(el, {
      clipPath: 'inset(0% 0 0 0)',
      duration: 1.2,
      ease: 'expo.inOut',
      delay: delay + 0.1,
      clearProps: 'clipPath',
      onComplete: () => {
            this.hidden.delete(el);
          },
    });
    if (img) gsap.fromTo(img, { scale: 1.3 }, { scale: 1, duration: 1.6, ease: 'expo.out', delay: delay + 0.1, clearProps: 'transform' });
  }

  /** Apply the hidden start state and arm a safety net that always un-hides. */
  private hide(els: HTMLElement[], from: gsap.TweenVars): void {
    gsap.set(els, from);
    els.forEach((el) => this.hidden.add(el));
    gsap.delayedCall(6 + this.entranceDelay, () => {
      const stuck = els.filter((el) => this.hidden.has(el) && el.isConnected);
      if (stuck.length) gsap.set(stuck, { clearProps: 'transform,opacity,clipPath' });
      stuck.forEach((el) => this.hidden.delete(el));
    });
  }

  private createProgressBar(): void {
    if (this.progressBar) return;
    const bar = this.doc.createElement('div');
    bar.className = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    this.doc.body.appendChild(bar);
    this.progressBar = bar;
    gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.25 } });
    // only show it on pages that actually scroll
    const sync = () => {
      const scrollable = this.doc.documentElement.scrollHeight - window.innerHeight > 8;
      bar.classList.toggle('is-scrollable', scrollable);
      // late-rendered content changes the scroll range the parallax layers are mapped to
      if (this.parallaxTweens.size) {
        this.refreshCall?.kill();
        this.refreshCall = gsap.delayedCall(0.25, () => ScrollTrigger.refresh());
      }
    };
    ScrollTrigger.addEventListener('refresh', sync);
    // content renders after startup (routes, data): re-check whenever the page height changes
    if (typeof ResizeObserver === 'function') {
      this.progressObserver = new ResizeObserver(sync);
      this.progressObserver.observe(this.doc.body);
    }
    sync();
  }

  // ---------------------------------------------------------------- lifecycle

  private readonly onPreferenceChange = (e: MediaQueryListEvent): void => {
    this.reduced = e.matches;
    if (this.reduced) {
      this.stopSmoothScroll();
      ScrollTrigger.getAll().forEach((t) => t.kill());
      this.parallaxTweens.forEach((tw, el) => {
        tw.kill();
        gsap.set(el, { clearProps: 'transform' });
      });
      this.parallaxTweens.clear();
      gsap.globalTimeline.clear();
      const stuck = Array.from(this.hidden);
      gsap.set(stuck, { clearProps: 'transform,opacity,clipPath' });
      this.hidden.clear();
    } else if (!this.lite) {
      this.enableDesktopExtras();
    }
  };

  private destroy(): void {
    this.observer?.disconnect();
    if (this.scanFrame) cancelAnimationFrame(this.scanFrame);
    this.mql?.removeEventListener('change', this.onPreferenceChange);
    this.stopSmoothScroll();
    ScrollTrigger.getAll().forEach((t) => t.kill());
    this.progressObserver?.disconnect();
    this.layoutObserver?.disconnect();
    this.refreshCall?.kill();
    this.parallaxTweens.clear();
    this.progressBar?.remove();
  }
}
