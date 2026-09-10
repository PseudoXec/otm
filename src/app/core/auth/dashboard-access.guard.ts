import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { SuperAdminService } from '../delegation/super-admin.service';
import { DashboardId } from '../delegation/delegation.models';

/**
 * Functional route guard that validates whether the user has been granted
 * access to a destination dashboard via the user_dashboard_access table.
 */
export const dashboardAccessGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const superAdminService = inject(SuperAdminService);
  const router = inject(Router);

  const currentUser = authService.currentUser();
  if (!currentUser) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    });
  }

  // 1. Super admin always has access
  if (currentUser.role === 'super_admin') {
    return true;
  }

  // 2. Pending or suspended accounts cannot access dashboards
  if (currentUser.status === 'pending') {
    return router.createUrlTree(['/pending-access']);
  }
  if (currentUser.status === 'suspended' || currentUser.status === 'rejected') {
    return router.createUrlTree(['/login']);
  }

  // 3. Check dashboard delegation in user_dashboard_access
  const targetDashboard = (route.data?.['dashboardId'] || 'scholarship') as DashboardId;
  const hasAccess = superAdminService.checkUserHasDashboardAccess(currentUser.id, targetDashboard);

  if (!hasAccess) {
    // If user has other active dashboards, send to portal, else pending-access
    const otherDashboards = superAdminService.getActiveDelegatedDashboardsForUser(currentUser.id);
    if (otherDashboards.length > 0) {
      return router.createUrlTree(['/portal']);
    }
    return router.createUrlTree(['/pending-access']);
  }

  // 4. If this is specifically the admin sub-view (/dashboard-admin), ensure admin role
  const requiredRole = route.data?.['requiredRole'];
  if (requiredRole === 'admin' && currentUser.role !== 'admin') {
    // Redirect non-admin delegated user to the staff view instead of looping
    return router.createUrlTree(['/dashboard-staff']);
  }

  return true;
};
