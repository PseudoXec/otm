import { BusyDirective } from './busy.directive';
import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { ConfirmService } from '../../../services/confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  host: { '(document:keydown.escape)': 'confirm.cancel()' },
  template: `
    @if (confirm.current(); as c) {
      <div class="cd-backdrop" (click)="onBackdrop($event)">
        <div
          class="cd-dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cd-title"
          aria-describedby="cd-message"
        >
          <div class="cd-icon" [class.danger]="c.tone === 'danger'" aria-hidden="true">
            @if (c.tone === 'danger') {
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            } @else {
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4.5M12 16v.01"/></svg>
            }
          </div>
          <h2 id="cd-title" class="cd-title">{{ c.title }}</h2>
          <p id="cd-message" class="cd-message">{{ c.message }}</p>
          @if (c.detail) { <p class="cd-detail">{{ c.detail }}</p> }
          <div class="cd-actions">
            <button #cancelBtn type="button" class="btn-secondary" [disabled]="confirm.working()" (click)="confirm.cancel()">
              {{ c.cancelText || 'Cancel' }}
            </button>
            <button
              type="button"
              [class]="c.tone === 'danger' ? 'btn-danger' : 'btn-primary'"
              [appBusy]="confirm.working()"
              [disabled]="confirm.working()"
              (click)="confirm.accept()"
            >
              {{ c.confirmText || 'Confirm' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .cd-backdrop {
      position: fixed;
      inset: 0;
      z-index: 100000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(4px);
      animation: cd-fade 0.16s ease-out;
    }
    .cd-dialog {
      width: 100%;
      max-width: 420px;
      padding: 1.75rem 1.75rem 1.4rem;
      text-align: center;
      background: var(--bg-card, #fff);
      border: 1px solid var(--border-slate, #e2e8f0);
      border-radius: var(--radius-lg, 16px);
      box-shadow: var(--shadow-2xl, 0 25px 50px -12px rgba(0,0,0,.25));
      animation: cd-pop 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .cd-icon {
      width: 52px;
      height: 52px;
      margin: 0 auto 0.9rem;
      border-radius: 50%;
      display: grid;
      place-items: center;
      color: var(--color-primary, #00796b);
      background: var(--color-primary-soft, #e6f7f3);
      &.danger { color: var(--color-danger, #dc2626); background: var(--color-danger-bg, #fee2e2); }
    }
    .cd-title { font-size: 1.15rem; font-weight: 700; color: var(--text-slate-900, #0f172a); }
    .cd-message { margin-top: 0.5rem; font-size: 0.925rem; line-height: 1.5; color: var(--text-slate-700, #334155); }
    .cd-detail { margin-top: 0.35rem; font-size: 0.8rem; color: var(--text-muted, #6b7280); }
    .cd-actions { margin-top: 1.4rem; display: flex; gap: 0.7rem; justify-content: center; }
    .cd-actions button {
      min-width: 120px;
      padding: 0.6rem 1.1rem;
      border-radius: var(--radius-md, 10px);
      font-size: 0.875rem;
      font-weight: 600;
      border: 1px solid transparent;
      transition: background-color 0.15s, opacity 0.15s;
      &:disabled { opacity: 0.6; cursor: not-allowed; }
    }
    .btn-secondary { color: var(--text-slate-700, #334155); background: var(--bg-card, #fff); border-color: var(--border-slate-medium, #cbd5e1); &:hover:not(:disabled) { background: var(--bg-hover, #f1f5f9); } }
    .btn-primary { color: #fff; background: var(--color-primary, #00796b); &:hover:not(:disabled) { background: var(--color-primary-dark, #004d40); } }
    .btn-danger { color: #fff; background: var(--color-danger, #dc2626); &:hover:not(:disabled) { background: var(--color-danger-dark, #b91c1c); } }
    @keyframes cd-fade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes cd-pop {
      from { opacity: 0; transform: translateY(14px) scale(0.97); }
      to   { opacity: 1; transform: none; }
    }
    @media (prefers-reduced-motion: reduce) {
      .cd-backdrop, .cd-dialog { animation: none; }
    }
  `],
  imports: [BusyDirective]
})
export class ConfirmDialogComponent {
  readonly confirm = inject(ConfirmService);
  private readonly cancelBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelBtn');

  constructor() {
    // Land focus on the safe option each time a dialog opens.
    effect(() => {
      const btn = this.cancelBtn();
      if (btn) queueMicrotask(() => btn.nativeElement.focus());
    });
  }

  onBackdrop(e: MouseEvent): void {
    if (e.target === e.currentTarget) this.confirm.cancel();
  }
}
