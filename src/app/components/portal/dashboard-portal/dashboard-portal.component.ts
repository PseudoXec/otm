import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { Dashboard } from '../../../models/dashboard.models';
import { DASHBOARDS } from '../../../models/dashboards.config';

@Component({
  selector: 'app-dashboard-portal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard-portal.component.html',
  styleUrls: ['./dashboard-portal.component.scss']
})
export class DashboardPortalComponent {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly currentUser = this.authService.currentUser;
  readonly previewModalDashboard = signal<Dashboard | null>(null);

  // Return static available dashboards for current user
  readonly userDashboards = computed<Dashboard[]>(() => {
    return DASHBOARDS;
  });

  launchDashboard(dash: Dashboard): void {
    if (dash.id === 'scholarship') {
      const user = this.currentUser();
      if (user?.role === 'admin') {
        this.router.navigate(['/dashboard-admin']);
      } else {
        this.router.navigate(['/dashboard-staff']);
      }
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
    this.authService.logout().subscribe();
  }
}
