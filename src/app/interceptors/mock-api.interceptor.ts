import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { of, throwError, timer } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { MockControlService } from '../mock/mock-control.service';
import { matchMockRoute, mockError } from '../mock/mock-routes';
import { ApiErrorBody } from '../models/api.models';

const DEFAULT_MESSAGE: Record<number, string> = {
  400: 'Validation failed.',
  401: 'Your session has expired.',
  403: 'You do not have permission to do that.',
  404: 'Not found.',
  500: 'Internal server error.'
};

/**
 * When environment.useMocks is true, answers API calls from the registered mock
 * routes after environment.mockDelayMs. With useMocks false it does nothing, so
 * switching to the live backend is a one-line change in environment.ts.
 */
export const mockApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!environment.useMocks || !req.url.startsWith(environment.apiBaseUrl)) return next(req);

  const control = inject(MockControlService);
  const url = new URL(req.url);
  // Strip only a real base path: with none ("/"), the leading slash must stay.
  const basePath = new URL(environment.apiBaseUrl).pathname.replace(/\/$/, '');
  const path = url.pathname.slice(basePath.length) || '/';

  // Modules already moved to the real API skip the mock.
  if (environment.livePaths.some((p) => path.toLowerCase().startsWith(p.toLowerCase()))) return next(req);

  const respond = (status: number, body: unknown) =>
    timer(environment.mockDelayMs).pipe(
      mergeMap(() =>
        status >= 400
          ? throwError(() => new HttpErrorResponse({ status, url: req.url, error: body, statusText: String(status) }))
          : of(new HttpResponse({ status, url: req.url, body }))
      )
    );

  // 1) QA asked for a failure
  const forced = control.take();
  if (forced) {
    const body: ApiErrorBody = {
      message: forced.message ?? DEFAULT_MESSAGE[forced.status] ?? 'Request failed.',
      fieldErrors: forced.fieldErrors
    };
    return respond(forced.status, body);
  }

  // 2) normal route lookup
  const hit = matchMockRoute(req.method, path);
  if (!hit) return respond(404, mockError(404, `No mock for ${req.method} ${path}`).body);

  const params: Record<string, string> = { ...hit.pathParams };
  url.searchParams.forEach((v, k) => (params[k] = v)); // params written into the URL
  for (const k of req.params.keys()) params[k] = req.params.get(k) ?? ''; // params passed through HttpClient
  const result = hit.route.handler({ req, params, body: req.body });
  return respond(result.status ?? 200, result.body);
};
