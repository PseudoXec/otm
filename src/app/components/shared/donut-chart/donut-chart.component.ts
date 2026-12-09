import { ChangeDetectionStrategy, Component, Input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BarangayStat } from '../../../models/scholarship.models';

interface SvgSlice {
  barangay: string;
  count: number;
  percentage: number;
  color: string;
  dashArray: string;
  dashOffset: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-donut-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="donut-chart-container">
      <div class="chart-header">
        <h3>{{ title }}</h3>
        @if (data.length && !loading) {
          <span class="chart-total">{{ totalCount() | number }} total</span>
        }
      </div>

      @if (loading) {
        <div class="chart-content" role="status" aria-label="Loading chart">
          <div class="svg-wrapper"><span class="skeleton skeleton-ring"></span></div>
          <div class="legend-grid">
            @for (n of [0, 1, 2, 3]; track n) {
              <div class="legend-item"><span class="skeleton legend-dot"></span><span class="skeleton skeleton-line" style="flex:1"></span></div>
            }
          </div>
        </div>
      } @else {
      <div class="chart-content">
        <div class="svg-wrapper">
          <svg viewBox="0 0 200 200" class="donut-svg">
            <circle class="donut-hole" cx="100" cy="100" r="70" fill="#ffffff"></circle>
            <circle
              class="donut-ring"
              cx="100"
              cy="100"
              r="70"
              fill="transparent"
              stroke="#f3f4f6"
              stroke-width="36"
            ></circle>

            @for (slice of computedSlices(); track slice; let i = $index) {
              <ng-container>
                <circle
                  class="donut-segment"
                  cx="100"
                  cy="100"
                  r="70"
                  fill="transparent"
                  [attr.stroke]="slice.color"
                  stroke-width="36"
                  [attr.stroke-dasharray]="slice.dashArray"
                  [attr.stroke-dashoffset]="slice.dashOffset"
                  (mouseenter)="hoveredSlice.set(slice)"
                  (mouseleave)="hoveredSlice.set(null)"
                ></circle>
              </ng-container>
            }

            <!-- Center Text -->
            <text x="100" y="96" text-anchor="middle" class="center-count">
              {{ hoveredSlice() ? (hoveredSlice()?.count | number) : (totalCount() | number) }}
            </text>
            <text x="100" y="114" text-anchor="middle" class="center-label">
              {{ hoveredSlice() ? hoveredSlice()?.barangay : 'Total Scholars' }}
            </text>
            @if (hoveredSlice()) {
              <text x="100" y="128" text-anchor="middle" class="center-sub">
                {{ hoveredSlice()?.percentage }}%
              </text>
            }
          </svg>
        </div>

        <!-- Legend -->
        @if (!data.length) {
          <p class="chart-empty">
            No scholar data to display yet. Counts per barangay will appear here once scholars are
            enrolled.
          </p>
        }
        @if (data.length) {
          <div class="legend-grid">
            @for (item of data; track item) {
              <div
                class="legend-item"
                [class.active]="hoveredSlice()?.barangay === item.barangay"
                (mouseenter)="hoveredSlice.set(findSlice(item.barangay))"
                (mouseleave)="hoveredSlice.set(null)"
              >
                <span class="legend-dot" [style.background-color]="item.color"></span>
                <span class="legend-text">{{ item.barangay }}</span>
                <span class="legend-percent">{{ item.percentage }}%</span>
              </div>
            }
          </div>
        }
      </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        height: 100%;
      }

      .donut-chart-container {
        container-type: inline-size;
        background: var(--bg-card);
        border: 1px solid var(--border-color);
        border-radius: var(--radius-xl);
        padding: var(--space-2xl);
        box-shadow: var(--shadow-card);
        display: flex;
        flex-direction: column;
        height: 100%;
      }

      .chart-header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--space-lg);
        margin-bottom: var(--space-2xl);
        padding-bottom: var(--space-lg);
        border-bottom: 1px solid var(--border-subtle);

        h3 {
          font-size: var(--font-size-title-sm);
          font-weight: 700;
          letter-spacing: -0.01em;
          color: var(--text-slate-900);
        }
      }

      .chart-total {
        flex-shrink: 0;
        padding: 0.2rem 0.65rem;
        border-radius: var(--radius-full);
        background: var(--color-primary-soft);
        color: var(--color-primary-dark);
        font-size: var(--font-size-xs);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }

      .chart-content {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--space-2xl);
        flex: 1;
      }

      .svg-wrapper {
        position: relative;
        width: min(100%, 240px);
        aspect-ratio: 1;
        flex-shrink: 0;
      }

      .donut-svg {
        width: 100%;
        height: 100%;
        transform: rotate(-90deg);
      }

      .donut-segment {
        transition:
          stroke-width 0.2s ease,
          opacity 0.2s ease;
        cursor: pointer;
        &:hover {
          stroke-width: 40;
          opacity: 0.92;
        }
      }

      .center-count {
        transform: rotate(90deg);
        transform-origin: 100px 100px;
        font-size: var(--font-size-3xl);
        font-weight: 800;
        fill: var(--text-slate-900);
      }
      .center-label {
        transform: rotate(90deg);
        transform-origin: 100px 100px;
        font-size: var(--font-size-caption);
        font-weight: 500;
        fill: var(--text-muted);
      }
      .center-sub {
        transform: rotate(90deg);
        transform-origin: 100px 100px;
        font-size: var(--font-size-caption);
        font-weight: 700;
        fill: var(--color-primary);
      }

      .chart-empty {
        max-width: 34ch;
        text-align: center;
        font-size: var(--font-size-sm);
        line-height: 1.5;
        color: var(--text-muted);
      }

      .legend-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: var(--space-2xs) var(--space-lg);
        width: 100%;
      }

      .legend-item {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        min-width: 0;
        padding: var(--space-sm) 0.65rem;
        border-radius: var(--radius-md);
        font-size: var(--font-size-sm);
        color: var(--text-gray-600);
        cursor: pointer;
        transition:
          background-color 0.15s ease,
          color 0.15s ease;

        &.active,
        &:hover {
          background: var(--color-primary-subtle);
          color: var(--text-gray-900);
        }
        &.active .legend-text {
          font-weight: 700;
        }
      }

      .legend-dot {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        flex-shrink: 0;
      }
      .legend-text {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .legend-percent {
        color: var(--text-muted);
        font-weight: 700;
        font-size: var(--font-size-xs);
        font-variant-numeric: tabular-nums;
      }

      /* Wide panel: ring on the left, legend as a list on the right */
      @container (min-width: 560px) {
        .chart-content {
          flex-direction: row;
          align-items: center;
          gap: var(--space-5xl);
        }
        .legend-grid {
          grid-template-columns: 1fr;
          flex: 1;
          align-content: center;
        }
        .chart-empty {
          text-align: left;
        }
      }
    `,
  ],
})
export class DonutChartComponent {
  @Input() title: string = 'Total Active Scholars per Baranggay';
  @Input() data: BarangayStat[] = [];
  /** Shows a skeleton ring + legend instead of the empty message while loading. */
  @Input() loading: boolean = false;

  readonly hoveredSlice = signal<SvgSlice | null>(null);

  // Methods (not computed): `data` is a plain @Input, so a computed() would never refresh when it changes.
  totalCount(): number {
    return this.data.reduce((sum, item) => sum + item.count, 0);
  }

  // Circumference for r = 70 is 2 * PI * 70 = ~439.82
  private readonly circumference = 2 * Math.PI * 70;

  computedSlices(): SvgSlice[] {
    const total = this.data.reduce((sum, d) => sum + d.percentage, 0) || 100;
    let accumulatedOffset = 0;

    return this.data.map((item) => {
      const sliceLength = (item.percentage / total) * this.circumference;
      const gapLength = this.circumference - sliceLength;
      const dashOffset = -accumulatedOffset;

      accumulatedOffset += sliceLength;

      return {
        barangay: item.barangay,
        count: item.count,
        percentage: item.percentage,
        color: item.color,
        dashArray: `${sliceLength} ${gapLength}`,
        dashOffset: dashOffset,
      };
    });
  }

  findSlice(barangay: string): SvgSlice | null {
    return this.computedSlices().find((s) => s.barangay === barangay) || null;
  }
}
