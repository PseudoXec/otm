import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { SuperAdminService } from '../../../core/delegation/super-admin.service';

@Component({
  selector: 'app-pending-access',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pending-access.component.html',
  styleUrls: ['./pending-access.component.scss']
})
export class PendingAccessComponent {
  readonly authService = inject(AuthService);
  readonly superAdminService = inject(SuperAdminService);
  private readonly router = inject(Router);

  readonly isChecking = signal<boolean>(false);
  readonly checkFeedback = signal<string | null>(null);

  currentUser = this.authService.currentUser;

  checkStatus(): void {
    this.isChecking.set(true);
    this.checkFeedback.set(null);

    const user = this.currentUser();
    if (!user) {
      this.router.navigate(['/login']);
      return;
    }

    setTimeout(() => {
      this.isChecking.set(false);
      // Re-fetch latest status from SuperAdminService
      const freshUser = this.superAdminService.findUserById(user.id);
      if (freshUser) {
        if (freshUser.status === 'active' && freshUser.dashboards && freshUser.dashboards.length > 0) {
          this.authService.navigateToRoleDashboard(freshUser);
        } else if (freshUser.status === 'rejected') {
          this.checkFeedback.set('Your application was rejected. Please contact support.');
        } else {
          this.checkFeedback.set('Your account is still awaiting delegation approval by a Super Admin.');
        }
      }
    }, 600);
  }

  switchToSuperAdmin(): void {
    this.authService.login({ usernameOrEmail: 'superadmin', password: 'password123' }).subscribe({
      next: (res) => {
        this.authService.navigateToRoleDashboard(res.user);
      }
    });
  }

  logout(): void {
    this.authService.logout().subscribe();
  }
}
