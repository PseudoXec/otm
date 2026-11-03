/** Returns the slice of `list` for the given 1-based page (page is clamped to a valid range). */
export function paginate<T>(list: readonly T[], page: number, size: number): T[] {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return list.slice((current - 1) * size, current * size);
}
