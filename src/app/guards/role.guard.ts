import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../models/auth.models';

/**
 * Functional role guard enforcing role-based access control (RBAC).
 * Access is determined solely by the route's `expectedRoles` data and the
 * user's role provided by the backend.
 */
export const roleGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const currentUser = authService.currentUser();

  // 1. Unauthenticated → redirect to login
  if (!currentUser) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    });
  }

  // 2. Pending accounts cannot access dashboards
  if (currentUser.status === 'pending') {
    return router.createUrlTree(['/pending-access']);
  }

  // 3. Suspended / rejected accounts → back to login
  if (currentUser.status === 'suspended' || currentUser.status === 'rejected') {
    return router.createUrlTree(['/login']);
  }

  // 4. Check the route's required roles
  const expectedRoles = (route.data?.['expectedRoles'] || []) as UserRole[];
  if (expectedRoles.length === 0 || expectedRoles.includes(currentUser.role)) {
    return true;
  }

  // 5. Role mismatch → redirect to pending-access (generic fallback)
  return router.createUrlTree(['/pending-access']);
};
