import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';

@Component({
  selector: 'app-pending-access',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pending-access.component.html',
  styleUrls: ['./pending-access.component.scss']
})
export class PendingAccessComponent {
  readonly authService = inject(AuthService);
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

    this.authService.verifySession().subscribe({
      next: (currentUser) => {
        this.isChecking.set(false);
        if (currentUser) {
          if (currentUser.status === 'active') {
            this.authService.navigateToRoleDashboard(currentUser);
          } else if (currentUser.status === 'rejected') {
            this.checkFeedback.set('Your application was rejected. Please contact support.');
          } else {
            this.checkFeedback.set('Your account is still awaiting administrator approval.');
          }
        }
      },
      error: () => {
        this.isChecking.set(false);
        this.checkFeedback.set('Unable to verify account status. Please try again later.');
      }
    });
  }

  logout(): void {
    this.authService.logout().subscribe();
  }
}
