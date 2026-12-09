import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { Observable } from 'rxjs';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { AuthService } from '../../../services/auth.service';
import { ToastService } from '../../../services/toast.service';
import { BusyDirective } from '../../shared/feedback/busy.directive';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-login',
  standalone: true,
  imports: [NgOptimizedImage, FormsModule, ReactiveFormsModule, BusyDirective],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);

  // View state
  readonly activeView = signal<'login' | 'signup' | 'confirm' | 'forgot' | 'reset'>('login');
  readonly showPassword = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Login Form matching login.png
  readonly loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(3)]],
  });

  // Sign up form: the fields register-staff expects
  readonly signupForm = this.fb.group({
    firstName: ['', [Validators.required]],
    lastName: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    office: ['', [Validators.required]],
    position: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', [Validators.required]],
  });
  readonly photo = signal<File | null>(null);

  // Shared by the email-confirmation and password-reset steps
  readonly forgotEmail = signal<string>('');
  readonly code = signal<string>('');
  readonly newPassword = signal<string>('');

  show(view: 'login' | 'signup' | 'forgot'): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.code.set('');
    this.newPassword.set('');
    this.activeView.set(view);
  }

  onPhotoPicked(event: Event): void {
    this.photo.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  toggleShowPassword(): void {
    this.showPassword.update((val) => !val);
  }

  submitLogin(): void {
    if (this.loginForm.invalid) {
      this.errorMessage.set('Please enter a valid email and password.');
      return;
    }

    this.errorMessage.set(null);
    this.isLoading.set(true);

    const { email, password } = this.loginForm.getRawValue();

    this.authService
      .login({
        email: email || '',
        password: password || '',
      })
      .subscribe({
        next: (res) => {
          this.isLoading.set(false);
          this.toast.success(`Welcome back, ${res.user.name}.`);
          this.authService.navigateToHome(res.user);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(err.message || 'Invalid email or password.');
        },
      });
  }

  submitSignup(): void {
    if (this.signupForm.invalid) {
      this.errorMessage.set('Please complete all fields with a valid email.');
      return;
    }

    const val = this.signupForm.getRawValue();
    if (val.password !== val.confirmPassword) {
      this.errorMessage.set('Passwords do not match.');
      return;
    }

    const email = (val.email || '').trim();
    this.run(
      this.authService.register({
        email,
        password: val.password || '',
        firstName: (val.firstName || '').trim(),
        lastName: (val.lastName || '').trim(),
        office: (val.office || '').trim(),
        position: (val.position || '').trim(),
        photo: this.photo(),
      }),
      () => {
        this.forgotEmail.set(email);
        this.code.set('');
        this.activeView.set('confirm');
        this.successMessage.set(`We sent a confirmation code to ${email}.`);
      },
    );
  }

  submitConfirmEmail(): void {
    const code = this.code().trim();
    if (!code) {
      this.errorMessage.set('Please enter the code from your email.');
      return;
    }

    this.run(this.authService.confirmEmail(this.forgotEmail(), code), () => {
      this.show('login');
      this.successMessage.set('Email confirmed. You can now log in.');
    });
  }

  submitForgotPassword(): void {
    const email = this.forgotEmail().trim();
    if (!email.includes('@')) {
      this.errorMessage.set('Please enter a valid email address.');
      return;
    }

    this.run(this.authService.requestPasswordReset(email), () => {
      this.activeView.set('reset');
      this.successMessage.set(`We sent a reset code to ${email}.`);
    });
  }

  submitResetPassword(): void {
    const code = this.code().trim();
    if (!code || this.newPassword().length < 6) {
      this.errorMessage.set('Enter the code and a new password of at least 6 characters.');
      return;
    }

    this.run(this.authService.resetPassword(this.forgotEmail().trim(), code, this.newPassword()), () => {
      this.show('login');
      this.successMessage.set('Password changed. You can now log in.');
    });
  }

  private run(request: Observable<void>, done: () => void): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    request.subscribe({
      next: () => {
        this.isLoading.set(false);
        done();
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.message || 'Something went wrong.');
      },
    });
  }
}
