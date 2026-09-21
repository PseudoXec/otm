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
        <h1 class="page-title">{{ title }}</h1>
        <p class="page-subtitle" *ngIf="subtitle">{{ subtitle }}</p>
      </div>

      <div class="header-actions">
        <!-- Role Switching Demonstration Toolbar -->
        <div class="role-switcher" *ngIf="showRoleSwitcher">
          <span class="switcher-label">View as:</span>
          <button
            type="button"
            class="role-btn"
            [class.active]="currentRole === 'admin'"
            (click)="switchRole('admin')"
          >
            Admin
          </button>

          <button
            type="button"
            class="role-btn"
            [class.active]="currentRole === 'staff'"
            (click)="switchRole('staff')"
          >
            Staff
          </button>
        </div>

        <!-- User profile & Logout -->
        <div class="user-profile-menu" *ngIf="authService.currentUser() as user">
          <div class="user-info">
            <span class="name">{{ user.name }}</span>
            <span class="designation">{{ user.designation || (user.role | uppercase) }}</span>
          </div>

          <button
            type="button"
            class="btn-logout"
            (click)="onLogout()"
            title="Sign out from portal"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  `,
  styles: [`
    .app-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 2rem;
      padding-bottom: 1rem;
      border-bottom: 1px solid #e5e7eb;
    }

    .header-titles {
      display: flex;
      flex-direction: column;
    }

    .page-title {
      font-size: var(--heading-page-size);
      font-weight: var(--heading-page-weight);
      color: var(--color-primary);
      letter-spacing: -0.02em;
      line-height: var(--line-height-tight);
    }

    .page-subtitle {
      font-size: 0.875rem;
      font-style: italic;
      color: #6b7280;
      margin-top: 0.25rem;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 1.25rem;
    }

    .role-switcher {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      background-color: #f1f5f9;
      padding: 0.25rem;
      border-radius: 9999px;
      border: 1px solid #e2e8f0;

      .switcher-label {
        font-size: 0.72rem;
        font-weight: 600;
        color: #64748b;
        padding: 0 0.5rem;
      }

      .role-btn {
        padding: 0.35rem 0.75rem;
        border-radius: 9999px;
        font-size: 0.75rem;
        font-weight: 700;
        color: #64748b;
        transition: all 0.15s ease;

        &:hover:not(.active) {
          color: #1e293b;
        }

        &.active {
          background-color: #00796b;
          color: #ffffff;
          box-shadow: 0 1px 3px rgba(0, 121, 107, 0.25);
        }
      }
    }

    .user-profile-menu {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding-left: 1rem;
      border-left: 1px solid #e5e7eb;
    }

    .user-info {
      display: flex;
      flex-direction: column;
      text-align: right;

      .name {
        font-size: 0.875rem;
        font-weight: 700;
        color: #1f2937;
      }

      .designation {
        font-size: 0.72rem;
        color: #00796b;
        font-weight: 600;
      }
    }

    .btn-logout {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.5rem 0.85rem;
      border-radius: 8px;
      background-color: #ffffff;
      border: 1px solid #e5e7eb;
      color: #dc2626;
      font-size: 0.78rem;
      font-weight: 600;
      transition: all 0.15s ease;

      &:hover {
        background-color: #fee2e2;
        border-color: #fca5a5;
      }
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
