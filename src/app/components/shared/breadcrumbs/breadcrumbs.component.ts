import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

import { RouterLink } from '@angular/router';

/** One step of a trail. Use `route` to go to another page, or `action` for in-page steps. The last crumb is the current page. */
export interface Crumb {
  label: string;
  route?: string;
  action?: () => void;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-breadcrumbs',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (items.length > 0) {
      <nav class="crumbs" aria-label="Breadcrumb">
        <ol>
          @for (c of items; track c; let first = $first; let last = $last) {
            <li>
              @if (!last) {
                @if (c.route) {
                  <a [routerLink]="c.route">
                    @if (first) {
                      <svg
                        class="home"
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 11l9-8 9 8"></path>
                        <path d="M5 10v10h14V10"></path>
                      </svg>
                    }
                    {{ c.label }}
                  </a>
                } @else {
                  <button type="button" (click)="c.action?.()">{{ c.label }}</button>
                }
                <svg
                  class="sep"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="9 6 15 12 9 18"></polyline>
                </svg>
              } @else {
                <span class="current" aria-current="page">{{ c.label }}</span>
              }
            </li>
          }
        </ol>
      </nav>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        max-width: 100%;
      }
      .crumbs {
        display: inline-block;
        max-width: 100%;
      }
      ol {
        list-style: none;
        margin: 0;
        display: flex;
        flex-wrap: nowrap;
        align-items: center;
        gap: var(--space-3xs) 0.1rem;
        padding: 0.3rem var(--space-sm);
        font-size: var(--font-size-sm);
        background: var(--bg-card);
        border: 1px solid var(--border-slate-medium);
        border-radius: var(--radius-full);
      }
      li {
        display: inline-flex;
        align-items: center;
        min-width: 0;
      }
      li:last-child {
        flex: 0 1 auto;
        min-width: 0;
      }
      a,
      button {
        display: inline-flex;
        align-items: center;
        gap: var(--space-xs);
        color: var(--text-muted);
        background: none;
        border: none;
        padding: var(--space-2xs) 0.6rem;
        border-radius: var(--radius-full);
        font: inherit;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
        transition:
          background 0.15s,
          color 0.15s;
      }
      a:hover,
      button:hover {
        background: var(--bg-secondary);
        color: var(--color-primary-dark);
      }
      a:focus-visible,
      button:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: 1px;
      }
      .sep {
        color: var(--text-muted);
        opacity: 0.55;
        flex-shrink: 0;
      }
      .current {
        padding: var(--space-2xs) 0.7rem;
        border-radius: var(--radius-full);
        background: var(--bg-secondary);
        color: var(--color-primary-dark);
        font-weight: 700;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 26ch;
        min-width: 0;
      }
      .home {
        flex-shrink: 0;
      }
      @media (max-width: 600px) {
        .crumbs {
          display: block;
        }
        ol {
          padding: 0.25rem var(--space-xs);
          overflow-x: auto;
          scrollbar-width: none;
        }
        ol::-webkit-scrollbar {
          display: none;
        }
        li {
          flex: 0 0 auto;
        }
        a,
        button {
          padding: var(--space-2xs) var(--space-xs);
          white-space: nowrap;
        }
        .current {
          max-width: 22ch;
        }
      }
    `,
  ],
})
export class BreadcrumbsComponent {
  @Input() items: Crumb[] = [];
}
