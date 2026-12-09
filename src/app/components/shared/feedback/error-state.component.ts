import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** "Couldn't load this" panel with a Retry button. Emits `retry` when pressed. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-error-state',
  standalone: true,
  template: `
    <div class="er" role="alert">
      <span class="er-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17v.01"/></svg>
      </span>
      <h3 class="er-title">{{ title() }}</h3>
      <p class="er-desc">{{ message() }}</p>
      <button type="button" class="er-retry" [disabled]="retrying()" (click)="retry.emit()">
        <span [class.spin]="retrying()">↻</span> {{ retrying() ? 'Retrying…' : 'Try again' }}
      </button>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .er { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 2.25rem var(--space-xl); }
    .er-icon { width: 56px; height: 56px; border-radius: var(--radius-circle); display: grid; place-items: center; margin-bottom: 0.85rem; color: var(--color-danger); background: var(--color-danger-bg); }
    .er-title { font-size: var(--font-size-lg); font-weight: 700; color: var(--text-slate-900); }
    .er-desc { margin-top: 0.3rem; max-width: 42ch; font-size: var(--font-size-subhead); line-height: 1.5; color: var(--text-muted); }
    .er-retry {
      margin-top: var(--space-lg); padding: var(--space-sm) 1.1rem; border-radius: var(--radius-md, 10px); font-size: var(--font-size-subhead); font-weight: 600;
      color: var(--text-slate-700); background: var(--bg-card); border: 1px solid var(--border-slate-medium);
      &:hover:not(:disabled) { background: var(--bg-hover); border-color: var(--color-primary); color: var(--color-primary-dark); }
      &:active:not(:disabled) { transform: scale(0.97); }
      &:disabled { opacity: 0.6; cursor: progress; }
    }
    .spin { display: inline-block; animation: er-spin 0.8s linear infinite; }
    @keyframes er-spin { to { transform: rotate(360deg); } }
  `]
})
export class ErrorStateComponent {
  readonly title = input<string>("Couldn't load this");
  readonly message = input<string>('Something went wrong. Check your connection and try again.');
  readonly retrying = input<boolean>(false);
  readonly retry = output<void>();
}
