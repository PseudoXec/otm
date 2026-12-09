import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../environments/environment';

/** Attaches the Bearer token to API calls. Refresh on 401 is in api-error.interceptor.ts. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('victoria_meap_token');

  if (token && req.url.startsWith(environment.apiBaseUrl)) {
    const cloned = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    });
    return next(cloned);
  }

  return next(req);
};
