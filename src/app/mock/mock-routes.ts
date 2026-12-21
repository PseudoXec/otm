import { HttpRequest } from '@angular/common/http';
import { ApiErrorBody } from '../models/api.models';

export interface MockResult {
  status?: number;
  body: unknown;
}

export type MockHandler = (ctx: {
  req: HttpRequest<unknown>;
  params: Record<string, string>; // path params (:id) merged with the query string
  body: unknown;
}) => MockResult;

export interface MockRoute {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Path relative to apiBaseUrl, e.g. '/travel-orders/:id'. */
  path: string;
  handler: MockHandler;
}

/**
 * Every mock endpoint registers here. Feature services add their routes with
 * registerMockRoutes([...]) so the interceptor stays generic.
 */
const routes: MockRoute[] = [];

export function registerMockRoutes(list: MockRoute[]): void {
  routes.push(...list);
}

export function mockError(status: number, message: string, fieldErrors?: ApiErrorBody['fieldErrors']): MockResult {
  return { status, body: { message, fieldErrors } satisfies ApiErrorBody };
}

export function matchMockRoute(
  method: string,
  path: string
): { route: MockRoute; pathParams: Record<string, string> } | null {
  for (const route of routes) {
    if (route.method !== method) continue;
    const names: string[] = [];
    const re = new RegExp(
      '^' + route.path.replace(/:([A-Za-z]+)/g, (_, n: string) => (names.push(n), '([^/]+)')) + '/?$'
    );
    const m = re.exec(path);
    if (m) {
      const pathParams: Record<string, string> = {};
      names.forEach((n, i) => (pathParams[n] = decodeURIComponent(m[i + 1])));
      return { route, pathParams };
    }
  }
  return null;
}
