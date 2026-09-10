import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-backdrop" *ngIf="isOpen" (click)="onBackdropClick($event)">
      <div class="modal-dialog" [ngStyle]="{ 'max-width': maxWidth }">
        <!-- Header -->
        <div class="modal-header">
          <div class="header-text">
            <h2 class="modal-title">{{ title }}</h2>
            <p class="modal-subtitle" *ngIf="subtitle">{{ subtitle }}</p>
          </div>
          <button type="button" class="btn-close" (click)="closeModal()" aria-label="Close">
            ✕
          </button>
        </div>

        <!-- Body Content -->
        <div class="modal-body">
          <ng-content select="[modal-body]"></ng-content>
        </div>

        <!-- Footer Actions -->
        <div class="modal-footer">
          <ng-content select="[modal-footer]"></ng-content>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .modal-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(4px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      animation: fadeIn 0.18s ease-out;
    }

    .modal-dialog {
      background: #ffffff;
      border-radius: 16px;
      width: 100%;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
      border: 1px solid #e2e8f0;
      overflow: hidden;
      animation: slideUp 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .modal-header {
      padding: 1.5rem 1.75rem 1.25rem;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1px solid #f1f5f9;
    }

    .modal-title {
      font-size: 1.35rem;
      font-weight: 800;
      color: #00796b;
      line-height: 1.2;
    }

    .modal-subtitle {
      font-size: 0.8125rem;
      color: #64748b;
      margin-top: 0.25rem;
    }

    .btn-close {
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      color: #94a3b8;
      font-size: 1.1rem;
      transition: all 0.15s ease;

      &:hover {
        background-color: #f1f5f9;
        color: #1e293b;
      }
    }

    .modal-body {
      padding: 1.5rem 1.75rem;
      overflow-y: auto;
      flex: 1;
    }

    .modal-footer {
      padding: 1rem 1.75rem 1.5rem;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      background-color: #fafbfc;
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes slideUp {
      from {
        opacity: 0;
        transform: translateY(16px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }
  `]
})
export class ModalComponent {
  @Input({ required: true }) isOpen: boolean = false;
  @Input({ required: true }) title: string = '';
  @Input() subtitle?: string;
  @Input() maxWidth: string = '640px';
  @Input() closeOnBackdrop: boolean = true;

  @Output() closed = new EventEmitter<void>();

  closeModal(): void {
    this.closed.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if (this.closeOnBackdrop && event.target === event.currentTarget) {
      this.closeModal();
    }
  }
}
