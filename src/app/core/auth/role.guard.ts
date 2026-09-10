import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { SuperAdminService } from '../delegation/super-admin.service';
import { UserRole } from '../models/auth.models';

/**
 * Functional role guard to enforce role-based access control (RBAC).
 * Integrates with the Super Admin delegation system (user_dashboard_access)
 * so delegated users can access authorized dashboards without endless redirect loops.
 */
export const roleGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const superAdminService = inject(SuperAdminService);
  const router = inject(Router);

  const currentUser = authService.currentUser();
  if (!currentUser) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    });
  }

  // 1. Super admin has universal access
  if (currentUser.role === 'super_admin') {
    return true;
  }

  // 2. If user is in pending state, redirect to pending screen
  if (currentUser.status === 'pending') {
    return router.createUrlTree(['/pending-access']);
  }

  // 3. If accessing staff dashboard, verify user_dashboard_access for 'scholarship'
  if (state.url.includes('/dashboard-staff')) {
    const hasScholarshipAccess = superAdminService.checkUserHasDashboardAccess(
      currentUser.id,
      'scholarship'
    );
    if (hasScholarshipAccess) {
      return true;
    }
  }

  const expectedRoles = (route.data?.['expectedRoles'] || []) as UserRole[];

  // 4. If user role directly matches the route's expected role
  if (expectedRoles.length === 0 || expectedRoles.includes(currentUser.role)) {
    return true;
  }

  // 5. User does not have access -> safely return a UrlTree to avoid infinite navigation loops
  const userDashboards = superAdminService.getActiveDelegatedDashboardsForUser(currentUser.id);
  if (userDashboards.length > 0) {
    return router.createUrlTree(['/portal']);
  }

  return router.createUrlTree(['/pending-access']);
};
