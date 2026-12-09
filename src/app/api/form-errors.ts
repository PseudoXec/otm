import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';
import { EMAIL_RE, isValidPhone } from '../models/validation';
import { toApiError } from './api-error';

/** Empty is fine here (use Validators.required for that); a value that is present must be a valid PH mobile number. */
export const phoneValidator: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value ?? '').trim();
  return !v || isValidPhone(v) ? null : { phone: true };
};

/** Stricter than Validators.email: needs a dot after the @ (a@b is refused). */
export const emailFormat: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value ?? '').trim();
  return !v || EMAIL_RE.test(v) ? null : { emailFormat: true };
};

/** A text made only of spaces counts as empty. */
export const notBlank: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  typeof c.value === 'string' && c.value.length > 0 && !c.value.trim() ? { required: true } : null;

export const wholeNumber: ValidatorFn = (c: AbstractControl): ValidationErrors | null => {
  if (c.value === null || c.value === '') return null;
  return Number.isInteger(Number(c.value)) ? null : { wholeNumber: true };
};

/** The message to show under a control, or null when it is fine. */
export function errorMessage(c: AbstractControl): string | null {
  const e = c.errors;
  if (!e) return null;
  if (e['server']) return String(e['server']);
  if (e['required']) return 'This field is required.';
  if (e['maxlength']) return `Keep this under ${(e['maxlength'] as { requiredLength: number }).requiredLength} characters.`;
  if (e['emailFormat'] || e['email']) return 'Enter a valid email address.';
  if (e['phone']) return 'Enter a valid mobile number, e.g. 09171234567.';
  if (e['wholeNumber']) return 'Enter a whole number.';
  if (e['min']) return `Must be at least ${(e['min'] as { min: number }).min}.`;
  if (e['max']) return `Must be at most ${(e['max'] as { max: number }).max}.`;
  return 'Please check this field.';
}

/**
 * Puts the server's field errors onto the matching controls of a form. Returns true when at least one
 * landed on a field; when false, show the message as a toast instead. The error clears by itself the
 * next time the user edits that field (Angular re-runs the validators).
 */
export function applyServerErrors(form: FormGroup, err: unknown): boolean {
  let applied = false;
  for (const [key, messages] of Object.entries(toApiError(err).fieldErrors)) {
    const control = form.get(key);
    if (!control || !messages?.length) continue;
    control.setErrors({ ...(control.errors ?? {}), server: messages[0] });
    control.markAsTouched();
    applied = true;
  }
  return applied;
}
