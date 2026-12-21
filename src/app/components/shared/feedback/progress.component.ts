import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Determinate progress meter for "x of y" things (reviewed applicants, claims
 * released, results recorded…). Pass `value` and `max`.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-progress',
  standalone: true,
  template: `
    <div class="pr" [class.done]="percent() === 100" [class.compact]="compact()">
      @if (label()) {
        <div class="pr-head">
          <span class="pr-label">{{ label() }}</span>
          <span class="pr-count">{{ value() }} / {{ max() }} · {{ percent() }}%</span>
        </div>
      }
      <div
        class="pr-track"
        role="progressbar"
        [attr.aria-label]="label() || 'Progress'"
        aria-valuemin="0"
        [attr.aria-valuemax]="max()"
        [attr.aria-valuenow]="value()"
      >
        <div class="pr-fill" [style.width.%]="percent()"></div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .pr-head { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-md); margin-bottom: var(--space-xs); font-size: var(--font-size-compact); }
    .pr-label { font-weight: 600; color: var(--text-slate-700); }
    .pr-count { color: var(--text-muted); font-variant-numeric: tabular-nums; }
    .pr-track { height: 8px; border-radius: var(--radius-full); background: var(--bg-secondary); overflow: hidden; }
    .compact .pr-track { height: 5px; }
    .pr-fill {
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--color-primary-light), var(--color-primary));
      transition: width 0.5s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .done .pr-fill { background: var(--color-primary-accent); }
    @media (prefers-reduced-motion: reduce) { .pr-fill { transition: none; } }
  `]
})
export class ProgressComponent {
  readonly value = input<number>(0);
  readonly max = input<number>(100);
  readonly label = input<string>('');
  readonly compact = input<boolean>(false);
  readonly percent = computed(() => {
    const m = this.max();
    return m > 0 ? Math.min(100, Math.max(0, Math.round((this.value() / m) * 100))) : 0;
  });
}
