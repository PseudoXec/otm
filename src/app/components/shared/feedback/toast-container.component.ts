import { Component, inject } from '@angular/core';
import { ToastService } from '../../../services/toast.service';

@Component({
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
      position: fixed;
      top: 1rem;
      right: 1rem;
      z-index: 100001;
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
      width: min(380px, calc(100vw - 2rem));
      pointer-events: none;
    }
    .toast {
      --accent: #1f2937;
      --tint: #f8fafc;
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 0.7rem;
      padding: 0.8rem 0.9rem 0.9rem 0.8rem;
      border-radius: 12px;
      background: var(--bg-card, #fff);
      border: 1px solid var(--border-slate, #e2e8f0);
      border-left: 4px solid var(--accent);
      box-shadow: 0 14px 32px -10px rgba(15, 23, 42, 0.28);
      overflow: hidden;
      pointer-events: auto;
      animation: toast-in 0.26s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .toast.success { --accent: var(--color-primary, #00796b); --tint: var(--color-primary-soft, #e6f7f3); }
    .toast.error   { --accent: var(--color-danger, #dc2626);  --tint: var(--color-danger-subtle, #fef2f2); }
    .toast.warning { --accent: #d97706; --tint: #fffbeb; }
    .toast.info    { --accent: var(--color-info-blue, #2563eb); --tint: var(--color-info-light, #eff6ff); }

    .toast-icon {
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: 50%;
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
      font-size: 0.875rem;
      line-height: 1.4;
      color: var(--text-slate-700, #334155);
      overflow-wrap: anywhere;
    }
    .toast-text strong { color: var(--text-slate-900, #0f172a); font-weight: 700; }
    .toast-close {
      flex: none;
      width: 24px;
      height: 24px;
      border-radius: 6px;
      font-size: 0.75rem;
      color: var(--text-light, #9ca3af);
      &:hover { background: var(--bg-hover, #f1f5f9); color: var(--text-slate-800, #1e293b); }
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
      from { opacity: 0; transform: translateX(24px) scale(0.97); }
      to   { opacity: 1; transform: none; }
    }
    @keyframes toast-timer { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    @media (max-width: 520px) {
      .toast-region { top: 0.5rem; right: 0.5rem; width: calc(100vw - 1rem); }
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
