import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Lets only approved accounts into the system modules.
 * Every account has the same access; the only thing that matters is the account's status.
 */
export const accountStatusGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const currentUser = authService.currentUser();

  // 1. Not signed in -> login
  if (!currentUser) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    });
  }

  // 2. Waiting for approval -> pending page
  if (currentUser.status === 'pending') {
    return router.createUrlTree(['/pending-access']);
  }

  // 3. Suspended / rejected -> back to login
  if (currentUser.status === 'suspended' || currentUser.status === 'rejected') {
    return router.createUrlTree(['/login']);
  }

  return true;
};
