import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';

/** Phone-only account row (avatar, name, back to dashboards, sign out). Same look as the MEAP header. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-account-bar',
  standalone: true,
  imports: [],
  template: `
    @if (auth.currentUser(); as user) {
      <div class="bar">
        <span class="avatar" aria-hidden="true">{{ initials(user.name) }}</span>
        <div class="info">
          <span class="name">{{ user.name }}</span>
          @if (user.designation) {
            <span class="designation">{{ user.designation }}</span>
          }
        </div>
        @if ((user.dashboards?.length ?? 0) > 1) {
          <button
            type="button"
            class="ib switch"
            (click)="router.navigate(['/portal'])"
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
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </svg>
          </button>
        }
        <button
          type="button"
          class="ib out"
          (click)="auth.signOut()"
          title="Sign out"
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
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: none;
      }
      @media (max-width: 720px) {
        :host {
          display: block;
          margin-bottom: var(--space-xl);
        }
      }
      .bar {
        display: flex;
        align-items: center;
        gap: var(--space-md);
      }
      .avatar {
        width: 42px;
        height: 42px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-circle);
        border: 2px solid var(--color-primary-ring);
        background: var(--color-primary-subtle);
        color: var(--color-primary);
        font-size: var(--font-size-sm);
        font-weight: 800;
      }
      .info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .name {
        font-size: var(--font-size-sm);
        font-weight: 700;
        color: var(--text-main);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .designation {
        font-size: var(--font-size-2xs);
        font-weight: 600;
        color: var(--color-primary);
      }
      .ib {
        flex-shrink: 0;
        display: grid;
        place-items: center;
        width: 44px;
        height: 44px;
        border-radius: var(--radius-lg);
        background: var(--bg-card);
        border: 1px solid var(--border-color);
      }
      .switch {
        color: var(--color-primary);
      }
      .out {
        color: var(--color-danger);
      }
      .ib:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: 2px;
      }
    `,
  ],
})
export class AccountBarComponent {
  readonly auth = inject(AuthService);
  readonly router = inject(Router);
  initials(name: string): string {
    const p = (name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?';
  }
}
