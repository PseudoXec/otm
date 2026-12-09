import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';

/**
 * "No internet connection" banner. Appears the moment the browser goes offline, and shows a short
 * "Back online" note when it returns. Rendered once, in the root component.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-offline-banner',
  standalone: true,
  template: `
    @if (state() !== 'hidden') {
      <div class="offline-banner" [class.back]="state() === 'back'" role="status" aria-live="polite">
        @if (state() === 'offline') {
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="1" y1="1" x2="23" y2="23"></line>
            <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
            <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
            <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
            <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
            <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
            <line x1="12" y1="20" x2="12.01" y2="20"></line>
          </svg>
          <span><strong>No internet connection.</strong> Changes can't be saved until you're back online.</span>
        } @else {
          <span><strong>Back online.</strong></span>
        }
      </div>
    }
  `,
  styles: [
    `
      .offline-banner {
        position: fixed;
        inset: 0 0 auto 0;
        z-index: 3000;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.6rem;
        box-sizing: border-box;
        padding: calc(0.55rem + env(safe-area-inset-top, 0px)) 1rem 0.55rem;
        background: #92400e;
        color: #fff;
        font-size: 0.85rem;
        text-align: center;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
      }
      .offline-banner.back {
        background: #047857;
      }
      svg {
        flex-shrink: 0;
      }
    `,
  ],
})
export class OfflineBannerComponent {
  readonly state = signal<'hidden' | 'offline' | 'back'>(
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'hidden',
  );
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    if (typeof window === 'undefined') return;
    const goOffline = () => {
      this.clearTimer();
      this.state.set('offline');
    };
    const goOnline = () => {
      this.clearTimer();
      this.state.set('back');
      this.timer = setTimeout(() => this.state.set('hidden'), 3000);
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      this.clearTimer();
    });
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
