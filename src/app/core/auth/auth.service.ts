import { Injectable, computed, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { delay, tap } from 'rxjs/operators';
import { AuthResponse, LoginRequest, RegisterRequest, User, UserRole } from '../models/auth.models';
import { environment } from '../../../environments/environment';
import { SuperAdminService } from '../delegation/super-admin.service';

const STORAGE_KEY_USER = 'victoria_meap_user';
const STORAGE_KEY_TOKEN = 'victoria_meap_token';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly router = inject(Router);
  private readonly superAdminService = inject(SuperAdminService);

  // Core auth state powered by Angular Signals
  readonly currentUser = signal<User | null>(this.getInitialUser());
  readonly isAuthenticated = computed(() => !!this.currentUser());
  readonly userRole = computed<UserRole | null>(() => this.currentUser()?.role ?? null);

  // Mock fallbacks
  private readonly mockUsers: Record<string, User> = {
    super_admin: {
      id: 'usr-superadmin-01',
      name: 'Maria Aquino',
      username: 'superadmin',
      email: 'superadmin@meap.gov.ph',
      role: 'super_admin',
      status: 'active',
      office: 'Regional Headquarters',
      designation: 'Super Administrator',
      createdAt: 'Aug 1, 2026',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80'
    },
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
   * Mock authentication login with delegation check
   */
  login(credentials: LoginRequest): Observable<AuthResponse> {
    const trimmedInput = (credentials.usernameOrEmail || '').trim().toLowerCase();

    // Check credential length
    if (credentials.password && credentials.password.length < 3) {
      return throwError(() => new Error('Password must be at least 4 characters long.'));
    }

    // 1. Look up in delegation users first
    let matchedUser: User | undefined;

    if (credentials.role) {
      if (credentials.role === 'super_admin') {
        matchedUser = this.superAdminService.findUserByUsernameOrEmail('superadmin') || this.mockUsers['super_admin'];
      } else if (credentials.role === 'admin') {
        matchedUser = this.superAdminService.findUserByUsernameOrEmail('admin') || this.mockUsers['admin'];
      } else if (credentials.role === 'staff') {
        matchedUser = this.superAdminService.findUserByUsernameOrEmail('staff') || this.mockUsers['staff'];
      }
    } else {
      matchedUser = this.superAdminService.findUserByUsernameOrEmail(trimmedInput);
    }

    // 2. Fallback to built-in mocks if not found
    if (!matchedUser) {
      if (trimmedInput.includes('superadmin')) {
        matchedUser = this.mockUsers['super_admin'];
      } else if (trimmedInput.includes('admin')) {
        matchedUser = this.mockUsers['admin'];
      } else {
        matchedUser = this.mockUsers['staff'];
      }
    }

    // 3. Status checks
    if (matchedUser.status === 'suspended') {
      return throwError(() => new Error('Your account access has been suspended. Please contact your Super Administrator.'));
    }
    if (matchedUser.status === 'rejected') {
      return throwError(() => new Error('Your account registration was not approved. Please contact your Super Administrator.'));
    }

    const mockToken = `mock-jwt-token-meap-${matchedUser.role}-${Date.now()}`;
    const response: AuthResponse = {
      token: mockToken,
      user: matchedUser
    };

    return of(response).pipe(
      delay(environment.mockDelayMs),
      tap((res) => {
        this.setSession(res.user, res.token);
      })
    );
  }

  /**
   * Mock user registration with initial 'pending' status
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

    // Register with SuperAdminService so it appears in Pending Sign-Ups!
    this.superAdminService.registerUser(newUser);

    const mockToken = `mock-jwt-token-registered-${Date.now()}`;
    const response: AuthResponse = {
      token: mockToken,
      user: newUser
    };

    return of(response).pipe(
      delay(environment.mockDelayMs),
      tap((res) => {
        this.setSession(res.user, res.token);
      })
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
   * Mock token verification / session refresh
   */
  verifySession(): Observable<User | null> {
    const user = this.currentUser();
    // Refresh user state from SuperAdminService if available
    if (user) {
      const freshUser = this.superAdminService.findUserById(user.id);
      if (freshUser) {
        this.currentUser.set(freshUser);
        return of(freshUser).pipe(delay(50));
      }
    }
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
   * Route helper to redirect user according to the delegation system rules
   */
  navigateToRoleDashboard(target?: User | UserRole): void {
    if (typeof target === 'string') {
      if (target === 'super_admin') {
        this.router.navigate(['/super-admin']);
      } else if (target === 'admin') {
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

    // 1. Super Admin goes to Super Admin Dashboard
    if (targetUser.role === 'super_admin') {
      this.router.navigate(['/super-admin']);
      return;
    }

    // 2. Pending account goes to Pending Access Screen
    if (targetUser.status === 'pending') {
      this.router.navigate(['/pending-access']);
      return;
    }

    // 3. Regular users / staff / admin -> check delegated dashboards
    const delegated = this.superAdminService.getActiveDelegatedDashboardsForUser(targetUser.id);

    if (delegated.length === 0) {
      // No dashboards delegated yet
      this.router.navigate(['/pending-access']);
      return;
    }

    if (delegated.length === 1) {
      const single = delegated[0];
      if (single.id === 'scholarship') {
        if (targetUser.role === 'admin') {
          this.router.navigate(['/dashboard-admin']);
        } else {
          this.router.navigate(['/dashboard-staff']);
        }
      } else if (single.id === 'travel_order') {
        this.router.navigate(['/travel-order']);
      } else if (single.id === 'scheduling') {
        this.router.navigate(['/scheduling']);
      } else {
        this.router.navigate(['/portal']);
      }
      return;
    }

    // Multiple dashboards delegated (> 1) -> show dashboard picker / hub
    this.router.navigate(['/portal']);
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
