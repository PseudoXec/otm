import { Component, input } from '@angular/core';

/** Inline loading state for a section or table: `<app-spinner label="Loading applicants…" />` */
@Component({
  selector: 'app-spinner',
  standalone: true,
  template: `
    <div class="sp" role="status" aria-live="polite">
      <span class="spinner" aria-hidden="true"></span>
      @if (label()) { <span class="sp-label">{{ label() }}</span> }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .sp { display: flex; align-items: center; justify-content: center; gap: 0.65rem; padding: 2rem 1rem; color: var(--text-muted, #6b7280); font-size: 0.875rem; }
  `]
})
export class SpinnerComponent {
  readonly label = input<string>('Loading…');
}
