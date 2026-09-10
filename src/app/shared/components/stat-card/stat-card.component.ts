import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-stat-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="stat-card" [class.highlight]="highlight">
      <div class="stat-title">{{ title }}</div>
      <div class="stat-value">{{ formattedValue }}</div>
      <div class="stat-subtitle" *ngIf="subtitle">{{ subtitle }}</div>
    </div>
  `,
  styles: [`
    .stat-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 1.5rem 1.25rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;
      min-height: 140px;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.02), 0 1px 2px rgba(0, 0, 0, 0.04);
      transition: transform 0.15s ease, box-shadow 0.15s ease;

      &:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 16px rgba(0, 0, 0, 0.04);
      }
    }

    .stat-title {
      font-size: 0.875rem;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 0.75rem;
      letter-spacing: -0.01em;
      text-transform: capitalize;
    }

    .stat-value {
      font-size: 2.25rem;
      font-weight: 800;
      color: #00796b;
      line-height: 1.1;
      letter-spacing: -0.02em;
    }

    .stat-subtitle {
      font-size: 0.75rem;
      color: #6b7280;
      margin-top: 0.5rem;
    }

    .highlight .stat-value {
      color: #0d9488;
    }
  `]
})
export class StatCardComponent {
  @Input({ required: true }) title: string = '';
  @Input({ required: true }) value: string | number = '';
  @Input() subtitle?: string;
  @Input() highlight: boolean = false;

  get formattedValue(): string {
    if (typeof this.value === 'number') {
      return this.value.toLocaleString();
    }
    return this.value;
  }
}
