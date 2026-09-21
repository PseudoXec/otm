import { HttpInterceptorFn } from '@angular/common/http';

/**
 * Functional HTTP Interceptor placeholder.
 * When real backend endpoints are plugged in, this will attach the Bearer token
 * to all outgoing API requests and handle 401 Unauthorized responses.
 */
// TODO(backend): Inject 'Authorization: Bearer <token>' header for all requests to environment.apiBaseUrl
// TODO(backend): Handle HTTP 401/403 responses globally (trigger auth refresh or logout)
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('victoria_meap_token');

  if (token) {
    const cloned = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    });
    return next(cloned);
  }

  return next(req);
};
