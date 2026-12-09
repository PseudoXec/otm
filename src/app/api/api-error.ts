import { HttpErrorResponse } from '@angular/common/http';
import { ApiError, ApiErrorBody, ApiErrorKind } from '../models/api.models';

const FALLBACK: Record<ApiErrorKind, string> = {
  validation: 'Please check the highlighted fields.',
  unauthorized: 'Your session has expired. Please sign in again.',
  forbidden: 'You do not have permission to do that.',
  'not-found': 'We could not find what you asked for.',
  server: 'Something went wrong on our side. Please try again.',
  offline: 'No internet connection. Check your network and try again.',
  timeout: 'The server is taking too long to respond. Please try again.',
  unknown: 'Something went wrong. Please try again.'
};

function kindOf(status: number): ApiErrorKind {
  if (status === 0) return 'offline';
  if (status === 400 || status === 422) return 'validation';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status >= 500) return 'server';
  return 'unknown';
}

/**
 * Thrown by services that keep an older `catch (e) { e.message }` contract. The message is the
 * server's readable message; `apiError` carries the status and any field errors.
 */
export class ApiRequestError extends Error {
  constructor(readonly apiError: ApiError) {
    super(apiError.message);
    this.name = 'ApiRequestError';
  }
}

/** Turns anything thrown by HttpClient into the one error shape the UI understands. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiRequestError) return err.apiError;
  if (err instanceof HttpErrorResponse) {
    const kind: ApiErrorKind = err.status === 0 && err.statusText === 'Timeout' ? 'timeout' : kindOf(err.status);
    const body = (err.error ?? {}) as Partial<ApiErrorBody> & { detail?: string; title?: string; errors?: Record<string, string[]> };
    // ASP.NET answers with ProblemDetails: detail / title, plus errors on validation failures.
    const problem = body.detail || Object.values(body.errors ?? {}).flat().join(' ') || body.title;
    // ASP.NET names fields in PascalCase ("FirstName"); the forms use camelCase control names.
    const fromErrors: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(body.errors ?? {})) {
      const name = k.replace(/^\$\./, '');
      if (name && Array.isArray(v)) fromErrors[name.charAt(0).toLowerCase() + name.slice(1)] = v;
    }
    return {
      kind,
      status: err.status,
      message: (typeof body.message === 'string' && body.message) || problem || FALLBACK[kind],
      fieldErrors: body.fieldErrors ?? (kind === 'validation' ? fromErrors : {}),
      retryable: kind === 'server' || kind === 'offline' || kind === 'timeout' || kind === 'unknown'
    };
  }
  const message = err instanceof Error && err.message ? err.message : FALLBACK.unknown;
  return { kind: 'unknown', status: -1, message, fieldErrors: {}, retryable: true };
}
