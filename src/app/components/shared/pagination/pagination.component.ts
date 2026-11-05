import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Data-driven pagination. Shows nothing when there is no data, a "Showing x–y of z"
 * summary when there is, and page buttons only when there is more than one page.
 */
@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [CommonModule],
  template: `
    <nav class="pager" *ngIf="total > 0" aria-label="Pagination">
      <span class="pager-info" aria-live="polite">
        Showing <strong>{{ from }}–{{ to }}</strong> of <strong>{{ total }}</strong>
      </span>

      <div class="pager-controls" *ngIf="totalPages > 1">
        <button
          type="button"
          class="pager-btn pager-nav"
          [disabled]="current === 1"
          (click)="go(current - 1)"
          aria-label="Previous page"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
        </button>

        <ng-container *ngFor="let p of pages; trackBy: trackIdx">
          <span *ngIf="p === 0" class="pager-gap">…</span>
          <button
            *ngIf="p !== 0"
            type="button"
            class="pager-btn"
            [class.active]="p === current"
            [attr.aria-current]="p === current ? 'page' : null"
            [attr.aria-label]="'Page ' + p"
            (click)="go(p)"
          >
            {{ p }}
          </button>
        </ng-container>

        <button
          type="button"
          class="pager-btn pager-nav"
          [disabled]="current === totalPages"
          (click)="go(current + 1)"
          aria-label="Next page"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </button>
      </div>
    </nav>
  `,
  styles: [`
    :host { display: block; }
    .pager {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: var(--space-md) var(--space-lg);
      padding: var(--space-lg) var(--space-2xl);
      border-top: 1px solid var(--bg-secondary);
    }
    .pager-info { font-size: var(--font-size-sm); color: var(--text-muted); }
    .pager-info strong { color: var(--text-main); font-weight: 700; }
    .pager-controls { display: flex; align-items: center; gap: var(--space-xs); margin-left: auto; }
    .pager-btn {
      min-width: 34px;
      height: 34px;
      padding: 0 0.6rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: 1.5px solid var(--border-color);
      border-radius: var(--radius-lg);
      background: var(--bg-card);
      color: var(--text-main);
      font: inherit;
      font-size: var(--font-size-sm);
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .pager-btn:hover:not(:disabled):not(.active) {
      border-color: var(--color-primary);
      color: var(--color-primary);
      background: var(--color-primary-subtle);
    }
    .pager-btn.active {
      background: var(--color-primary);
      border-color: var(--color-primary);
      color: var(--text-white);
      box-shadow: 0 4px 10px -3px rgba(0, 122, 108, 0.45);
      cursor: default;
    }
    .pager-btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .pager-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--color-primary-ring); }
    .pager-gap { padding: 0 var(--space-3xs); color: var(--text-muted); user-select: none; }
  `]
})
export class PaginationComponent {
  @Input() total = 0;
  @Input() page = 1;
  @Input() pageSize = 10;
  @Output() pageChange = new EventEmitter<number>();

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }
  get current(): number {
    return Math.min(Math.max(1, this.page), this.totalPages);
  }
  get from(): number {
    return (this.current - 1) * this.pageSize + 1;
  }
  get to(): number {
    return Math.min(this.current * this.pageSize, this.total);
  }

  /** Page numbers to render; 0 marks an ellipsis gap. */
  get pages(): number[] {
    const n = this.totalPages;
    const c = this.current;
    if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1);
    if (c <= 4) return [1, 2, 3, 4, 5, 0, n];
    if (c >= n - 3) return [1, 0, n - 4, n - 3, n - 2, n - 1, n];
    return [1, 0, c - 1, c, c + 1, 0, n];
  }

  trackIdx = (i: number) => i;

  go(p: number): void {
    const next = Math.min(Math.max(1, p), this.totalPages);
    if (next !== this.current) this.pageChange.emit(next);
  }
}
