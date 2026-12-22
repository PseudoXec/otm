import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { toApiError } from './api-error';
import { isoDay, labelToIso, otmQuery, prettyDate, to12h, to24h, toPaginated } from './otm';

describe('OTM helpers', () => {
  it('turns app paging into API paging and drops empty values', () => {
    expect(otmQuery({ page: 2, pageSize: 20, search: '' }, { Module: 'Drivers', Outcome: undefined })).toEqual({
      PageNumber: 2, PageSize: 20, SearchTerm: undefined, Module: 'Drivers', Outcome: undefined
    });
  });

  it('turns an API page into the screen page, with safe defaults', () => {
    const p = toPaginated({ items: [{ n: 1 }], totalCount: 31, pageNumber: 2, pageSize: 10, totalPages: 4 }, (d) => d.n);
    expect(p).toEqual({ items: [1], total: 31, page: 2, pageSize: 10, totalPages: 4 });
    expect(toPaginated(undefined as never, (d: number) => d)).toEqual({ items: [], total: 0, page: 1, pageSize: 0, totalPages: 1 });
  });

  it('reads and writes dates', () => {
    expect(isoDay('2026-11-20T08:30:00')).toBe('2026-11-20');
    expect(isoDay(null)).toBe('');
    expect(prettyDate('2026-11-20')).toBe('Nov 20, 2026');
    expect(prettyDate('')).toBe('');
    expect(labelToIso('Nov 20, 2026')).toBe('2026-11-20');
    expect(labelToIso('Sept. 20, 2026')).toBe('2026-09-20');
    expect(labelToIso('2026-11-20T00:00:00')).toBe('2026-11-20');
    expect(labelToIso('not a date')).toBe('');
    expect(labelToIso(undefined)).toBe('');
  });

  it('converts between 12-hour and 24-hour times', () => {
    expect(to24h('8:00 AM')).toBe('08:00');
    expect(to24h('12:05 AM')).toBe('00:05');
    expect(to24h('12:30 PM')).toBe('12:30');
    expect(to24h('2:15 pm')).toBe('14:15');
    expect(to24h('14:15')).toBe('14:15');
    expect(to24h('soon')).toBe('');
    expect(to12h('08:00')).toBe('8:00 AM');
    expect(to12h('00:05')).toBe('12:05 AM');
    expect(to12h('12:30')).toBe('12:30 PM');
    expect(to12h('14:15')).toBe('2:15 PM');
    expect(to12h('')).toBe('');
  });
});

describe('ASP.NET validation errors', () => {
  it('maps PascalCase field names to the camelCase names the forms use', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { title: 'One or more validation errors occurred.', errors: { FirstName: ['Required.'], '$.birthDate': ['Bad date.'] } }
    });
    const e = toApiError(err);
    expect(e.fieldErrors).toEqual({ firstName: ['Required.'], birthDate: ['Bad date.'] });
  });
});
