import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { FieldErrorComponent } from '../components/shared/feedback/field-error.component';
import { ApiRequestError, toApiError } from './api-error';
import { applyServerErrors, emailFormat, errorMessage, notBlank, phoneValidator, wholeNumber } from './form-errors';

const serverError = (fieldErrors: Record<string, string[]>) =>
  new ApiRequestError(toApiError(new HttpErrorResponse({ status: 400, error: { message: 'Please check the highlighted fields.', fieldErrors } })));

describe('form validators', () => {
  it('phone: empty is fine, valid PH mobile numbers pass, anything else fails', () => {
    const c = (v: string) => phoneValidator(new FormControl(v));
    expect(c('')).toBeNull();
    expect(c('09171234567')).toBeNull();
    expect(c('+63 917 123 4567')).toBeNull();
    expect(c('0917')).toEqual({ phone: true });
    expect(c('12345678901')).toEqual({ phone: true });
  });
  it('email needs a dot after the @', () => {
    const c = (v: string) => emailFormat(new FormControl(v));
    expect(c('ana@x.com')).toBeNull();
    expect(c('ana@x')).toEqual({ emailFormat: true });
    expect(c('not an email')).toEqual({ emailFormat: true });
  });
  it('notBlank treats spaces-only as empty; wholeNumber refuses decimals', () => {
    expect(notBlank(new FormControl('   '))).toEqual({ required: true });
    expect(notBlank(new FormControl('ok'))).toBeNull();
    expect(wholeNumber(new FormControl(75))).toBeNull();
    expect(wholeNumber(new FormControl(75.5))).toEqual({ wholeNumber: true });
  });
});

describe('errorMessage', () => {
  it('gives a plain-words message for each kind of problem', () => {
    const m = (validators: ValidatorFn[], v: unknown) => {
      const c = new FormControl(v, validators);
      return errorMessage(c);
    };
    expect(m([Validators.required], '')).toBe('This field is required.');
    expect(m([Validators.maxLength(5)], 'toolong')).toBe('Keep this under 5 characters.');
    expect(m([Validators.min(1)], 0)).toBe('Must be at least 1.');
    expect(m([Validators.max(100)], 101)).toBe('Must be at most 100.');
    expect(m([phoneValidator], '12')).toMatch(/valid mobile number/);
    expect(m([Validators.required], 'fine')).toBeNull();
  });
});

describe('applyServerErrors', () => {
  const make = () => new FormGroup({ email: new FormControl('a@b.co', [Validators.required]), name: new FormControl('Ana') });

  it('puts the server message on the matching field and touches it', () => {
    const f = make();
    expect(applyServerErrors(f, serverError({ email: ['An applicant with this email already exists.'] }))).toBe(true);
    expect(f.controls.email.invalid).toBe(true);
    expect(f.controls.email.touched).toBe(true);
    expect(errorMessage(f.controls.email)).toBe('An applicant with this email already exists.');
    expect(f.controls.name.valid).toBe(true);
  });

  it('clears by itself as soon as the user edits that field', () => {
    const f = make();
    applyServerErrors(f, serverError({ email: ['taken'] }));
    f.controls.email.setValue('other@b.co');
    expect(f.controls.email.valid).toBe(true);
  });

  it('returns false (so the caller shows a toast) when no field matches or there are no field errors', () => {
    const f = make();
    expect(applyServerErrors(f, serverError({ nonsense: ['x'] }))).toBe(false);
    expect(applyServerErrors(f, new Error('boom'))).toBe(false);
    expect(f.valid).toBe(true);
  });
});

@Component({ changeDetection: ChangeDetectionStrategy.Eager, standalone: true, imports: [FieldErrorComponent], template: `<app-field-error [control]="ctrl" />` })
class Host {
  ctrl = new FormControl('', [Validators.required]);
}

describe('FieldErrorComponent', () => {
  it('stays quiet until the field is touched or edited, then shows the message', () => {
    const f = TestBed.createComponent(Host);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('.field-error')).toBeNull(); // untouched: no nagging
    f.componentInstance.ctrl.markAsTouched();
    f.changeDetectorRef.markForCheck(); // what a real blur or keystroke does: tells Angular this view needs a look
    f.detectChanges();
    expect(el.querySelector('.field-error')?.textContent).toContain('required');
    f.componentInstance.ctrl.setValue('hello');
    f.changeDetectorRef.markForCheck();
    f.detectChanges();
    expect(el.querySelector('.field-error')).toBeNull();
  });

  it('shows a server error straight away, even on an untouched field', () => {
    const f = TestBed.createComponent(Host);
    f.componentInstance.ctrl.setErrors({ server: 'That name is taken.' });
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('.field-error')?.textContent).toContain('That name is taken.');
  });
});
