import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * Functional guard restricting access strictly to Super Administrators.
 */
export const superAdminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const currentUser = authService.currentUser();
  if (!currentUser) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    });
  }

  if (currentUser.role === 'super_admin') {
    return true;
  }

  // Not super admin -> route them to their assigned portal or dashboard
  authService.navigateToRoleDashboard(currentUser);
  return false;
};
