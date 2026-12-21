import { NgOptimizedImage } from '@angular/common';
import { DialogDirective } from '../../shared/a11y/dialog.directive';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject, signal, computed } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { Dashboard } from '../../../models/dashboard.models';
import { DASHBOARDS } from '../../../models/dashboards.config';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-dashboard-portal',
  standalone: true,
  imports: [NgOptimizedImage, DialogDirective, FormsModule],
  templateUrl: './dashboard-portal.component.html',
  styleUrls: ['./dashboard-portal.component.scss'],
})
export class DashboardPortalComponent {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly currentUser = this.authService.currentUser;
  readonly previewModalDashboard = signal<Dashboard | null>(null);

  showProfile = false;
  profileError = '';
  profileForm: { name: string; phone: string; avatar: string } = {
    name: '',
    phone: '',
    avatar: '',
  };

  initials(name: string): string {
    const parts = (name || '').trim().split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : (name || '').slice(0, 2).toUpperCase();
  }

  openProfile(): void {
    const u = this.authService.currentUser();
    if (!u) return;
    this.profileForm = {
      name: u.name,
      phone: u.phone ?? '',
      avatar: u.avatar ?? '',
    };
    this.profileError = '';
    this.showProfile = true;
  }

  /** Escape key on the profile dialog. */
  closeProfileByKey(): void {
    this.showProfile = false;
  }

  closeProfile(e: MouseEvent): void {
    if ((e.target as HTMLElement).classList.contains('profile-modal-backdrop')) {
      this.showProfile = false;
    }
  }

  onAvatarPicked(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.profileError = 'Photo must be under 2 MB.';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.profileForm.avatar = reader.result as string;
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  saveProfile(): void {
    if (!this.profileForm.name.trim()) {
      this.profileError = 'Full name is required.';
      return;
    }
    this.authService.updateProfile({
      name: this.profileForm.name.trim(),
      phone: this.profileForm.phone.trim(),
      avatar: this.profileForm.avatar || undefined,
    });
    this.showProfile = false;
  }

  // Return static available dashboards for current user
  readonly userDashboards = computed<Dashboard[]>(() => {
    return DASHBOARDS;
  });

  launchDashboard(dash: Dashboard): void {
    if (dash.id === 'scholarship') {
      this.router.navigate(['/scholarship']);
      return;
    }

    if (dash.id === 'scheduling') {
      this.router.navigate(['/scheduling']);
      return;
    }

    if (dash.id === 'travel_order') {
      this.router.navigate(['/travel-order']);
      return;
    }

    // Fallback for any dashboard not yet routed
    this.previewModalDashboard.set(dash);
  }

  closePreviewModal(): void {
    this.previewModalDashboard.set(null);
  }

  logout(): void {
    void this.authService.signOut();
  }

  signOut(): void {
    this.logout();
  }
}
