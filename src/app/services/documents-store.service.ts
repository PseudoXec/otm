import { Injectable, inject, signal } from '@angular/core';
import { ApiClient } from '../api/api-client';
import { toApiError } from '../api/api-error';
import { OTM, OtmPaged, isoDay } from '../api/otm';
import { DocumentEntry, DocumentEntryInput, DocumentKind } from '../models/travel-order.models';
import { ToastService } from './toast.service';

interface EntryDto { id: number; kind: string; dateDue?: string | null; title: string; particulars?: string | null; amount?: number | null }
const toEntry = (d: EntryDto): DocumentEntry => ({
  id: String(d.id), kind: d.kind.toLowerCase() as DocumentKind, dateIso: isoDay(d.dateDue), title: d.title, particulars: d.particulars ?? '', amount: Number(d.amount ?? 0)
});
const body = (kind: DocumentKind, i: DocumentEntryInput) => ({ kind, dateDue: i.dateIso || null, title: i.title, particulars: i.particulars, amount: i.amount });

/** The Ongoing / Outgoing / Cheque entries, stored at /api/Otm/document-entries. */
@Injectable({ providedIn: 'root' })
export class DocumentsStore {
  private readonly api = inject(ApiClient);
  private readonly toast = inject(ToastService);
  private readonly url = `${OTM}/document-entries`;
  private readonly _entries = signal<DocumentEntry[]>([]);
  readonly entries = this._entries.asReadonly();

  constructor() {
    this.load(1);
  }

  private load(page: number): void {
    this.api.get<OtmPaged<EntryDto>>(this.url, { PageNumber: page, PageSize: 100 }).subscribe({
      next: (r) => {
        const rows = (r.items ?? []).map(toEntry);
        this._entries.update((l) => (page === 1 ? rows : [...l, ...rows]));
        if (page < Math.min(r.totalPages ?? 1, 10)) this.load(page + 1);
      },
      error: (e) => this.fail(e)
    });
  }

  add(kind: DocumentKind, input: DocumentEntryInput): void {
    this.api.post<EntryDto>(this.url, body(kind, input)).subscribe({
      next: (d) => this._entries.update((l) => [toEntry(d), ...l]),
      error: (e) => this.fail(e)
    });
  }

  update(id: string, input: DocumentEntryInput): void {
    const kind = this._entries().find((e) => e.id === id)?.kind;
    if (!kind) return;
    this.api.put<EntryDto>(`${this.url}/${encodeURIComponent(id)}`, body(kind, input)).subscribe({
      next: (d) => this._entries.update((l) => l.map((e) => (e.id === id ? toEntry(d) : e))),
      error: (e) => this.fail(e)
    });
  }

  remove(id: string): void {
    this.api.delete<void>(`${this.url}/${encodeURIComponent(id)}`).subscribe({
      next: () => this._entries.update((l) => l.filter((e) => e.id !== id)),
      error: (e) => this.fail(e)
    });
  }

  private fail(e: unknown): void {
    this.toast.show('error', toApiError(e).message);
  }
}
