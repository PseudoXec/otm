import { AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';

/**
 * Lets a data table turn into stacked cards on phones (the CSS lives in `_global-components.scss`).
 * It copies each column header into a `data-label` on the cells below it, so rows added later by
 * `*ngFor`, paging or filtering are labelled too, and it restores table roles that `display: block`
 * would otherwise strip for screen readers.
 *
 * Applied automatically to `table.meap-table` and `table.task-table`; just import the directive.
 */
@Directive({
  selector: 'table.meap-table, table.task-table',
  standalone: true,
  host: { class: 'stack-table', role: 'table' }
})
export class StackTableDirective implements AfterViewInit, OnDestroy {
  private readonly table = inject<ElementRef<HTMLTableElement>>(ElementRef).nativeElement;
  private observer?: MutationObserver;

  ngAfterViewInit(): void {
    // Page tables collapse to name + actions on phones (details live in the view modal);
    // tables inside a dialog keep every field.
    if (!this.table.closest('.modal-panel, app-modal, [role="dialog"]')) this.table.classList.add('stack-compact');
    this.sync();
    if (typeof MutationObserver === 'undefined') return;
    // child list only: setting attributes below must not re-trigger this
    this.observer = new MutationObserver(() => this.sync());
    this.observer.observe(this.table, { childList: true, subtree: true, characterData: true });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  private sync(): void {
    const headRows = this.table.tHead?.rows;
    const headers = headRows?.length
      ? Array.from(headRows[headRows.length - 1].cells).map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim())
      : [];
    this.table.tHead?.setAttribute('role', 'rowgroup');
    Array.from(this.table.tBodies).forEach((b) => b.setAttribute('role', 'rowgroup'));
    Array.from(headRows ?? []).forEach((r) => {
      r.setAttribute('role', 'row');
      Array.from(r.cells).forEach((c) => c.setAttribute('role', 'columnheader'));
    });
    for (const body of Array.from(this.table.tBodies)) {
      for (const row of Array.from(body.rows)) {
        row.setAttribute('role', 'row');
        let col = 0;
        for (const cell of Array.from(row.cells)) {
          cell.setAttribute('role', 'cell');
          const raw = cell.colSpan > 1 ? '' : (headers[col] ?? '');
          const label = /^actions?$/i.test(raw) ? '' : raw; // action column gets no label, it renders as a button row
          if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label);
          col += cell.colSpan || 1;
        }
      }
    }
  }
}
