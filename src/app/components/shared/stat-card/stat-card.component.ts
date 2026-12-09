import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-stat-card',
  standalone: true,
  imports: [],
  template: `
    <div class="stat-card" [class.highlight]="highlight">
      <div class="stat-title">{{ title }}</div>
      @if (loading) {
        <div class="stat-value" role="status" aria-label="Loading"><span class="skeleton skeleton-value"></span></div>
      } @else {
        <div class="stat-value">{{ formattedValue }}</div>
      }
      @if (subtitle) {
        <div class="stat-subtitle">{{ subtitle }}</div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .stat-card {
        position: relative;
        height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: var(--space-lg);
        min-height: 124px;
        padding: var(--space-xl) var(--space-2xl) var(--space-xl) var(--space-3xl);
        background: var(--bg-card);
        border: 1px solid var(--border-color);
        border-radius: var(--radius-xl);
        box-shadow: var(--shadow-card);
        overflow: hidden;
        transition:
          transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),
          box-shadow 0.25s ease,
          border-color 0.25s ease;

        /* teal accent rule on the leading edge */
        &::before {
          content: '';
          position: absolute;
          inset: 1rem auto 1rem 0;
          width: 4px;
          border-radius: 0 4px 4px 0;
          background: linear-gradient(180deg, var(--color-primary-light), var(--color-primary));
        }

        /* soft mint wash in the corner */
        &::after {
          content: '';
          position: absolute;
          top: -48px;
          right: -48px;
          width: 140px;
          height: 140px;
          border-radius: var(--radius-circle);
          background: radial-gradient(closest-side, var(--color-primary-soft), transparent);
          opacity: 0.9;
          pointer-events: none;
        }

        &:hover {
          transform: translateY(-2px);
          border-color: var(--color-primary-ring);
          box-shadow: var(--shadow-elevated);
        }
      }

      .stat-title {
        position: relative;
        z-index: 1;
        font-size: var(--font-size-xs);
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--text-slate-muted);
      }

      .stat-value {
        position: relative;
        z-index: 1;
        font-size: clamp(2rem, 1.6rem + 1.4vw, 2.75rem);
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        color: var(--color-primary);
        line-height: 1;
        letter-spacing: -0.03em;
      }

      .stat-subtitle {
        position: relative;
        z-index: 1;
        font-size: var(--font-size-xs);
        color: var(--text-muted);
        margin-top: -0.35rem;
      }

      .highlight .stat-value {
        color: var(--color-primary-dark);
      }

      @media (max-width: 720px) {
        .stat-card {
          flex-direction: row;
          align-items: center;
          min-height: 72px;
          padding-block: 0.9rem;
        }
        .stat-subtitle {
          display: none;
        }
        .stat-value {
          font-size: var(--font-size-4xl);
        }
      }

      @media (max-width: 600px) {
        .stat-card {
          flex-direction: column;
          align-items: flex-start;
          justify-content: center;
          gap: var(--space-xs);
          min-height: 84px;
          padding: var(--space-md) var(--space-lg);
        }
        .stat-value {
          font-size: var(--font-size-3xl);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .stat-card {
          transition: none;
        }
        .stat-card:hover {
          transform: none;
        }
      }
    `,
  ],
})
export class StatCardComponent {
  @Input({ required: true }) title: string = '';
  @Input({ required: true }) value: string | number = '';
  @Input() subtitle?: string;
  @Input() highlight: boolean = false;
  /** Shows a shimmering placeholder instead of the number while data is on its way. */
  @Input() loading: boolean = false;

  get formattedValue(): string {
    if (typeof this.value === 'number') {
      return this.value.toLocaleString();
    }
    return this.value;
  }
}
