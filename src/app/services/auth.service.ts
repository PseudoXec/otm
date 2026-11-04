import { Injectable, computed, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { delay, tap } from 'rxjs/operators';
import { AuthResponse, LoginRequest, RegisterRequest, User, UserRole } from '../models/auth.models';
import { environment } from '../../environments/environment';
import { ConfirmService } from './confirm.service';
import { ToastService } from './toast.service';

const STORAGE_KEY_USER = 'victoria_meap_user';
const STORAGE_KEY_TOKEN = 'victoria_meap_token';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  // Core auth state powered by Angular Signals
  readonly currentUser = signal<User | null>(this.getInitialUser());
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly userRole = computed<UserRole | null>(() => this.currentUser()?.role ?? null);

  // Hardcoded testing account for development — access control is enforced by the real backend
  private readonly testAccount = {
    email: 'test@victoria.gov.ph',
    password: 'test1234'
  };

  private readonly testUser: User = {
    id: 'usr-test-01',
    name: 'Test Account',
    email: this.testAccount.email,
    role: 'admin',
    status: 'active',
    designation: 'Test User',
    createdAt: 'Nov 4, 2026',
    dashboards: ['scholarship', 'travel_order', 'scheduling']
  };

  constructor() {}

  /**
   * Mock authentication — only the hardcoded testing account is accepted.
   * In production this calls the real backend which enforces access control.
   */
  login(credentials: LoginRequest): Observable<AuthResponse> {
    const email = (credentials.email || '').trim().toLowerCase();

    if (email !== this.testAccount.email || credentials.password !== this.testAccount.password) {
      return throwError(() => new Error('Invalid email or password.'));
    }

    const response: AuthResponse = {
      token: `mock-jwt-token-test-${Date.now()}`,
      user: this.testUser
    };

    return of(response).pipe(
      delay(environment.mockDelayMs),
      tap((res) => this.setSession(res.user, res.token))
    );
  }

  /**
   * Mock user registration — new accounts start as 'pending' awaiting backend approval.
   */
  register(payload: RegisterRequest): Observable<AuthResponse> {
    const newUser: User = {
      id: `usr-custom-${Date.now()}`,
      name: payload.fullName,
      email: payload.email,
      phone: payload.phone,
      role: 'staff',
      status: 'pending',
      designation: 'Staff Applicant',
      createdAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      dashboards: []
    };

    const mockToken = `mock-jwt-token-registered-${Date.now()}`;
    const response: AuthResponse = { token: mockToken, user: newUser };

    return of(response).pipe(
      delay(environment.mockDelayMs),
      tap((res) => this.setSession(res.user, res.token))
    );
  }

  /**
   * Mock password reset request
   */
  resetPassword(email: string): Observable<{ success: boolean; message: string }> {
    return of({
      success: true,
      message: `Password reset instructions have been dispatched to ${email}`
    }).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Mock token verification / session refresh from localStorage
   */
  verifySession(): Observable<User | null> {
    const user = this.currentUser();
    return of(user).pipe(delay(50));
  }

  /**
   * Mock logout
   */
  logout(): Observable<boolean> {
    return of(true).pipe(
      delay(100),
      tap(() => {
        this.clearSession();
        this.router.navigate(['/login']);
      })
    );
  }

  /**
   * What the Log out buttons call: asks first, shows a spinner while signing out,
   * then confirms with a toast on the login page.
   */
  async signOut(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Log out?',
      message: 'You will be signed out of your account on this device.',
      confirmText: 'Log out',
      action: () => this.logout()
    });
    if (ok) this.toast.success('You have been signed out.');
  }

  /**
   * Update profile fields and persist to localStorage
   */
  updateProfile(patch: Partial<Pick<User, 'name' | 'phone' | 'office' | 'avatar'>>): void {
    const current = this.currentUser();
    if (!current) return;
    const updated = { ...current, ...patch };
    this.currentUser.set(updated);
    try {
      localStorage.setItem('victoria_meap_user', JSON.stringify(updated));
    } catch {}
  }

  /**
   * Navigate user to their role-appropriate dashboard after login.
   * Access control is enforced by route guards; this just picks the right starting URL.
   */
  navigateToRoleDashboard(target?: User | UserRole): void {
    if (typeof target === 'string') {
      if (target === 'admin' || target === 'staff') {
        this.router.navigate(['/dashboard-staff']);
      } else {
        this.router.navigate(['/login']);
      }
      return;
    }

    const targetUser = target || this.currentUser();
    if (!targetUser) {
      this.router.navigate(['/login']);
      return;
    }

    // Pending accounts wait for backend approval
    if (targetUser.status === 'pending') {
      this.router.navigate(['/pending-access']);
      return;
    }

    // Route by role; if user has multiple dashboards show the portal picker
    const dashboards = targetUser.dashboards || [];
    if (dashboards.length > 1) {
      this.router.navigate(['/portal']);
      return;
    }

    // Every account lands on the single scholarship dashboard
    this.router.navigate(['/dashboard-staff']);
  }

  private setSession(user: User, token: string): void {
    this.currentUser.set(user);
    try {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      localStorage.setItem(STORAGE_KEY_TOKEN, token);
    } catch {}
  }

  private clearSession(): void {
    this.currentUser.set(null);
    try {
      localStorage.removeItem(STORAGE_KEY_USER);
      localStorage.removeItem(STORAGE_KEY_TOKEN);
    } catch {}
  }

  private getInitialUser(): User | null {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_USER);
      if (stored) {
        return JSON.parse(stored) as User;
      }
    } catch {
      return null;
    }
    return null;
  }
}
