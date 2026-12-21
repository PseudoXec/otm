import { Injectable } from '@angular/core';

/**
 * On phones the on-screen keyboard covers the bottom of the screen. Browsers usually scroll the focused
 * field into view by themselves, but not reliably inside a modal or a scrolling panel, and not when the
 * keyboard opens (or the screen turns) while a field is already focused. This keeps the field you are
 * typing in visible. Touch devices only: on a desktop it does nothing.
 *
 * (Layout side: the viewport tag uses `interactive-widget=resizes-content` and tall panels use `dvh`, so
 * they shrink to the visible area when the keyboard opens.)
 */
@Injectable({ providedIn: 'root' })
export class KeyboardService {
  private started = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  init(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    const touch = () => window.matchMedia('(pointer: coarse)').matches;
    const reveal = () => {
      if (!touch()) return;
      const el = document.activeElement;
      if (!(el instanceof HTMLElement) || !el.matches('input, textarea, select, [contenteditable="true"]')) return;
      if (el.matches('input[type="checkbox"], input[type="radio"], input[type="file"], input[type="hidden"]')) return;
      const r = el.getBoundingClientRect();
      const visible = window.visualViewport?.height ?? window.innerHeight;
      const margin = 24;
      if (r.top >= margin && r.bottom <= visible - margin) return; // already comfortably in view
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };
    const later = () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(reveal, 300); // let the keyboard finish sliding up
    };
    document.addEventListener('focusin', later);
    window.visualViewport?.addEventListener('resize', later);
  }
}
