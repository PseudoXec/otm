import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../../services/toast.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div class="toast-region" aria-live="polite" aria-atomic="false">
      @for (t of toastService.toasts(); track t.id) {
        <div
          class="toast"
          [class]="'toast ' + t.kind"
          [attr.role]="t.kind === 'error' ? 'alert' : 'status'"
          (mouseenter)="paused = t.id"
          (mouseleave)="paused = null"
        >
          <span class="toast-icon" aria-hidden="true">
            @switch (t.kind) {
              @case ('success') {
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
              }
              @case ('error') {
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>
              }
              @case ('warning') {
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17v.01"/></svg>
              }
              @default {
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/></svg>
              }
            }
          </span>
          <div class="toast-text">
            @if (t.title) { <strong>{{ t.title }}</strong> }
            <span>{{ t.message }}</span>
          </div>
          <button type="button" class="toast-close" aria-label="Dismiss notification" (click)="toastService.dismiss(t.id)">✕</button>
          @if (t.duration > 0) {
            @for (r of [t.repeat]; track r) {
              <span class="toast-timer" [class.paused]="paused === t.id" [style.animation-duration.ms]="t.duration" (animationend)="toastService.dismiss(t.id)"></span>
            }
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: contents; }
    .toast-region {
      /* bottom-left, and click-through: the header, Sign Out and page controls stay reachable */
      position: fixed;
      left: 1rem;
      bottom: max(1rem, env(safe-area-inset-bottom, 0px));
      z-index: 100001;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
      width: min(380px, calc(100vw - 2rem));
      pointer-events: none;
    }
    .toast {
      --accent: var(--text-main);
      --tint: var(--bg-muted);
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 0.7rem;
      padding: 0.8rem 0.9rem 0.9rem 0.8rem;
      border-radius: var(--radius-xl);
      background: var(--bg-card);
      border: 1px solid var(--border-slate);
      border-left: 4px solid var(--accent);
      box-shadow: 0 14px 32px -10px rgba(15, 23, 42, 0.28);
      overflow: hidden;
      pointer-events: none;
      animation: toast-in 0.26s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .toast.success { --accent: var(--color-primary); --tint: var(--color-primary-soft); }
    .toast.error   { --accent: var(--color-danger);  --tint: var(--color-danger-subtle); }
    .toast.warning { --accent: var(--status-warning-text); --tint: var(--status-warning-warm); }
    .toast.info    { --accent: var(--color-info-blue); --tint: var(--color-info-light); }

    .toast-icon {
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: var(--radius-circle);
      display: grid;
      place-items: center;
      color: var(--accent);
      background: var(--tint);
    }
    .toast-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
      padding-top: 0.2rem;
      font-size: var(--font-size-base);
      line-height: 1.4;
      color: var(--text-slate-700);
      overflow-wrap: anywhere;
    }
    .toast-text strong { color: var(--text-slate-900); font-weight: 700; }
    .toast-close {
      flex: none;
      width: 24px;
      height: 24px;
      border-radius: var(--radius-sm);
      font-size: var(--font-size-xs);
      pointer-events: auto;
      color: var(--text-light);
      &:hover { background: var(--bg-hover); color: var(--text-slate-800); }
    }
    .toast-timer {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 3px;
      background: var(--accent);
      opacity: 0.55;
      transform-origin: left center;
      animation: toast-timer linear forwards;
      &.paused { animation-play-state: paused; }
    }
    @keyframes toast-in {
      from { opacity: 0; transform: translateX(-24px) scale(0.97); }
      to   { opacity: 1; transform: none; }
    }
    @keyframes toast-timer { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    @media (max-width: 600px) {
      .toast-region { left: 0.5rem; bottom: max(0.5rem, env(safe-area-inset-bottom, 0px)); width: calc(100vw - 1rem); }
    }
    @media (prefers-reduced-motion: reduce) {
      .toast { animation: none; }
    }
  `]
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
  paused: number | null = null;
}
