import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';

/** Full address of an API path, the way the app calls it. */
export const apiUrl = (path: string): string => environment.apiBaseUrl + path;

/** A page the way the real API sends it. */
export function paged<T>(
  items: T[],
  o: { pageNumber?: number; pageSize?: number; totalCount?: number; totalPages?: number } = {}
) {
  return {
    items,
    totalCount: o.totalCount ?? items.length,
    pageNumber: o.pageNumber ?? 1,
    pageSize: o.pageSize ?? 100,
    totalPages: o.totalPages ?? 1
  };
}

/** The one request made with this method to this path (fails the test if there is none, or more than one). */
export function take(http: HttpTestingController, method: string, path: string): TestRequest {
  return http.expectOne((r) => r.method === method && r.url === apiUrl(path), `${method} ${path}`);
}

/** Runs a call and returns the error it threw, or null when it worked. */
export const failure = (p: Promise<unknown>): Promise<unknown> => p.then(() => null, (e: unknown) => e);
