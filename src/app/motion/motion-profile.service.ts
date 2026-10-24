import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/**
 * full : everything (smooth scroll, parallax, masks, blur/dim on the outgoing page, shared-element cards)
 * lite : same core transitions (directional wipes, circle, title morph, section wipes) with the
 *        expensive extras removed - no smooth-scroll loop, no parallax, no pointer effects, no
 *        full-page filters, plain fades instead of clip-path/SplitText entrances, shorter timings
 *
 * The tier is chosen from device hints, then re-checked by measuring real frame times
 * (start-up, and again while the first transitions play). It only ever moves full -> lite.
 *
 * Manual override for testing: add ?motion=lite or ?motion=full to any URL, or set
 * localStorage['otm-motion'] to 'lite' | 'full'.
 */
export type MotionTier = 'full' | 'lite';

/** Median frame time above this (ms) means the device is running below ~36fps */
const SLOW_MEDIAN_MS = 28;
const MAX_PROBES = 3;

@Injectable({ providedIn: 'root' })
export class MotionProfileService {
  private readonly doc = inject(DOCUMENT);
  private tierValue: MotionTier = 'full';
  private pinned = false;
  private probing = false;
  private probes = 0;
  private readonly listeners: Array<() => void> = [];

  get tier(): MotionTier {
    return this.tierValue;
  }

  get lite(): boolean {
    return this.tierValue === 'lite';
  }

  /** Call once, before anything animates. */
  init(): void {
    const forced = this.forcedTier();
    if (forced) {
      this.pinned = true;
      this.apply(forced);
      return;
    }
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    const weak =
      (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) ||
      (nav.hardwareConcurrency !== undefined && nav.hardwareConcurrency <= 4) ||
      nav.connection?.saveData === true ||
      (typeof matchMedia === 'function' && matchMedia('(update: slow)').matches);
    this.apply(weak ? 'lite' : 'full');
  }

  /** Run `cb` if the tier is lowered after start-up (frame-time probe). */
  onDowngrade(cb: () => void): void {
    this.listeners.push(cb);
  }

  /**
   * Sample real frame times for `frames` frames. If the median is slow the tier drops to lite.
   * Safe to call often: it is a no-op when already lite, pinned, probing or after MAX_PROBES.
   */
  probe(frames = 36): void {
    if (this.lite || this.pinned || this.probing || this.probes >= MAX_PROBES) return;
    if (typeof requestAnimationFrame !== 'function' || this.doc.hidden) return;
    this.probing = true;
    this.probes++;
    const deltas: number[] = [];
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      // a stalled tab (background, devtools pause) isn't evidence about the device
      if (dt > 250 || this.doc.hidden) {
        this.probing = false;
        this.probes--;
        return;
      }
      deltas.push(dt);
      if (deltas.length < frames) {
        requestAnimationFrame(step);
        return;
      }
      this.probing = false;
      const sorted = deltas.slice(3).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      if (median > SLOW_MEDIAN_MS) this.downgrade();
    };
    requestAnimationFrame(step);
  }

  private downgrade(): void {
    if (this.lite) return;
    this.apply('lite');
    this.listeners.forEach((cb) => cb());
  }

  private apply(tier: MotionTier): void {
    this.tierValue = tier;
    this.doc.documentElement.dataset['motion'] = tier;
  }

  private forcedTier(): MotionTier | null {
    const valid = (v: string | null): v is MotionTier => v === 'lite' || v === 'full';
    try {
      const q = new URLSearchParams(location.search).get('motion');
      if (valid(q)) return q;
    } catch {
      /* no location */
    }
    try {
      const s = localStorage.getItem('otm-motion');
      if (valid(s)) return s;
    } catch {
      /* storage unavailable */
    }
    return null;
  }
}
