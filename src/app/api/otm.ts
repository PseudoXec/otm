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

/** "Nov 20, 2026" (or an ISO date) -> "2026-11-20"; empty when it cannot be read. */
export function labelToIso(label?: string | null): string {
  if (!label) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(label)) return label.slice(0, 10);
  const d = new Date(label.replace(/Sept\./i, 'Sep').replace(/\./g, ''));
  return isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "8:00 AM" / "2:30 pm" / "14:30" -> "14:30"; empty when it cannot be read. */
export function to24h(t?: string | null): string {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(t ?? '');
  if (!m) return '';
  let h = parseInt(m[1], 10);
  if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

/** "14:30" -> "2:30 PM"; empty when it cannot be read. */
export function to12h(t?: string | null): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
  if (!m) return '';
  const h = parseInt(m[1], 10);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}
