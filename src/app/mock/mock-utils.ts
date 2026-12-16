import { Paginated } from '../models/api.models';

/** Applies search, sort and paging to a mock list, exactly as a real list endpoint would. */
export function paginate<T extends object>(
  all: readonly T[],
  params: Record<string, string>,
  searchKeys: readonly (keyof T)[]
): Paginated<T> {
  const page = Math.max(1, Number(params['page']) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params['pageSize']) || 10));
  const q = (params['search'] ?? '').trim().toLowerCase();
  const sortBy = params['sortBy'] as keyof T | undefined;
  const dir = params['sortDir'] === 'desc' ? -1 : 1;

  let rows = all.filter((row) => {
    // every other query param that matches a field is an exact-match filter
    for (const [k, v] of Object.entries(params)) {
      if (['page', 'pageSize', 'search', 'sortBy', 'sortDir'].includes(k)) continue;
      if (k in row && String((row as Record<string, unknown>)[k]) !== v) return false;
    }
    return !q || searchKeys.some((k) => String(row[k] ?? '').toLowerCase().includes(q));
  });

  if (sortBy) {
    rows = [...rows].sort((a, b) => {
      const x = a[sortBy] as unknown as string | number;
      const y = b[sortBy] as unknown as string | number;
      return (x > y ? 1 : x < y ? -1 : 0) * dir;
    });
  }

  const total = rows.length;
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize))
  };
}

/** Builds n realistic-looking rows for pagination testing (50+ rows). */
export function seedRows<T>(n: number, make: (i: number) => T): T[] {
  return Array.from({ length: n }, (_, i) => make(i + 1));
}
