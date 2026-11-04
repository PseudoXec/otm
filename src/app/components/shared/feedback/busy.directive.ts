import { Directive, input } from '@angular/core';

/**
 * Puts a spinner inside a button while work is running:
 *   <button [appBusy]="saving()" [disabled]="form.invalid || saving()">Save</button>
 * Styling lives in styles/_feedback.scss. The directive does not touch `disabled`,
 * so it never fights with a button's own [disabled] binding.
 */
@Directive({
  selector: '[appBusy]',
  standalone: true,
  host: {
    '[class.is-busy]': 'appBusy()',
    '[attr.aria-busy]': 'appBusy() ? "true" : null'
  }
})
export class BusyDirective {
  readonly appBusy = input<boolean>(false);
}
