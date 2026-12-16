import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

import { BadgeComponent } from '../badge/badge.component';

export interface BatchMeta {
  icon: 'calendar' | 'clock' | 'pin' | 'users' | 'check' | 'clipboard' | 'cross';
  label: string;
  value: string | number;
}

/**
 * One look for every kind of batch (application, exam, payout): name, status, key details,
 * an optional progress bar, and a slot for the action buttons.
 *
 *   <app-batch-card name="Batch 1" status="Assigned" [meta]="meta" progressLabel="Present" [done]="3" [total]="10">
 *     <div actions> ...buttons... </div>
 *   </app-batch-card>
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-batch-card',
  standalone: true,
  imports: [BadgeComponent],
  template: `
    <article class="bc" [class.bc-header]="size === 'header'">
      <header class="bc-top">
        <div class="bc-title">
          <span class="bc-icon" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 17 12 22 22 17"></polyline>
              <polyline points="2 12 12 17 22 12"></polyline>
            </svg>
          </span>
          <h3 class="bc-name">{{ name }}</h3>
          @if (status) {
            <app-badge [label]="status" [variant]="statusVariant()"></app-badge>
          }
        </div>
        <div class="bc-actions"><ng-content select="[actions]"></ng-content></div>
      </header>

      @if (meta.length) {
        <ul class="bc-meta">
          @for (m of meta; track m) {
            <li>
              <span class="bc-meta-icon" aria-hidden="true">
                @switch (m.icon) {
                  @case ('calendar') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <rect x="3" y="4" width="18" height="18" rx="2"></rect>
                      <path d="M16 2v4M8 2v4M3 10h18"></path>
                    </svg>
                  }
                  @case ('clock') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <circle cx="12" cy="12" r="9"></circle>
                      <path d="M12 7v5l3 2"></path>
                    </svg>
                  }
                  @case ('pin') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"></path>
                      <circle cx="12" cy="10" r="2.5"></circle>
                    </svg>
                  }
                  @case ('users') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"></path>
                      <circle cx="10" cy="7" r="4"></circle>
                      <path d="M21 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"></path>
                    </svg>
                  }
                  @case ('check') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <circle cx="12" cy="12" r="9"></circle>
                      <path d="m8 12 3 3 5-6"></path>
                    </svg>
                  }
                  @case ('clipboard') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <rect x="6" y="4" width="12" height="17" rx="2"></rect>
                      <path d="M9 4h6v3H9zM9 12h6M9 16h4"></path>
                    </svg>
                  }
                  @case ('cross') {
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <circle cx="12" cy="12" r="9"></circle>
                      <path d="m9 9 6 6M15 9l-6 6"></path>
                    </svg>
                  }
                }
              </span>
              <span class="bc-meta-text">
                <span class="bc-k">{{ m.label }}</span>
                <span class="bc-v" [title]="'' + m.value">{{ m.value }}</span>
              </span>
            </li>
          }
        </ul>
      }

      @if (total > 0) {
        <div class="bc-progress">
          <div
            class="bc-bar"
            role="progressbar"
            [attr.aria-valuenow]="percent"
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div class="bc-fill" [style.width.%]="percent"></div>
          </div>
          <span class="bc-progress-text"
            >{{ progressLabel }} <strong>{{ done }}</strong> of <strong>{{ total }}</strong></span
          >
        </div>
      }
    </article>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .bc {
        display: flex;
        flex-direction: column;
        gap: var(--space-lg);
        height: 100%;
        box-sizing: border-box;
        padding: 1.15rem 1.3rem;
        background: var(--bg-card);
        border: 1px solid var(--border-color);
        border-radius: var(--radius-4xl);
        box-shadow: var(--shadow-soft);
        transition:
          border-color 0.15s ease,
          box-shadow 0.15s ease;
      }
      .bc:hover {
        border-color: var(--color-primary);
      }
      .bc-header {
        padding: 1.4rem 1.6rem;
        gap: 1.2rem;
      }
      .bc-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: var(--space-md) var(--space-lg);
      }
      .bc-title {
        display: flex;
        align-items: center;
        gap: var(--space-md);
        min-width: 0;
        flex-wrap: wrap;
      }
      .bc-icon {
        width: 40px;
        height: 40px;
        flex-shrink: 0;
        display: grid;
        place-items: center;
        border-radius: var(--radius-xl);
        background: var(--color-primary-subtle);
        color: var(--color-primary);
      }
      .bc-name {
        margin: 0;
        font-size: var(--font-size-title-sm);
        font-weight: 700;
        color: var(--text-main);
        letter-spacing: 0.01em;
      }
      .bc-header .bc-name {
        font-size: var(--font-size-title-lg);
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .bc-actions {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        flex-wrap: wrap;
      }
      .bc-actions:empty {
        display: none;
      }
      .bc-meta {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 0.85rem var(--space-xl);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .bc-meta li {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        min-width: 0;
      }
      .bc-meta-icon {
        width: 32px;
        height: 32px;
        flex-shrink: 0;
        display: grid;
        place-items: center;
        border-radius: var(--radius-lg);
        background: var(--bg-muted);
        color: var(--text-muted);
      }
      .bc-meta-icon svg {
        width: 16px;
        height: 16px;
      }
      .bc-meta-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .bc-k {
        font-size: var(--font-size-2xs);
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--text-muted);
      }
      .bc-v {
        font-size: var(--font-size-base);
        font-weight: 600;
        color: var(--text-main);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (max-width: 600px) {
        .bc,
        .bc-header {
          padding: var(--space-lg);
          gap: var(--space-md);
        }
        .bc-meta {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: var(--space-md);
        }
        .bc-meta-icon {
          display: none;
        }
        .bc-actions {
          width: 100%;
        }
        .bc-actions > * {
          flex: 1 1 auto;
        }
      }
      .bc-progress {
        display: flex;
        align-items: center;
        gap: 0.85rem;
      }
      .bc-bar {
        flex: 1;
        height: 8px;
        border-radius: var(--radius-full);
        background: var(--bg-muted);
        overflow: hidden;
      }
      .bc-fill {
        height: 100%;
        border-radius: var(--radius-full);
        background: var(--color-primary);
        transition: width 0.3s ease;
      }
      .bc-progress-text {
        font-size: var(--font-size-sm);
        color: var(--text-muted);
        white-space: nowrap;
      }
      .bc-progress-text strong {
        color: var(--text-main);
        font-weight: 700;
      }
    `,
  ],
})
export class BatchCardComponent {
  @Input({ required: true }) name = '';
  @Input() status?: string;
  @Input() meta: BatchMeta[] = [];
  @Input() progressLabel = '';
  @Input() done = 0;
  @Input() total = 0;
  @Input() size: 'card' | 'header' = 'card';

  get percent(): number {
    return this.total > 0 ? Math.min(100, Math.round((this.done / this.total) * 100)) : 0;
  }

  statusVariant(): 'success' | 'warning' | 'info' | 'neutral' {
    const s = (this.status ?? '').toLowerCase();
    return s === 'completed'
      ? 'success'
      : s === 'incomplete'
        ? 'warning'
        : s === 'assigned'
          ? 'info'
          : 'neutral';
  }
}
