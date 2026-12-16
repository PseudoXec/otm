import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, inject } from '@angular/core';

import { Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { BreadcrumbsComponent, Crumb } from '../breadcrumbs/breadcrumbs.component';
import { AuthService } from '../../../services/auth.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-header',
  standalone: true,
  imports: [BreadcrumbsComponent],
  template: `
    <!-- Trail sits above the title, same as Scheduling and Travel Order -->
    @if (crumbs.length > 0) {
      <app-breadcrumbs class="header-crumbs" [items]="crumbs"></app-breadcrumbs>
    }

    <header class="app-header">
      <div class="header-brand">
        <div class="header-titles">
          @if (crumbs.length === 0) {
            <span class="eyebrow">Victoria MEAP</span>
          }
          <h1 class="page-title">{{ title }}</h1>
          @if (subtitle) {
            <p class="page-subtitle">{{ subtitle }}</p>
          }
        </div>
      </div>

      <div class="header-actions">
        <!-- Account block: shown on phones only (desktop/tablet keep it in the sidebar footer) -->
        @if (authService.currentUser(); as user) {
          <div class="user-profile-menu">
            <span class="avatar" aria-hidden="true">{{ initials(user.name) }}</span>
            <div class="user-info">
              <span class="name">{{ user.name }}</span>
              @if (user.designation) {
                <span class="designation">{{ user.designation }}</span>
              }
            </div>
            @if ((user.dashboards?.length ?? 0) > 1) {
              <button
                type="button"
                class="btn-logout btn-switch"
                (click)="goToDashboards()"
                title="Back to dashboard selection"
                aria-label="Back to dashboard selection"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
                  <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
                  <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
                  <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
                </svg>
              </button>
            }
            <button
              type="button"
              class="btn-logout"
              (click)="onLogout()"
              title="Sign out from portal"
              aria-label="Sign out"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
            </button>
          </div>
        }
      </div>
    </header>
    <span class="ledger-rule" aria-hidden="true"></span>
  `,
  styles: [
    `
      :host {
        display: block;
        margin-bottom: var(--space-4xl);
      }

      .app-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: var(--space-2xl) var(--space-4xl);
        flex-wrap: wrap;
        margin-bottom: var(--space-2xl);
      }

      .header-brand {
        display: flex;
        align-items: center;
        gap: var(--space-lg);
        min-width: 0;
      }

      .header-titles {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }

      .header-crumbs {
        margin-bottom: var(--space-xl);
      }

      .eyebrow {
        display: inline-flex;
        align-items: center;
        gap: var(--space-sm);
        margin-bottom: var(--space-sm);
        font-size: var(--font-size-2xs);
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--color-primary);

        &::before {
          content: '';
          width: 1.5rem;
          height: 2px;
          border-radius: 2px;
          background: var(--brand-yellow-deep);
        }
      }

      .page-title {
        font-size: clamp(1.75rem, 1.35rem + 1.6vw, 2.5rem);
        font-weight: 560;
        color: var(--color-primary-dark);
        letter-spacing: -0.03em;
        line-height: 1.05;
        text-wrap: balance;
      }

      .page-subtitle {
        margin-top: var(--space-sm);
        max-width: 60ch;
        font-size: var(--font-size-base);
        color: var(--text-muted);
        line-height: 1.5;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: var(--space-lg);
      }

      .user-profile-menu {
        display: none;
        align-items: center;
        gap: var(--space-md);
      }

      .user-info {
        display: flex;
        flex-direction: column;
        text-align: right;
        min-width: 0;

        .name {
          font-size: var(--font-size-sm);
          font-weight: 700;
          color: var(--text-main);
        }
        .designation {
          font-size: var(--font-size-2xs);
          color: var(--color-primary);
          font-weight: 600;
        }
      }

      .avatar {
        display: none;
        width: 42px;
        height: 42px;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-circle);
        border: 2px solid var(--color-primary-ring);
        background: var(--color-primary-subtle);
        color: var(--color-primary);
        font-size: var(--font-size-sm);
        font-weight: 800;
      }

      .btn-logout {
        flex-shrink: 0;
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        border-radius: var(--radius-lg);
        background: var(--bg-card);
        border: 1px solid var(--border-color);
        color: var(--color-danger);
        transition:
          background-color 0.2s ease,
          border-color 0.2s ease;

        &:hover {
          background: var(--color-danger-bg);
          border-color: var(--color-danger-soft);
        }
        &:focus-visible {
          outline: 2px solid var(--color-primary);
          outline-offset: 2px;
        }
      }

      .btn-switch {
        color: var(--color-primary);
        &:hover {
          background: var(--brand-yellow-wash);
          border-color: var(--brand-yellow-deep);
        }
      }

      @media (max-width: 720px) {
        .app-header {
          margin-bottom: var(--space-xl);
          padding-bottom: var(--space-lg);
          align-items: flex-start;
        }
        .header-actions {
          width: 100%;
          justify-content: space-between;
        }
        .user-profile-menu {
          display: flex;
          width: 100%;
        }
        .avatar {
          display: inline-flex;
        }
        .user-info {
          text-align: left;
          flex: 1;
        }
        .user-info .name,
        .user-info .designation {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      }
    `,
  ],
})
export class HeaderComponent implements OnChanges {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly titleService = inject(Title);

  @Input({ required: true }) title: string = '';
  /** Trail shown above the title (Dashboards / MEAP / Section). Falls back to the plain eyebrow when empty. */
  @Input() crumbs: Crumb[] = [];

  /** The browser tab always names the current page, e.g. "Exam Management - Victoria MEAP". */
  ngOnChanges(): void {
    if (this.title) this.titleService.setTitle(`${this.title} - Victoria MEAP`);
  }
  @Input() subtitle?: string;
  @Output() logout = new EventEmitter<void>();

  initials(name: string): string {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    return (
      (
        (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
      ).toUpperCase() || '?'
    );
  }

  goToDashboards(): void {
    this.router.navigate(['/portal']);
  }

  onLogout(): void {
    void this.authService.signOut();
  }
}
