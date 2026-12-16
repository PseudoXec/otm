import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-badge',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span class="badge" [ngClass]="badgeClass" [class.clickable]="clickable">
      @if (showDot) {
        <span class="dot"></span>
      }
      {{ label }}
    </span>
  `,
  styles: [
    `
      .badge {
        display: inline-flex;
        align-items: center;
        gap: var(--space-xs);
        padding: var(--space-2xs) 0.65rem;
        border-radius: var(--radius-pill);
        font-size: var(--font-size-xs);
        font-weight: var(--font-weight-semibold);
        letter-spacing: 0.01em;
        white-space: nowrap;
        transition: var(--transition-ui);

        &.clickable {
          cursor: pointer;
          user-select: none;
          &:hover {
            filter: brightness(0.96);
          }
        }
      }

      .dot {
        width: 6px;
        height: 6px;
        border-radius: var(--radius-circle);
        background-color: currentColor;
      }

      .badge-success {
        background-color: var(--status-active-bg);
        color: var(--status-active-text);
        border: 1px solid var(--status-active-border);
      }

      .badge-warning {
        background-color: var(--status-warning-bg);
        color: var(--status-warning-dark);
        border: 1px solid var(--status-warning-border);
      }

      .badge-danger {
        background-color: var(--status-rejected-bg);
        color: var(--status-rejected-text);
        border: 1px solid var(--color-danger-border);
      }

      .badge-info {
        background-color: var(--status-eligible-bg);
        color: var(--status-eligible-text);
        border: 1px solid var(--status-eligible-border);
      }

      .badge-primary {
        background-color: var(--color-primary-tint);
        color: var(--color-primary-dark);
        border: 1px solid var(--color-primary-ring);
      }

      .badge-neutral {
        background-color: var(--bg-secondary);
        color: var(--text-secondary);
        border: 1px solid var(--border-slate);
      }
    `,
  ],
})
export class BadgeComponent {
  @Input({ required: true }) label: string = '';
  @Input() variant?: 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral';
  @Input() showDot: boolean = false;
  @Input() clickable: boolean = false;

  get badgeClass(): string {
    if (this.variant) {
      return `badge-${this.variant}`;
    }

    const text = (this.label || '').toLowerCase();
    if (
      text.includes('active') ||
      text.includes('complete') ||
      text.includes('passed') ||
      text.includes('claimed') ||
      text.includes('eligible')
    ) {
      return 'badge-success';
    }
    if (text.includes('pending') || text.includes('review') || text.includes('in progress')) {
      return 'badge-warning';
    }
    if (
      text.includes('rejected') ||
      text.includes('disqualified') ||
      text.includes('failed') ||
      text.includes('not eligible')
    ) {
      return 'badge-danger';
    }
    if (text.includes('examination') || text.includes('upcoming') || text.includes('uploaded')) {
      return 'badge-info';
    }
    if (text.includes('hold')) {
      return 'badge-neutral';
    }
    return 'badge-primary';
  }
}
