import { Injectable, signal } from '@angular/core';
import { Crumb } from '../components/shared/breadcrumbs/breadcrumbs.component';

/** A drill-down inside a section (e.g. one exam's batches) that should extend the page's breadcrumb trail. */
export interface TrailDrill {
  /** Sidebar section the drill-down belongs to. */
  section: string;
  /** Goes back to the section's list view (makes the section crumb clickable). */
  sectionAction: () => void;
  /** Crumbs after the section; the last one is the current page. */
  items: Crumb[];
}

/**
 * Lets a section component add its drill-down steps to the single trail shown in the page header,
 * instead of rendering a second breadcrumb of its own.
 */
@Injectable({ providedIn: 'root' })
export class PageTrailService {
  readonly drill = signal<TrailDrill | null>(null);

  set(d: TrailDrill): void {
    this.drill.set(d);
  }

  clear(): void {
    this.drill.set(null);
  }
}
