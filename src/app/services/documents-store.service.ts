import { Injectable, signal } from '@angular/core';
import { DocumentEntry, DocumentEntryInput, DocumentKind } from '../models/travel-order.models';

/**
 * Holds the Ongoing / Outgoing / Cheque entries in memory (starts empty), so they last until the page is reloaded.
 */
@Injectable({ providedIn: 'root' })
export class DocumentsStore {
  private seq = 0;
  private readonly _entries = signal<DocumentEntry[]>([]);
  readonly entries = this._entries.asReadonly();

  add(kind: DocumentKind, input: DocumentEntryInput): DocumentEntry {
    const entry: DocumentEntry = { id: String(++this.seq), kind, ...input };
    this._entries.update((l) => [entry, ...l]);
    return entry;
  }

  update(id: string, input: DocumentEntryInput): void {
    this._entries.update((l) => l.map((e) => (e.id === id ? { ...e, ...input } : e)));
  }

  remove(id: string): void {
    this._entries.update((l) => l.filter((e) => e.id !== id));
  }
}
