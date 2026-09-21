import { Injectable, computed, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { delay, tap } from 'rxjs/operators';
import { AuthResponse, LoginRequest, RegisterRequest, User, UserRole } from '../models/auth.models';
import { environment } from '../../environments/environment';

const STORAGE_KEY_USER = 'victoria_meap_user';
const STORAGE_KEY_TOKEN = 'victoria_meap_token';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly router = inject(Router);

  // Core auth state powered by Angular Signals
  readonly currentUser = signal<User | null>(this.getInitialUser());
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly userRole = computed<UserRole | null>(() => this.currentUser()?.role ?? null);

  // Mock users for development — access control is enforced by the real backend
  private readonly mockUsers: Record<string, User> = {
    admin: {
      id: 'usr-admin-01',
      name: 'Maria Santos',
      username: 'admin',
      email: 'admin@victoria.gov.ph',
      role: 'admin',
      status: 'active',
      office: 'Bulacan Office',
      designation: 'MEAP Executive Administrator',
      createdAt: 'Jul 15, 2026',
      dashboards: ['scholarship', 'travel_order', 'scheduling'],
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80'
    },
    staff: {
      id: 'usr-stf-01',
      name: 'Elena Ramos',
      username: 'staff',
      email: 'staff@victoria.gov.ph',
      role: 'staff',
      status: 'active',
      office: 'Bulacan Office',
      designation: 'Intake & Verification Officer',
      createdAt: 'Jul 20, 2026',
      dashboards: ['scholarship'],
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
    }
  };

  constructor() {}

  /**
   * Mock authentication — matches username/email against mock users.
   * In production this calls the real backend which enforces RBAC.
   */
  login(credentials: LoginRequest): Observable<AuthResponse> {
    const trimmedInput = (credentials.usernameOrEmail || '').trim().toLowerCase();

    if (credentials.password && credentials.password.length < 3) {
      return throwError(() => new Error('Password must be at least 4 characters long.'));
    }

    // Match by explicit role shortcut or username/email lookup
    let matchedUser: User | undefined;

    if (credentials.role === 'admin') {
      matchedUser = this.mockUsers['admin'];
    } else if (credentials.role === 'staff') {
      matchedUser = this.mockUsers['staff'];
    } else {
      // Look up by username or email across all mock users
      matchedUser = Object.values(this.mockUsers).find(
        (u) =>
          u.username.toLowerCase() === trimmedInput ||
          u.email.toLowerCase() === trimmedInput
      );
      // Fallback: any input containing 'admin' → admin mock
      if (!matchedUser) {
        matchedUser = trimmedInput.includes('admin')
          ? this.mockUsers['admin']
          : this.mockUsers['staff'];
      }
    }

    if (matchedUser.status === 'suspended') {
      return throwError(() => new Error('Your account access has been suspended. Please contact your administrator.'));
    }
    if (matchedUser.status === 'rejected') {
      return throwError(() => new Error('Your account registration was not approved. Please contact your administrator.'));
    }

    const mockToken = `mock-jwt-token-meap-${matchedUser.role}-${Date.now()}`;
    const response: AuthResponse = { token: mockToken, user: matchedUser };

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
      username: payload.username,
      email: payload.email,
      role: payload.role || 'staff',
      status: 'pending',
      office: payload.requestedOffice || payload.address || 'Bulacan Office',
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
   * Navigate user to their role-appropriate dashboard after login.
   * Access control is enforced by route guards; this just picks the right starting URL.
   */
  navigateToRoleDashboard(target?: User | UserRole): void {
    if (typeof target === 'string') {
      if (target === 'admin') {
        this.router.navigate(['/dashboard-admin']);
      } else if (target === 'staff') {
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

    if (targetUser.role === 'admin') {
      this.router.navigate(['/dashboard-admin']);
    } else {
      this.router.navigate(['/dashboard-staff']);
    }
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
