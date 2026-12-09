import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { errorMessage } from '../../../api/form-errors';

/**
 * The message under a form field: shows once the field has been touched or edited, or as soon as the
 * server rejects it.
 *   <input formControlName="email" />  <app-field-error [control]="form.controls.email" />
 * It is set to Eager (check-always) on purpose: a form control changes without Angular being told, so an
 * OnPush component would not refresh when the field is touched or its error changes.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-field-error',
  standalone: true,
  template: `
    @if (message; as m) {
      <span class="field-error" role="alert">{{ m }}</span>
    }
  `,
  styles: [
    `
      .field-error {
        display: block;
        margin-top: var(--space-2xs, 0.25rem);
        color: var(--color-danger-dark, #b91c1c);
        font-size: var(--font-size-label, 0.8rem);
        font-weight: 600;
        line-height: 1.3;
      }
    `,
  ],
})
export class FieldErrorComponent {
  @Input({ required: true }) control!: AbstractControl;

  get message(): string | null {
    const c = this.control;
    if (!c || !(c.touched || c.dirty || c.errors?.['server'])) return null;
    return errorMessage(c);
  }
}
