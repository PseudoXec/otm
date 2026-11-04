import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { ToastService } from '../../../services/toast.service';
import { BusyDirective } from '../../shared/feedback/busy.directive';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, BusyDirective],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  // View state
  readonly activeView = signal<'login' | 'signup' | 'forgot'>('login');
  readonly showPassword = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Login Form matching login.png
  readonly loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(3)]]
  });

  // Sign up Form: full name, email, phone number, password, confirm password
  readonly signupForm = this.fb.group({
    fullName: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, Validators.pattern(/^[0-9+\-\s()]{7,15}$/)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', [Validators.required]]
  });

  readonly forgotEmail = signal<string>('');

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
        password: password || ''
      })
      .subscribe({
        next: (res) => {
          this.isLoading.set(false);
          this.toast.success(`Welcome back, ${res.user.name}.`);
          this.authService.navigateToRoleDashboard(res.user);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(err.message || 'Invalid email or password.');
        }
      });
  }

  submitSignup(): void {
    if (this.signupForm.invalid) {
      this.errorMessage.set('Please complete all registration fields with a valid email and phone number.');
      return;
    }

    const { password, confirmPassword } = this.signupForm.getRawValue();
    if (password !== confirmPassword) {
      this.errorMessage.set('Passwords do not match.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const val = this.signupForm.getRawValue();

    this.authService
      .register({
        fullName: val.fullName || '',
        email: val.email || '',
        phone: val.phone || '',
        password: val.password || '',
        confirmPassword: val.confirmPassword || ''
      })
      .subscribe({
        next: (res) => {
          this.isLoading.set(false);
          this.toast.success('Your account was created.');
          // Directly routes to pending-access or role dashboard
          this.authService.navigateToRoleDashboard(res.user);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(err.message || 'Registration failed.');
        }
      });
  }

  submitForgotPassword(): void {
    const email = this.forgotEmail();
    if (!email || !email.includes('@')) {
      this.errorMessage.set('Please enter a valid email address.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.authService.resetPassword(email).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.successMessage.set(res.message);
        this.toast.success(res.message);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.message || 'Password reset request failed.');
      }
    });
  }
}
