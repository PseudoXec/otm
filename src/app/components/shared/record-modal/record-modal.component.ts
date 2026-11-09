import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ModalComponent } from '../modal/modal.component';
import { IconComponent } from '../icon/icon.component';

export interface RecordField {
  label: string;
  value: string | number | null | undefined;
}

/**
 * One "view details" popup for any record (application batch, exam, exam batch, payout, payout batch).
 * Shows the key details, an optional slot for extra content, the main actions for that record
 * (`primary` slot) and the Edit / Delete buttons, so list rows only need a name and one eye button.
 *
 *   <app-record-modal [isOpen]="open()" title="Batch 1" [fields]="fields()" (edit)="..." (remove)="..." (closed)="...">
 *     <button primary class="btn-primary">Assign</button>
 *   </app-record-modal>
 */
@Component({
  selector: 'app-record-modal',
  standalone: true,
  imports: [CommonModule, ModalComponent, IconComponent],
  template: `
    <app-modal [isOpen]="isOpen" [title]="title" [subtitle]="subtitle" [maxWidth]="maxWidth" (closed)="closed.emit()">
      <div modal-body>
        <dl class="rm-grid" *ngIf="fields.length">
          <div class="rm-item" *ngFor="let f of fields">
            <dt>{{ f.label }}</dt>
            <dd>{{ f.value === null || f.value === undefined || f.value === '' ? '—' : f.value }}</dd>
          </div>
        </dl>
        <ng-content></ng-content>
        <p class="rm-note" *ngIf="deleteBlockedReason">{{ deleteBlockedReason }}</p>
      </div>
      <div modal-footer class="rm-footer">
        <div class="rm-primary"><ng-content select="[primary]"></ng-content></div>
        <div class="rm-secondary">
          <button type="button" class="btn-secondary rm-btn" *ngIf="canEdit" (click)="edit.emit()">
            <app-icon name="edit"></app-icon> Edit
          </button>
          <button type="button" class="btn-danger rm-btn" *ngIf="canDelete" [disabled]="!!deleteBlockedReason" (click)="remove.emit()">
            <app-icon name="trash"></app-icon> Delete
          </button>
        </div>
      </div>
    </app-modal>
  `,
  styles: [`
    .rm-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-lg) var(--space-xl);
      margin: 0 0 var(--space-md); padding: 0;
    }
    .rm-item { display: flex; flex-direction: column; gap: var(--space-3xs); min-width: 0; }
    .rm-item dt { font-size: var(--font-size-2xs); font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--text-muted); }
    .rm-item dd { margin: 0; font-size: var(--font-size-base); font-weight: 600; color: var(--text-main); overflow-wrap: anywhere; }
    .rm-note { margin: var(--space-md) 0 0; font-size: var(--font-size-sm); color: var(--text-muted); }
    .rm-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-md); width: 100%; }
    .rm-primary { display: flex; flex-wrap: wrap; gap: var(--space-sm); }
    .rm-primary:empty { display: none; }
    .rm-secondary { display: flex; gap: var(--space-sm); margin-left: auto; }
    .rm-btn { display: inline-flex; align-items: center; gap: var(--space-xs); }
    .rm-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    @media (max-width: 600px) {
      .rm-footer { flex-direction: column; align-items: stretch; }
      .rm-primary > * { flex: 1 1 100%; justify-content: center; }
      .rm-secondary > * { flex: 1 1 0; justify-content: center; }
      .rm-primary { width: 100%; }
      .rm-secondary { width: 100%; margin-left: 0; }
    }
  `]
})
export class RecordModalComponent {
  @Input({ required: true }) isOpen = false;
  @Input({ required: true }) title = '';
  @Input() subtitle?: string;
  @Input() fields: RecordField[] = [];
  @Input() canEdit = true;
  @Input() canDelete = true;
  /** When set, Delete is disabled and this sentence explains why. */
  @Input() deleteBlockedReason = '';
  @Input() maxWidth = '520px';
  @Output() closed = new EventEmitter<void>();
  @Output() edit = new EventEmitter<void>();
  @Output() remove = new EventEmitter<void>();
}
