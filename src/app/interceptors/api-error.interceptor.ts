import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TimeoutError, throwError } from 'rxjs';
import { catchError, switchMap, timeout } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { AUTH_PATHS } from '../api/auth-api';
import { AuthService } from '../services/auth.service';

/**
 * For every API call:
 *  - no answer within environment.requestTimeoutMs -> fails with a clear "taking too long" error
 *    (status 0, so screens show their error state with a Retry button)
 *  - 401 -> the session is over: sign out and go to the login page (once, even if several calls fail together)
 * Other errors (400, 403, 404, 500) pass through for the screen to show.
 */
export const apiErrorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBaseUrl)) return next(req);
  const auth = inject(AuthService);

  return next(req).pipe(
    timeout({ first: environment.requestTimeoutMs }),
    catchError((err: unknown) => {
      if (err instanceof TimeoutError) {
        return throwError(
          () =>
            new HttpErrorResponse({
              status: 0,
              url: req.url,
              statusText: 'Timeout',
              error: { message: 'The server is taking too long to respond. Please try again.' }
            })
        );
      }
      const expired = err instanceof HttpErrorResponse && err.status === 401;
      // A 401 from login / refresh is a wrong credential, not an expired session.
      const isSignIn = req.url.endsWith(AUTH_PATHS.login) || req.url.endsWith(AUTH_PATHS.refresh);
      // A test session is rejected by the real API: show the error, but stay signed in.
      if (!expired || isSignIn || !auth.currentUser() || auth.isTestSession()) return throwError(() => err);

      // Try the refresh token once, then repeat the request.
      return auth.refreshSession().pipe(
        catchError(() => {
          auth.handleSessionExpired();
          return throwError(() => err);
        }),
        switchMap((token) => next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })))
      );
    })
  );
};
