import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Paginated, PageQuery } from '../models/api.models';

/**
 * The only place that talks to HttpClient. Feature services (travel orders,
 * scheduling, scholarship...) extend or inject this; components never do.
 * Paths are relative ("/travel-orders"); the base URL comes from environment.ts.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Observable<T> {
    return this.http.get<T>(this.base + path, { params: this.toParams(params) });
  }

  list<T>(path: string, query: PageQuery): Observable<Paginated<T>> {
    const { page, pageSize, search, sortBy, sortDir, filters } = query;
    return this.get<Paginated<T>>(path, { page, pageSize, search, sortBy, sortDir, ...filters });
  }

  post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(this.base + path, body);
  }

  /** For endpoints that may answer with plain text or nothing instead of JSON. */
  postText(path: string, body: unknown): Observable<string> {
    return this.http.post(this.base + path, body, { responseType: 'text' });
  }

  /** PUT for endpoints that answer with plain text or nothing. */
  putText(path: string, body: unknown = {}): Observable<string> {
    return this.http.put(this.base + path, body, { responseType: 'text' });
  }

  put<T>(path: string, body: unknown): Observable<T> {
    return this.http.put<T>(this.base + path, body);
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http.patch<T>(this.base + path, body);
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(this.base + path);
  }

  private toParams(p?: Record<string, string | number | boolean | undefined>): HttpParams {
    let out = new HttpParams();
    for (const [k, v] of Object.entries(p ?? {})) {
      if (v !== undefined && v !== null && v !== '') out = out.set(k, String(v));
    }
    return out;
  }
}
