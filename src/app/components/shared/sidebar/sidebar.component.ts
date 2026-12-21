import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';

import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { ProfileModalComponent } from '../profile-modal/profile-modal.component';

export type NavSection = 'dashboard' | 'application' | 'exam' | 'scholars' | 'payout';

export interface NavItem {
  id: string;
  label: string;
  /** Short label used by the bottom tab bar on phones */
  shortLabel: string;
  /** SVG path data (24x24 stroke icon) */
  iconPath: string;
  iconPath2?: string;
  /** Optional heading shown above this item when it differs from the previous item's group */
  group?: string;
}

export const SCHOLARSHIP_NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Home',
    iconPath: 'M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  },
  {
    id: 'application',
    label: 'Application',
    shortLabel: 'Apps',
    iconPath: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
    iconPath2: 'M14 3v5h5M9 13h6M9 17h4',
  },
  {
    id: 'exam',
    label: 'Exam Management',
    shortLabel: 'Exams',
    iconPath: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
    iconPath2: 'M8 2v4M16 2v4M4 10h16M8.5 15l2 2 4-4',
  },
  {
    id: 'scholars',
    label: 'Scholars',
    shortLabel: 'Scholars',
    iconPath: 'M2 9l10-5 10 5-10 5z',
    iconPath2: 'M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5M22 9v6',
  },
  {
    id: 'payout',
    label: 'Payout Management',
    shortLabel: 'Payouts',
    iconPath: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    iconPath2: 'M3 10h18M7 15h3',
  },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-sidebar',
  standalone: true,
  imports: [NgOptimizedImage, ProfileModalComponent],
  template: `
    <aside class="sidebar" aria-label="Primary" [style.--sidebar-mark]="markUrl">
      <!-- Brand -->
      <button
        type="button"
        class="brand"
        (click)="selectSection(items[0]?.id ?? 'dashboard')"
        aria-label="Go to dashboard"
      >
        <img class="brand-mark" ngSrc="images/logo.png" width="256" height="256" priority alt="" aria-hidden="true" />
        <span class="brand-text">
          <span class="brand-title">VICTORIA</span>
          <span class="brand-sub">MEAP PORTAL</span>
        </span>
      </button>

      <!-- Navigation -->
      <nav class="nav-menu" aria-label="Sections" (keydown)="onNavKeydown($event)">
        @if (!items[0]?.group) {
          <span class="nav-eyebrow">{{ eyebrow }}</span>
        }
        @for (item of items; track item; let i = $index) {
          @if (item.group && item.group !== items[i - 1]?.group) {
            <span class="nav-eyebrow nav-eyebrow-group">{{ item.group }}</span>
          }
          <button
            type="button"
            class="nav-link"
            [class.active]="activeSection === item.id"
            [attr.aria-current]="activeSection === item.id ? 'page' : null"
            [attr.title]="item.label"
            (click)="selectSection(item.id)"
          >
            <svg
              class="nav-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path [attr.d]="item.iconPath"></path>
              @if (item.iconPath2) {
                <path [attr.d]="item.iconPath2"></path>
              }
            </svg>
            <span class="nav-label">{{ item.label }}</span>
            <span class="nav-label-short">{{ item.shortLabel }}</span>
          </button>
        }
      </nav>

      <!-- Footer: signed-in user (opens account menu) -->
      @if (authService.currentUser(); as user) {
        <div class="sidebar-footer">
          <button
            type="button"
            class="user-chip"
            id="sidebar-profile-btn"
            aria-haspopup="menu"
            [attr.aria-expanded]="menuOpen"
            aria-label="Account menu"
            (click)="toggleMenu($event)"
          >
            <span class="user-avatar" aria-hidden="true">
              {{ initials(user.name) }}
              @if (user.avatar && !avatarFailed) {
                <img [src]="user.avatar" alt="" (error)="avatarFailed = true" />
              }
            </span>
            <span class="user-meta">
              <span class="user-name">{{ user.name }}</span>
              @if (user.designation) {
                <span class="user-designation">{{ user.designation }}</span>
              }
            </span>
            <svg
              class="chip-caret"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="6 15 12 9 18 15"></polyline>
            </svg>
          </button>
        </div>
      }
    </aside>

    @if (menuOpen) {
      <div class="menu-backdrop" (click)="closeMenu()"></div>
      <div
        class="account-menu"
        role="menu"
        aria-label="Account"
        [style.left.px]="menuLeft"
        [style.bottom.px]="menuBottom"
        (keydown.escape)="closeMenu()"
      >
        <button type="button" role="menuitem" class="menu-item" id="menu-edit-profile" (click)="openProfile()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4"></circle>
            <path d="M4 21a8 8 0 0 1 16 0"></path>
          </svg>
          Edit profile
        </button>
        @if ((authService.currentUser()?.dashboards?.length ?? 0) > 1) {
          <button type="button" role="menuitem" class="menu-item" id="menu-switch-dashboard" (click)="goToDashboards()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
              <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
              <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
              <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
            </svg>
            Switch dashboard
          </button>
        }
        <div class="menu-sep" role="separator"></div>
        <button type="button" role="menuitem" class="menu-item danger" id="sidebar-logout-btn" (click)="onLogout()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
          Log out
        </button>
      </div>
    }

    @if (profileOpen) {
      <app-profile-modal (closed)="profileOpen = false"></app-profile-modal>
    }
  `,
  styles: [
    `
      :host {
        display: contents;
      }

      .sidebar {
        --rail-bg: var(--color-primary-dark);
        --rail-text: rgba(255, 255, 255, 0.74);
        --rail-text-strong: var(--bg-card);
        --rail-hover: rgba(255, 255, 255, 0.09);
        --rail-line: rgba(255, 255, 255, 0.12);

        position: sticky;
        top: 0;
        width: 264px;
        min-width: 264px;
        height: 100vh;
        height: 100dvh;
        max-height: 100vh;
        max-height: 100dvh;
        display: flex;
        flex-direction: column;
        padding: var(--space-2xl) var(--space-lg) var(--space-lg);
        background: var(--rail-bg);
        color: var(--rail-text);
        user-select: none;
        flex-shrink: 0;
        box-sizing: border-box;
        z-index: 20;
        overflow: hidden;
        isolation: isolate;
        border-right: 3px solid var(--brand-yellow);
        background-image: radial-gradient(
          18rem 14rem at 0% 0%,
          rgba(255, 241, 0, 0.12),
          transparent 70%
        );
      }

      /* Signature: oversized brand mark bleeding off the bottom of the rail */
      .sidebar::after {
        content: '';
        position: absolute;
        inset: auto -64px -72px auto;
        width: 280px;
        height: 280px;
        z-index: -1;
        opacity: 0.09;
        pointer-events: none;
        background: var(--sidebar-mark) no-repeat center / contain;
      }

      /* ---------- Brand ---------- */
      .brand {
        display: flex;
        align-items: center;
        gap: var(--space-md);
        padding: var(--space-2xs) var(--space-sm) var(--space-2xl);
        margin-bottom: var(--space-sm);
        border-bottom: 1px solid var(--rail-line);
        color: var(--color-primary-glow);
        text-align: left;
        border-radius: var(--radius-md);
      }

      .brand-mark {
        width: 46px;
        height: 46px;
        flex-shrink: 0;
        object-fit: contain;
        filter: drop-shadow(0 2px 8px rgba(0, 0, 0, 0.35));
        transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .brand:hover .brand-mark {
        transform: scale(1.06);
      }

      .brand-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .brand-title {
        font-weight: 800;
        font-size: var(--font-size-title-sm);
        letter-spacing: 0.04em;
        color: var(--rail-text-strong);
        line-height: 1.1;
      }
      .brand-sub {
        margin-top: 0.2rem;
        font-size: var(--font-size-3xs);
        font-weight: 700;
        letter-spacing: 0.14em;
        color: var(--brand-yellow);
        opacity: 0.95;
      }

      /* ---------- Navigation ---------- */
      .nav-menu {
        display: flex;
        flex-direction: column;
        gap: var(--space-2xs);
        flex: 1;
        overflow-y: auto;
        padding-top: var(--space-md);
      }

      .nav-eyebrow {
        padding: 0 var(--space-md) var(--space-sm);
        font-size: var(--font-size-3xs);
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: rgba(255, 241, 0, 0.85);
      }

      .nav-eyebrow-group:not(:first-child) {
        margin-top: var(--space-md);
      }

      .nav-link {
        position: relative;
        display: flex;
        align-items: center;
        gap: 0.8rem;
        width: 100%;
        min-height: 44px;
        padding: 0.6rem 0.85rem;
        border-radius: var(--radius-lg);
        text-align: left;
        font-size: var(--font-size-sm);
        font-weight: 600;
        letter-spacing: 0.02em;
        color: var(--rail-text);
        background: transparent;
        transition:
          background-color 0.2s ease,
          color 0.2s ease,
          transform 0.2s ease;

        &:hover:not(.active) {
          color: var(--rail-text-strong);
          background: var(--rail-hover);
        }

        &:focus-visible {
          outline: 2px solid var(--color-primary-ring);
          outline-offset: 2px;
        }

        &.active {
          background: var(--brand-yellow);
          color: var(--color-primary-dark);
          font-weight: 700;
          box-shadow: 0 6px 16px -6px rgba(0, 0, 0, 0.35);
        }
      }

      .nav-icon {
        width: 20px;
        height: 20px;
        flex-shrink: 0;
      }
      .nav-label {
        text-transform: capitalize;
        white-space: nowrap;
      }
      .nav-label-short {
        display: none;
      }

      /* ---------- Footer ---------- */
      .sidebar-footer {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        margin-top: var(--space-md);
        padding-top: 0.9rem;
        border-top: 1px solid var(--rail-line);
        flex-shrink: 0;
      }

      .user-chip {
        display: flex;
        align-items: center;
        gap: 0.65rem;
        flex: 1;
        min-width: 0;
        padding: 0.4rem;
        border-radius: var(--radius-lg);
        background: rgba(255, 255, 255, 0.07);
        color: inherit;
        text-align: left;
        cursor: pointer;
        transition: background-color 0.2s ease;

        &:hover,
        &[aria-expanded='true'] {
          background: rgba(255, 255, 255, 0.14);
        }
        &:focus-visible {
          outline: 2px solid var(--color-primary-ring);
          outline-offset: 2px;
        }
      }

      .chip-caret {
        width: 18px;
        height: 18px;
        flex-shrink: 0;
        margin-left: auto;
        margin-right: 0.35rem;
        color: var(--rail-text);
      }

      .user-avatar {
        position: relative;
        display: grid;
        place-items: center;
        width: 36px;
        height: 36px;
        flex-shrink: 0;
        border-radius: var(--radius-circle);
        background: var(--color-primary);
        color: var(--text-white);
        font-size: var(--font-size-xs);
        font-weight: 700;
        letter-spacing: 0.02em;
        overflow: hidden;
        box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.22);

        img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
      }

      .user-meta {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        text-align: left;
      }
      .user-name {
        font-size: var(--font-size-sm);
        font-weight: 600;
        color: var(--text-white);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .user-designation {
        font-size: var(--font-size-3xs);
        font-weight: 700;
        letter-spacing: 0.1em;
        color: var(--color-primary-ring);
      }

      /* ---------- Account menu ---------- */
      .menu-backdrop {
        position: fixed;
        inset: 0;
        z-index: 1999;
      }
      .account-menu {
        position: fixed;
        z-index: 2000;
        min-width: 220px;
        padding: var(--space-xs);
        border-radius: var(--radius-lg);
        background: var(--bg-card);
        border: 1px solid var(--border-color);
        box-shadow: 0 16px 40px -8px rgba(0, 0, 0, 0.3);
      }
      .menu-item {
        display: flex;
        align-items: center;
        gap: 0.7rem;
        width: 100%;
        min-height: 40px;
        padding: 0.5rem 0.75rem;
        border-radius: var(--radius-md);
        font-size: var(--font-size-sm);
        font-weight: 600;
        color: var(--text-main);
        text-align: left;
        cursor: pointer;
        transition: background-color 0.15s ease;

        svg {
          width: 18px;
          height: 18px;
          flex-shrink: 0;
        }
        &:hover,
        &:focus-visible {
          background: var(--bg-secondary);
          outline: none;
        }
        &.danger {
          color: var(--color-danger);
        }
        &.danger:hover,
        &.danger:focus-visible {
          background: var(--color-danger-bg);
        }
      }
      .menu-sep {
        height: 1px;
        margin: var(--space-xs) 0;
        background: var(--border-color);
      }

      /* ---------- Tablet: collapse to an icon rail ---------- */
      @media (max-width: 1100px) and (min-width: 721px) {
        .sidebar {
          width: 76px;
          min-width: 76px;
          padding-inline: var(--space-md);
          align-items: center;
        }
        .brand {
          padding-inline: 0;
          justify-content: center;
          width: 100%;
        }
        .brand-text,
        .nav-eyebrow,
        .nav-label,
        .chip-caret,
        .user-meta {
          display: none;
        }
        .nav-menu {
          width: 100%;
        }
        .nav-link {
          min-height: 48px;
        }
        .nav-link {
          justify-content: center;
          padding-inline: 0;
        }
        .sidebar-footer {
          flex-direction: column;
          border-top: 1px solid var(--rail-line);
        }
        .user-chip {
          flex: none;
          padding: var(--space-2xs);
          background: transparent;
        }
        .sidebar::after {
          display: none;
        }
      }

      /* ---------- Phone: bottom tab bar ---------- */
      @media (max-width: 720px) {
        .sidebar {
          position: fixed;
          inset: auto 0 0 0;
          width: 100%;
          min-width: 0;
          height: auto;
          max-height: none;
          flex-direction: row;
          padding: 0.35rem 0.5rem calc(0.35rem + env(safe-area-inset-bottom, 0px));
          border-right: 0;
          border-top: 3px solid var(--brand-yellow);
          box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.18);
        }
        .sidebar::after,
        .brand,
        .nav-eyebrow,
        .sidebar-footer {
          display: none;
        }
        .nav-menu {
          flex-direction: row;
          justify-content: space-between;
          gap: var(--space-3xs);
          padding: 0;
          overflow: visible;
          width: 100%;
        }
        .nav-link {
          flex: 1;
          flex-direction: column;
          justify-content: center;
          gap: 0.2rem;
          min-height: 52px;
          min-width: 0;
          padding: 0.4rem var(--space-3xs);
          font-size: var(--font-size-3xs);
          text-align: center;
          border-radius: var(--radius-md);
        }
        .nav-label {
          display: none;
        }
        .nav-label-short {
          display: block;
          letter-spacing: 0;
          line-height: 1.1;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .brand-mark,
        .nav-link {
          transition: none;
        }
      }
    `,
  ],
})
export class SidebarComponent {
  /** Resolved against <base href>, so the logo also loads when the app is hosted under a sub-path (GitHub Pages). */
  readonly markUrl = `url('${new URL('images/logo.png', document.baseURI).href}')`;
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  @Input() activeSection: string = 'dashboard';
  /** Navigation entries; defaults to the scholarship sections. */
  @Input() items: NavItem[] = SCHOLARSHIP_NAV_ITEMS;
  /** Small heading above the navigation list. */
  @Input() eyebrow: string = 'Scholarship';
  @Input() showBrandText: boolean = true;
  /** Kept for template compatibility; sign out is now always available in the rail footer. */
  @Input() useRedLogout: boolean = false;
  @Output() sectionChanged = new EventEmitter<string>();

  avatarFailed = false;
  menuOpen = false;
  profileOpen = false;
  menuLeft = 0;
  menuBottom = 0;

  toggleMenu(event: MouseEvent): void {
    if (this.menuOpen) {
      this.closeMenu();
      return;
    }
    const r = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.menuLeft = Math.max(8, r.left);
    this.menuBottom = window.innerHeight - r.top + 8;
    this.menuOpen = true;
  }

  closeMenu(): void {
    this.menuOpen = false;
  }

  openProfile(): void {
    this.menuOpen = false;
    this.profileOpen = true;
  }

  /** Arrow keys / Home / End move focus between section links (Enter or Space still activates). */
  onNavKeydown(event: KeyboardEvent): void {
    const keys = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const links = Array.from(
      (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.nav-link'),
    );
    if (!links.length) return;
    const at = links.indexOf(document.activeElement as HTMLElement);
    let next = at;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = links.length - 1;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowRight')
      next = at < 0 ? 0 : (at + 1) % links.length;
    else next = at < 0 ? links.length - 1 : (at - 1 + links.length) % links.length;
    event.preventDefault();
    links[next].focus();
  }

  selectSection(section: string): void {
    this.activeSection = section;
    this.sectionChanged.emit(section);
  }

  initials(name: string | undefined): string {
    return (name || '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('');
  }

  /** Return to the dashboard picker without signing out. */
  goToDashboards(): void {
    this.menuOpen = false;
    this.router.navigate(['/portal']);
  }

  onLogout(): void {
    this.menuOpen = false;
    void this.authService.signOut();
  }
}
