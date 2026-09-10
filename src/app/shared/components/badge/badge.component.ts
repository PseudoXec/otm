import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-badge',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span class="badge" [ngClass]="badgeClass">
      <span class="dot" *ngIf="showDot"></span>
      {{ label }}
    </span>
  `,
  styles: [`
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.25rem 0.65rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.01em;
      white-space: nowrap;
      transition: all 0.15s ease;
    }

    .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background-color: currentColor;
    }

    .badge-success {
      background-color: #dcfce7;
      color: #15803d;
      border: 1px solid #bbf7d0;
    }

    .badge-warning {
      background-color: #fef3c7;
      color: #b45309;
      border: 1px solid #fde68a;
    }

    .badge-danger {
      background-color: #fee2e2;
      color: #b91c1c;
      border: 1px solid #fecaca;
    }

    .badge-info {
      background-color: #e0f2fe;
      color: #0369a1;
      border: 1px solid #bae6fd;
    }

    .badge-primary {
      background-color: #d1f2e8;
      color: #00796b;
      border: 1px solid #a7f3d0;
    }

    .badge-neutral {
      background-color: #f1f5f9;
      color: #475569;
      border: 1px solid #e2e8f0;
    }
  `]
})
export class BadgeComponent {
  @Input({ required: true }) label: string = '';
  @Input() variant?: 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral';
  @Input() showDot: boolean = false;

  get badgeClass(): string {
    if (this.variant) {
      return `badge-${this.variant}`;
    }

    const text = (this.label || '').toLowerCase();
    if (text.includes('active') || text.includes('complete') || text.includes('passed') || text.includes('claimed') || text.includes('eligible')) {
      return 'badge-success';
    }
    if (text.includes('pending') || text.includes('review') || text.includes('in progress')) {
      return 'badge-warning';
    }
    if (text.includes('rejected') || text.includes('disqualified') || text.includes('failed') || text.includes('not eligible')) {
      return 'badge-danger';
    }
    if (text.includes('examination') || text.includes('upcoming') || text.includes('uploaded')) {
      return 'badge-info';
    }
    if (text.includes('hold')) {
      return 'badge-neutral';
    }
    return 'badge-primary';
  }
}
