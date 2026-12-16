import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

/**
 * Lets an account into a dashboard only if it was given that dashboard (user.dashboards).
 * Set which one on the route: `data: { dashboard: 'scheduling' }`. Typing the address of a dashboard
 * you don't have sends you back to your dashboard list.
 */
export const dashboardAccessGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);
  const dashboard = route.data['dashboard'] as string | undefined;

  if (!dashboard || auth.hasDashboard(dashboard)) return true;

  toast.warning("Your account doesn't have access to that dashboard.");
  return router.createUrlTree(['/portal']);
};
