import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Functional route guard checking whether a user is currently authenticated.
 * Structured so that when swapped to real token/session checks, only the internal auth
 * state provider changes, leaving all routing definitions untouched.
 */
// TODO(backend): Verify JWT presence, expiry, and optionally call /api/auth/me if expired
export const authGuard: CanActivateFn = (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  // Not logged in -> redirect to login with query param for return url
  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url }
  });
};
