import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { SuperAdminService } from '../../../core/delegation/super-admin.service';
import { UserRole } from '../../../core/models/auth.models';

type DemoUserType = 'superadmin' | 'admin' | 'staff' | 'multi' | 'pending';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly superAdminService = inject(SuperAdminService);
  private readonly router = inject(Router);

  readonly offices = this.superAdminService.offices;

  // View state
  readonly activeView = signal<'login' | 'signup-1' | 'signup-2' | 'forgot'>('login');
  readonly showPassword = signal<boolean>(false);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  // Login Form matching login.png
  readonly loginForm = this.fb.group({
    username: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(3)]]
  });

  // Sign up Form matching login.png multi-step with Requested Office
  readonly signupForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    username: ['', [Validators.required, Validators.minLength(3)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    confirmPassword: ['', [Validators.required]],
    fullName: ['', [Validators.required]],
    birthdate: ['2004-05-15', [Validators.required]],
    gender: ['Female', [Validators.required]],
    address: ['Victoria, Tarlac', [Validators.required]],
    requestedOffice: ['Bulacan Office', [Validators.required]],
    role: ['staff' as UserRole, [Validators.required]]
  });

  readonly forgotEmail = signal<string>('');

  toggleShowPassword(): void {
    this.showPassword.update((val) => !val);
  }

  // Quick Demo Autofill & Login for seamless reviewer testing
  quickLoginAs(type: DemoUserType): void {
    const creds: Record<DemoUserType, { u: string; p: string; role?: UserRole }> = {
      superadmin: { u: 'superadmin', p: 'password123', role: 'super_admin' },
      admin: { u: 'admin', p: 'password123', role: 'admin' },
      staff: { u: 'staff', p: 'password123', role: 'staff' },
      multi: { u: 'markvillanueva', p: 'password123' },
      pending: { u: 'anabautista', p: 'password123' }
    };

    const target = creds[type];
    this.loginForm.patchValue({
      username: target.u,
      password: target.p
    });

    this.submitLogin(target.role);
  }

  submitLogin(explicitRole?: UserRole): void {
    if (this.loginForm.invalid && !explicitRole) {
      this.errorMessage.set('Please enter both your username and password.');
      return;
    }

    this.errorMessage.set(null);
    this.isLoading.set(true);

    const { username, password } = this.loginForm.getRawValue();

    this.authService
      .login({
        usernameOrEmail: username || '',
        password: password || '',
        role: explicitRole
      })
      .subscribe({
        next: (res) => {
          this.isLoading.set(false);
          this.authService.navigateToRoleDashboard(res.user);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(err.message || 'Invalid username or password.');
        }
      });
  }

  goToSignupStep2(): void {
    const { email, username, password, confirmPassword } = this.signupForm.value;
    if (!email || !username || !password) {
      this.errorMessage.set('Please fill out all required fields.');
      return;
    }
    if (password !== confirmPassword) {
      this.errorMessage.set('Passwords do not match.');
      return;
    }
    this.errorMessage.set(null);
    this.activeView.set('signup-2');
  }

  submitSignup(): void {
    if (this.signupForm.invalid) {
      this.errorMessage.set('Please complete all registration fields.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const val = this.signupForm.getRawValue();

    this.authService
      .register({
        fullName: val.fullName || '',
        email: val.email || '',
        username: val.username || '',
        password: val.password || '',
        birthdate: val.birthdate || '',
        gender: val.gender || '',
        address: val.address || '',
        requestedOffice: val.requestedOffice || 'Bulacan Office',
        role: (val.role as UserRole) || 'staff'
      })
      .subscribe({
        next: (res) => {
          this.isLoading.set(false);
          // Directly routes to /pending-access according to delegation flow!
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
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.message || 'Password reset request failed.');
      }
    });
  }
}
