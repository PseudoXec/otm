import { MutationResult, Paginated, PageQuery } from '../models/api.models';

/** Base path of every OTM endpoint on the real API. */
export const OTM = '/api/Otm';

/** Paged list as the real API returns it. */
export interface OtmPaged<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

/** App page query -> API query string (PageNumber, PageSize, SearchTerm + PascalCase filters). */
export function otmQuery(
  q: Pick<PageQuery, 'page' | 'pageSize' | 'search'>,
  extra: Record<string, string | number | boolean | undefined> = {}
): Record<string, string | number | boolean | undefined> {
  return { PageNumber: q.page, PageSize: q.pageSize, SearchTerm: q.search || undefined, ...extra };
}

/** API paged result -> the shape the screens use. */
export function toPaginated<D, T>(r: OtmPaged<D>, map: (d: D) => T): Paginated<T> {
  return {
    items: (r?.items ?? []).map(map),
    total: r?.totalCount ?? 0,
    page: r?.pageNumber ?? 1,
    pageSize: r?.pageSize ?? 0,
    totalPages: Math.max(1, r?.totalPages ?? 1)
  };
}

export const mutation = <T>(item: T, message = 'Saved.'): MutationResult<T> => ({ item, message });

/** "2026-11-20T00:00:00" -> "2026-11-20" */
export const isoDay = (v?: string | null): string => (v ?? '').slice(0, 10);

/** "2026-11-20" -> "Nov 20, 2026" */
export const prettyDate = (iso: string): string =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
