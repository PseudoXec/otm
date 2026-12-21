import { Injectable } from '@angular/core';

/**
 * Keeps the files picked in this session so their links can open the real file in a new browser tab.
 * Memory only (like the rest of the demo data): after a reload only the file names remain.
 */
@Injectable({ providedIn: 'root' })
export class UploadedFiles {
  private readonly urls = new Map<string, string>();

  remember(file: File): void {
    const old = this.urls.get(file.name);
    if (old) URL.revokeObjectURL(old);
    this.urls.set(file.name, URL.createObjectURL(file));
  }

  urlFor(fileName: string): string | undefined {
    return this.urls.get(fileName);
  }
}
