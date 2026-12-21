import { DialogDirective } from '../a11y/dialog.directive';
import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-modal',
  standalone: true,
  imports: [CommonModule, DialogDirective],
  template: `
    @if (isOpen) {
      <div class="modal-backdrop" (click)="onBackdropClick($event)">
        <div
          class="modal-dialog"
          [ngStyle]="{ 'max-width': maxWidth }"
          appDialog
          (dialogClose)="closeModal()"
        >
          <!-- Header -->
          <div class="modal-header">
            <div class="header-text">
              <h2 class="modal-title">{{ title }}</h2>
              @if (subtitle) {
                <p class="modal-subtitle">{{ subtitle }}</p>
              }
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
    }
  `,
  styles: [
    `
      .modal-backdrop {
        position: fixed;
        top: 0;
        left: 0;
        width: 100vw;
        height: 100vh;
        height: 100dvh;
        background: rgba(15, 23, 42, 0.55);
        backdrop-filter: blur(4px);
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-2xl);
        animation: fadeIn 0.18s ease-out;
      }

      .modal-dialog {
        background: var(--bg-card);
        border-radius: var(--radius-lg);
        width: 100%;
        max-height: 90vh;
        max-height: 90dvh;
        display: flex;
        flex-direction: column;
        box-shadow: var(--shadow-2xl);
        border: 1px solid var(--border-slate);
        overflow: hidden;
        animation: slideUp 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }

      .modal-header {
        padding: var(--space-2xl) var(--space-3xl) var(--space-xl);
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        border-bottom: 1px solid var(--border-light);
      }

      .modal-title {
        font-size: var(--heading-modal-size);
        font-weight: var(--heading-modal-weight);
        color: var(--text-slate-900);
        line-height: var(--line-height-heading);
      }

      .modal-subtitle {
        font-size: var(--font-size-base);
        color: var(--text-muted);
        margin-top: var(--space-2xs);
      }

      .btn-close {
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-md);
        color: var(--text-light);
        font-size: var(--font-size-title-2xs);
        transition: var(--transition-ui);

        &:hover {
          background-color: var(--bg-hover);
          color: var(--text-slate-800);
        }
      }

      .modal-body {
        padding: var(--space-2xl) var(--space-3xl);
        overflow-y: auto;
        flex: 1;
      }

      .modal-footer {
        padding: var(--space-lg) var(--space-3xl) var(--space-2xl);
        border-top: 1px solid var(--border-light);
        display: flex;
        justify-content: flex-end;
        gap: var(--space-md);
        background-color: var(--bg-secondary);
      }

      @keyframes fadeIn {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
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
    `,
  ],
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
