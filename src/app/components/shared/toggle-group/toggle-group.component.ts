import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

export interface ToggleOption {
  label: string;
  value: string;
  variant?: 'primary' | 'danger' | 'success';
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-toggle-group',
  standalone: true,
  imports: [],
  template: `
    <div class="toggle-group" [attr.aria-label]="ariaLabel">
      @for (opt of options; track opt) {
        <button
          type="button"
          class="toggle-btn"
          [class.active]="value === opt.value"
          [class.variant-danger]="opt.variant === 'danger'"
          [class.variant-success]="opt.variant === 'success'"
          (click)="select(opt.value)"
        >
          {{ opt.label }}
        </button>
      }
    </div>
  `,
  styles: [
    `
      .toggle-group {
        display: inline-flex;
        border: 1px solid var(--border-medium);
        border-radius: var(--radius-sm);
        overflow: hidden;
        background: var(--bg-card);
      }

      .toggle-btn {
        padding: var(--space-xs) var(--space-md);
        flex: 1 1 auto;
        white-space: nowrap;
        min-height: 40px;
        font-size: var(--font-size-compact);
        font-weight: var(--font-weight-semibold);
        color: var(--text-gray-600);
        background: var(--bg-card);
        border: none;
        cursor: pointer;
        transition: var(--transition-ui);

        &:not(:last-child) {
          border-right: 1px solid var(--border-medium);
        }

        &:hover:not(.active) {
          background-color: var(--bg-hover);
          color: var(--text-slate-800);
        }

        &.active {
          background-color: var(--color-primary);
          color: var(--bg-card);

          &.variant-danger {
            background-color: var(--color-danger);
            color: var(--bg-card);
          }

          &.variant-success {
            background-color: var(--color-primary);
            color: var(--bg-card);
          }
        }
      }
    `,
  ],
})
export class ToggleGroupComponent {
  @Input({ required: true }) options: ToggleOption[] = [];
  @Input() value: string = '';
  @Input() ariaLabel?: string;
  @Output() valueChange = new EventEmitter<string>();

  select(val: string): void {
    if (this.value !== val) {
      this.value = val;
      this.valueChange.emit(val);
    }
  }
}
