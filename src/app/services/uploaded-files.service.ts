import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { ApiClient } from '../api/api-client';
import { OTM } from '../api/otm';

/**
 * Uploads picked files to /api/Otm/files. Records store "id|file name"; screens only show the name.
 */
@Injectable({ providedIn: 'root' })
export class UploadedFiles {
  private readonly api = inject(ApiClient);
  private readonly picked = new Map<string, File>();
  private readonly urls = new Map<string, string>();
  private readonly refs = new Map<string, string>();

  remember(file: File): void {
    const old = this.urls.get(file.name);
    if (old) URL.revokeObjectURL(old);
    this.picked.set(file.name, file);
    this.refs.delete(file.name);
    this.urls.set(file.name, URL.createObjectURL(file));
  }

  /** Stored reference -> the name to show. Two different files with one name stay apart. */
  nameOf(ref: string): string {
    const [id, ...rest] = ref.split('|');
    let name = rest.join('|') || id;
    if (this.refs.has(name) && this.refs.get(name) !== ref) name = `${name} (${id.slice(0, 6)})`;
    this.refs.set(name, ref);
    return name;
  }

  /** The value to save for a shown name: uploads the file first if it was just picked. */
  store(name?: string): Observable<string | null> {
    if (!name) return of(null);
    const known = this.refs.get(name);
    const file = this.picked.get(name);
    if (known || !file) return of(known ?? name);
    const body = new FormData();
    body.append('File', file);
    return this.api.post<{ id: string; originalName: string }>(`${OTM}/files`, body).pipe(
      map((r) => `${r.id}|${r.originalName}`),
      tap((ref) => this.refs.set(name, ref))
    );
  }

  urlFor(name: string): string | undefined {
    const local = this.urls.get(name);
    if (local) return local;
    const id = this.refs.get(name)?.split('|')[0];
    return id ? `${environment.apiBaseUrl}${OTM}/files/${encodeURIComponent(id)}` : undefined;
  }
}
