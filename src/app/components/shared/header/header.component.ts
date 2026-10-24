import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../services/auth.service';
import { UserRole } from '../../../models/auth.models';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <header class="app-header">
      <div class="header-titles">
        <span class="eyebrow">Victoria MEAP</span>
        <h1 class="page-title">{{ title }}</h1>
        <p class="page-subtitle" *ngIf="subtitle">{{ subtitle }}</p>
      </div>

      <div class="header-actions">
        <!-- Role switching toolbar (demo / verification helper) -->
        <div class="role-switcher" *ngIf="showRoleSwitcher" role="group" aria-label="View as role">
          <span class="switcher-label">View as</span>
          <button
            type="button"
            class="role-btn"
            [class.active]="currentRole === 'admin'"
            [attr.aria-pressed]="currentRole === 'admin'"
            (click)="switchRole('admin')"
          >
            Admin
          </button>
          <button
            type="button"
            class="role-btn"
            [class.active]="currentRole === 'staff'"
            [attr.aria-pressed]="currentRole === 'staff'"
            (click)="switchRole('staff')"
          >
            Staff
          </button>
        </div>

        <!-- Account block: shown on phones only (desktop/tablet keep it in the sidebar footer) -->
        <div class="user-profile-menu" *ngIf="authService.currentUser() as user">
          <div class="user-info">
            <span class="name">{{ user.name }}</span>
            <span class="designation">{{ user.designation || (user.role | uppercase) }}</span>
          </div>

          <button type="button" class="btn-logout" (click)="onLogout()" title="Sign out from portal" aria-label="Sign out">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
          </button>
        </div>
      </div>
    </header>
    <span class="ledger-rule" aria-hidden="true"></span>
  `,
  styles: [`
    :host { display: block; margin-bottom: 2rem; }

    .app-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1.5rem 2rem;
      flex-wrap: wrap;
      margin-bottom: 1.5rem;
    }

    .header-titles {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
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
        background: var(--color-primary);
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
      margin-top: 0.5rem;
      max-width: 60ch;
      font-size: var(--font-size-base);
      color: var(--text-muted);
      line-height: 1.5;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 1rem;
    }

    .role-switcher {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      padding: 0.25rem;
      border-radius: var(--radius-full);
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      box-shadow: var(--shadow-xs);

      .switcher-label {
        padding: 0 0.6rem 0 0.75rem;
        font-size: var(--font-size-2xs);
        font-weight: 700;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--text-light);
      }

      .role-btn {
        min-height: 32px;
        padding: 0.3rem 0.95rem;
        border-radius: var(--radius-full);
        font-size: var(--font-size-xs);
        font-weight: 700;
        color: var(--text-slate-muted);
        transition: background-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;

        &:hover:not(.active) { color: var(--color-primary-dark); background: var(--color-primary-subtle); }
        &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }

        &.active {
          background: var(--color-primary);
          color: #ffffff;
          box-shadow: var(--shadow-btn);
        }
      }
    }

    .user-profile-menu {
      display: none;
      align-items: center;
      gap: 0.75rem;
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

    .btn-logout {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: var(--radius-lg);
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      color: var(--color-danger);
      transition: background-color 0.2s ease, border-color 0.2s ease;

      &:hover { background: var(--color-danger-bg); border-color: var(--color-danger-soft); }
      &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
    }

    @media (max-width: 720px) {
      .app-header { margin-bottom: 1.25rem; padding-bottom: 1rem; align-items: flex-start; }
      .header-actions { width: 100%; justify-content: space-between; }
      .user-profile-menu { display: flex; }
      .role-switcher .switcher-label { display: none; }
    }
  `]
})
export class HeaderComponent {
  readonly authService = inject(AuthService);

  @Input({ required: true }) title: string = '';
  @Input() subtitle?: string;
  @Input() showRoleSwitcher: boolean = true;
  @Output() logout = new EventEmitter<void>();

  get currentRole(): UserRole {
    return this.authService.userRole() || 'admin';
  }

  switchRole(role: UserRole): void {
    // Quick login switch helper for pair-programming & verification
    this.authService.login({ usernameOrEmail: role, password: 'password', role }).subscribe(() => {
      this.authService.navigateToRoleDashboard(role);
    });
  }

  onLogout(): void {
    this.authService.logout().subscribe();
  }
}
