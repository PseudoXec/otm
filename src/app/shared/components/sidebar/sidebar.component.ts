import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

export type NavSection = 'dashboard' | 'application' | 'exam' | 'scholars' | 'payout';

export interface NavItem {
  id: NavSection;
  label: string;
  iconSvg?: string;
  allowedRoles?: ('admin' | 'staff')[];
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  template: `
    <aside class="sidebar">
      <!-- Logo Branding -->
      <div class="logo-container" (click)="selectSection('dashboard')">
        <svg class="brand-m-logo" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M8 56V12L24 34L32 24L40 34L56 12V56H44V29L32 46L20 29V56H8Z"
            fill="#00796B"
          />
        </svg>
        <div class="brand-text" *ngIf="showBrandText">
          <span class="brand-title">VICTORIA</span>
          <span class="brand-sub">MEAP PORTAL</span>
        </div>
      </div>

      <!-- Navigation List -->
      <nav class="nav-menu">
        <button
          *ngFor="let item of navItems"
          type="button"
          class="nav-link"
          [class.active]="activeSection === item.id"
          (click)="selectSection(item.id)"
        >
          <span class="nav-label">{{ item.label }}</span>
        </button>
      </nav>

      <!-- Sidebar Footer User Profile or Red Sign Out -->
      <div class="sidebar-footer">
        <button
          *ngIf="useRedLogout || authService.currentUser()?.role === 'staff'; else userProfileChip"
          type="button"
          class="sidebar-logout"
          (click)="onLogout()"
          id="sidebar-logout-btn"
        >
          <svg class="logout-icon" viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm10.293 9.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L14.586 9H7a1 1 0 100 2h7.586l-1.293 1.293z" clip-rule="evenodd"/>
          </svg>
          <span class="logout-label">Sign Out</span>
        </button>

        <ng-template #userProfileChip>
          <div class="user-chip" *ngIf="authService.currentUser() as user">
            <img
              [src]="user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'"
              [alt]="user.name"
              class="user-avatar"
            />
            <div class="user-meta">
              <span class="user-name">{{ user.name }}</span>
              <span class="user-role-badge" [ngClass]="user.role">
                {{ user.role | uppercase }}
              </span>
            </div>
          </div>
        </ng-template>
      </div>
    </aside>
  `,
  styles: [`
    .sidebar {
      width: 250px;
      min-width: 250px;
      background: #ffffff;
      border-right: 1px solid #e5e7eb;
      height: 100vh;
      max-height: 100vh;
      position: sticky;
      top: 0;
      display: flex;
      flex-direction: column;
      padding: 2.25rem 0 1.25rem;
      user-select: none;
      flex-shrink: 0;
      box-sizing: border-box;
      z-index: 10;
    }

    .logo-container {
      padding: 0 2rem 2.5rem;
      display: flex;
      align-items: center;
      gap: 0.85rem;
      cursor: pointer;
    }

    .brand-m-logo {
      width: 52px;
      height: 52px;
      transition: transform 0.2s ease;

      &:hover {
        transform: scale(1.04);
      }
    }

    .brand-text {
      display: flex;
      flex-direction: column;

      .brand-title {
        font-weight: 800;
        font-size: 1.15rem;
        color: #00796b;
        letter-spacing: -0.02em;
        line-height: 1.1;
      }

      .brand-sub {
        font-size: 0.65rem;
        font-weight: 700;
        color: #9ca3af;
        letter-spacing: 0.08em;
      }
    }

    .nav-menu {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      padding: 0 1.25rem;
      flex: 1;
      overflow-y: auto;
    }

    .nav-link {
      width: 100%;
      text-align: left;
      padding: 0.85rem 1.25rem;
      border-radius: 9999px;
      font-size: 0.8125rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      color: #9ca3af;
      background: transparent;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      transition: all 0.18s ease;

      &:hover:not(.active) {
        color: #374151;
        background-color: #f8fafc;
      }

      &.active {
        background-color: #d1f2e8;
        color: #00796b;
        box-shadow: 0 2px 6px rgba(0, 121, 107, 0.08);
      }
    }

    .nav-label {
      text-transform: uppercase;
      font-size: 0.78rem;
    }

    .sidebar-footer {
      padding: 0.75rem 1.25rem 0;
      border-top: 1px solid #f1f5f9;
      margin-top: auto;
      flex-shrink: 0;
    }

    .user-chip {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem;
      border-radius: 10px;
      background-color: #f8fafc;
    }

    .user-avatar {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid #ffffff;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.06);
    }

    .user-meta {
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .user-name {
      font-size: 0.8125rem;
      font-weight: 600;
      color: #1f2937;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .user-role-badge {
      display: inline-block;
      font-size: 0.65rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #00796b;

      &.admin {
        color: #00796b;
      }
      &.staff {
        color: #d97706;
      }
    }

    .sidebar-logout {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      font-size: 0.8125rem;
      font-weight: 700;
      color: #ef4444;
      background: transparent;
      width: 100%;
      text-align: left;
      border: 1px solid transparent;
      cursor: pointer;
      transition: all 0.15s ease;

      .logout-icon {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
      }

      .logout-label {
        font-size: 0.8125rem;
        font-weight: 700;
      }

      &:hover {
        background: #fee2e2;
        border-color: #fecaca;
        color: #b91c1c;
      }
    }
  `]
})
export class SidebarComponent {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  @Input() activeSection: NavSection = 'dashboard';
  @Input() showBrandText: boolean = false;
  @Input() useRedLogout: boolean = false;
  @Output() sectionChanged = new EventEmitter<NavSection>();

  readonly navItems: NavItem[] = [
    { id: 'dashboard', label: 'DASHBOARD' },
    { id: 'application', label: 'APPLICATION' },
    { id: 'exam', label: 'EXAM MANAGEMENT' },
    { id: 'scholars', label: 'SCHOLARS' },
    { id: 'payout', label: 'PAYOUT MANAGEMENT' }
  ];

  selectSection(section: NavSection): void {
    this.activeSection = section;
    this.sectionChanged.emit(section);
  }

  onLogout(): void {
    this.authService.logout().subscribe();
  }
}
