import { Component, Input, computed, signal } from '@angular/core';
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
  selector: 'app-donut-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="donut-chart-container">
      <div class="chart-header">
        <h3>{{ title }}</h3>
      </div>

      <div class="chart-content">
        <div class="svg-wrapper">
          <svg viewBox="0 0 200 200" class="donut-svg">
            <circle
              class="donut-hole"
              cx="100"
              cy="100"
              r="70"
              fill="#ffffff"
            ></circle>
            <circle
              class="donut-ring"
              cx="100"
              cy="100"
              r="70"
              fill="transparent"
              stroke="#f3f4f6"
              stroke-width="36"
            ></circle>

            <ng-container *ngFor="let slice of computedSlices(); let i = index">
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

            <!-- Center Text -->
            <text x="100" y="96" text-anchor="middle" class="center-count">
              {{ hoveredSlice() ? (hoveredSlice()?.count | number) : (totalCount() | number) }}
            </text>
            <text x="100" y="114" text-anchor="middle" class="center-label">
              {{ hoveredSlice() ? hoveredSlice()?.barangay : 'Total Scholars' }}
            </text>
            <text *ngIf="hoveredSlice()" x="100" y="128" text-anchor="middle" class="center-sub">
              {{ hoveredSlice()?.percentage }}%
            </text>
          </svg>
        </div>

        <!-- Legend -->
        <div class="legend-grid">
          <div
            *ngFor="let item of data"
            class="legend-item"
            [class.active]="hoveredSlice()?.barangay === item.barangay"
            (mouseenter)="hoveredSlice.set(findSlice(item.barangay))"
            (mouseleave)="hoveredSlice.set(null)"
          >
            <span class="legend-dot" [style.background-color]="item.color"></span>
            <span class="legend-text">{{ item.barangay }}</span>
            <span class="legend-percent">{{ item.percentage }}%</span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .donut-chart-container {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 1.5rem;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.02);
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .chart-header {
      text-align: center;
      margin-bottom: 1.25rem;

      h3 {
        font-size: 1.05rem;
        font-weight: 700;
        color: #1f2937;
      }
    }

    .chart-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.5rem;
    }

    .svg-wrapper {
      position: relative;
      width: 220px;
      height: 220px;
    }

    .donut-svg {
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
    }

    .donut-segment {
      transition: stroke-width 0.2s ease, opacity 0.2s ease;
      cursor: pointer;

      &:hover {
        stroke-width: 40;
        opacity: 0.92;
      }
    }

    .center-count {
      transform: rotate(90deg);
      transform-origin: 100px 100px;
      font-size: 1.35rem;
      font-weight: 800;
      fill: #1f2937;
    }

    .center-label {
      transform: rotate(90deg);
      transform-origin: 100px 100px;
      font-size: 0.72rem;
      font-weight: 500;
      fill: #6b7280;
    }

    .center-sub {
      transform: rotate(90deg);
      transform-origin: 100px 100px;
      font-size: 0.72rem;
      font-weight: 700;
      fill: #00796b;
    }

    .legend-grid {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.75rem 1.25rem;
      width: 100%;
      max-width: 500px;
      margin-top: 0.5rem;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      font-size: 0.78rem;
      color: #4b5563;
      padding: 0.2rem 0.5rem;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.15s ease;

      &.active, &:hover {
        background-color: #f1f5f9;
        color: #111827;
        font-weight: 600;
      }
    }

    .legend-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .legend-text {
      white-space: nowrap;
    }

    .legend-percent {
      color: #6b7280;
      font-weight: 600;
      font-size: 0.72rem;
    }
  `]
})
export class DonutChartComponent {
  @Input() title: string = 'Total Active Scholars per Baranggay';
  @Input() data: BarangayStat[] = [];

  readonly hoveredSlice = signal<SvgSlice | null>(null);

  readonly totalCount = computed(() => {
    return this.data.reduce((sum, item) => sum + item.count, 0);
  });

  // Circumference for r = 70 is 2 * PI * 70 = ~439.82
  private readonly circumference = 2 * Math.PI * 70;

  readonly computedSlices = computed<SvgSlice[]>(() => {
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
        dashOffset: dashOffset
      };
    });
  });

  findSlice(barangay: string): SvgSlice | null {
    return this.computedSlices().find((s) => s.barangay === barangay) || null;
  }
}
