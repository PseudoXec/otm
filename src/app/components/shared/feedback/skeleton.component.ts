import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Shimmering placeholder lines for a table or list that is loading: `<app-skeleton [rows]="5" [cols]="4" />` */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-skeleton',
  standalone: true,
  template: `
    <div class="sk" role="status" aria-label="Loading">
      @for (r of rowList(); track r) {
        <div class="sk-row" [style.grid-template-columns]="'repeat(' + cols() + ', 1fr)'">
          @for (c of colList(); track c) { <span class="skeleton" [style.width.%]="widthFor(r, c)"></span> }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .sk { padding: var(--space-sm) var(--space-2xs); display: grid; gap: var(--space-lg); }
    .sk-row { display: grid; gap: var(--space-xl); align-items: center; }
  `]
})
export class SkeletonComponent {
  readonly rows = input<number>(4);
  readonly cols = input<number>(4);
  readonly rowList = computed(() => Array.from({ length: this.rows() }, (_, i) => i));
  readonly colList = computed(() => Array.from({ length: this.cols() }, (_, i) => i));
  /** Varied widths so it reads as text, not a grid of identical bars. */
  widthFor(r: number, c: number): number { return 45 + ((r * 7 + c * 13) % 5) * 11; }
}
