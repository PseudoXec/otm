/** Helpers for responses whose shape the OpenAPI spec does not describe. Every read has a safe default. */
export type Json = Record<string, unknown>;

/** The list inside a response that may be a bare array or wrapped as { items | data | result | ... }. */
export function listOf(body: unknown, ...keys: string[]): Json[] {
  if (Array.isArray(body)) return body as Json[];
  const o = (body ?? {}) as Json;
  for (const k of ['items', 'data', 'result', ...keys]) {
    const v = o[k];
    if (Array.isArray(v)) return v as Json[];
  }
  return [];
}

export function str(o: Json, ...keys: string[]): string {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'string' && v) return v;
    if (typeof v === 'number') return String(v);
  }
  return '';
}

export function bool(o: Json, ...keys: string[]): boolean | undefined {
  for (const k of keys) {
    if (typeof o[k] === 'boolean') return o[k] as boolean;
  }
  return undefined;
}

/** A count that may arrive as 5, "5", { count: 5 } or { unreadCount: 5 }. */
export function countOf(body: unknown): number {
  if (typeof body === 'number') return body;
  if (typeof body === 'string' && /^\d+$/.test(body)) return Number(body);
  const o = (body ?? {}) as Json;
  for (const k of ['count', 'unreadCount', 'unread', 'total', 'totalCount']) {
    if (typeof o[k] === 'number') return o[k] as number;
  }
  return 0;
}
