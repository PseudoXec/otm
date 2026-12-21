import { Injectable, computed, signal, inject } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, delay, finalize, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { AuthResponse, LoginRequest, RegisterRequest, User, UserRole } from '../models/auth.models';
import { environment } from '../../environments/environment';
import { AUTH_PATHS, authBodies, authErrorMessage, readTokens, readUser } from '../api/auth-api';
import { TEST_TOKEN_PREFIX, testLogin } from './test-accounts';
import { ConfirmService } from './confirm.service';
import { ToastService } from './toast.service';

const STORAGE_KEY_USER = 'victoria_meap_user';
const STORAGE_KEY_TOKEN = 'victoria_meap_token';
const STORAGE_KEY_REFRESH = 'victoria_meap_refresh_token';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;
  private refreshing$: Observable<string> | null = null;
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  // Core auth state powered by Angular Signals
  readonly currentUser = signal<User | null>(this.getInitialUser());
  readonly isAuthenticated = computed(() => !!this.currentUser());
  /** The signed-in user's role. No role on the account means staff (full access). */
  readonly role = computed<UserRole>(() => this.currentUser()?.role ?? 'staff');
  /** False for viewers: buttons that create, edit or delete are hidden for them. */
  readonly canWrite = computed(() => this.role() !== 'viewer');

  hasRole(...roles: UserRole[]): boolean {
    return roles.includes(this.role());
  }

  /** True when the account may open this dashboard. */
  hasDashboard(id: string): boolean {
    return (this.currentUser()?.dashboards ?? []).some((d) => d === id);
  }

  login(credentials: LoginRequest): Observable<AuthResponse> {
    const email = credentials.email.trim();

    // Test accounts are checked first; every other email goes to the real API.
    const test = testLogin(email, credentials.password);
    if (test) {
      this.clearSession();
      this.setTokens(test.token, '');
      this.setUser(test.user);
      return of(test);
    }

    return this.http.post(this.base + AUTH_PATHS.login, authBodies.login(email, credentials.password)).pipe(
      switchMap((body) => {
        const { token, refreshToken } = readTokens(body);
        if (!token) return throwError(() => new Error('The server did not return a login token.'));
        // Stored first so the interceptor can attach it to the next call.
        this.setTokens(token, refreshToken);
        return this.fetchMe().pipe(map((user) => ({ token, user })));
      }),
      tap((res) => this.setUser(res.user)),
      catchError((err) => {
        this.clearSession();
        return this.fail(err, 'Invalid email or password.');
      })
    );
  }

  /** Creates a staff account. It cannot sign in until the email code is confirmed. */
  register(payload: RegisterRequest): Observable<void> {
    return this.post(AUTH_PATHS.register, authBodies.register(payload), 'Registration failed.');
  }

  confirmEmail(email: string, code: string): Observable<void> {
    return this.post(AUTH_PATHS.confirmEmail, authBodies.confirmEmail(email, code), 'That code is not valid.');
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.post(AUTH_PATHS.forgotPassword, authBodies.forgotPassword(email), 'Password reset request failed.');
  }

  resetPassword(email: string, code: string, newPassword: string): Observable<void> {
    return this.post(
      AUTH_PATHS.resetPassword,
      authBodies.resetPassword(email, code, newPassword),
      'Could not reset the password.'
    );
  }

  /** Re-reads the signed-in account from the server, e.g. to see if it was approved. */
  verifySession(): Observable<User | null> {
    if (!this.currentUser()) return of(null);
    if (this.isTestSession()) return of(this.currentUser());
    return this.fetchMe().pipe(tap((user) => this.setUser(user)));
  }

  isTestSession(): boolean {
    return (!environment.production || environment.useMocks) && this.read(STORAGE_KEY_TOKEN).startsWith(TEST_TOKEN_PREFIX);
  }

  /** Swaps the refresh token for a new access token. Calls made together share one request. */
  refreshSession(): Observable<string> {
    if (this.refreshing$) return this.refreshing$;

    const refresh = this.read(STORAGE_KEY_REFRESH);
    if (!refresh) return throwError(() => new Error('No refresh token.'));

    this.refreshing$ = this.http.post(this.base + AUTH_PATHS.refresh, authBodies.refresh(refresh)).pipe(
      map((body) => {
        const next = readTokens(body);
        if (!next.token) throw new Error('No token in refresh response.');
        this.setTokens(next.token, next.refreshToken || refresh);
        return next.token;
      }),
      finalize(() => (this.refreshing$ = null)),
      shareReplay(1)
    );
    return this.refreshing$;
  }

  private fetchMe(): Observable<User> {
    return this.http.get(this.base + AUTH_PATHS.me).pipe(map(readUser));
  }

  private post(path: string, body: unknown, fallback: string): Observable<void> {
    // responseType text: these endpoints may answer with plain text or an empty body.
    return this.http.post(this.base + path, body, { responseType: 'text' }).pipe(
      map(() => undefined),
      catchError((err) => this.fail(err, fallback))
    );
  }

  private fail(err: unknown, fallback: string): Observable<never> {
    if (!(err instanceof HttpErrorResponse)) return throwError(() => err);
    let body: unknown = err.error;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {}
    }
    return throwError(() => new Error(authErrorMessage(err.status, body, fallback)));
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
   * The server said 401: the token is no longer good. Sign out on this device and go to the login page,
   * remembering where the user was. Safe to call many times at once (several requests can fail together).
   */
  handleSessionExpired(): void {
    if (!this.currentUser()) return;
    const returnUrl = this.router.url;
    this.clearSession();
    this.toast.warning('Your session has expired. Please sign in again.');
    void this.router.navigate(['/login'], { queryParams: { returnUrl } });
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
   * Send a signed-in user to their starting page after login.
   * Access control is enforced by the route guards; this just picks the right starting URL.
   */
  navigateToHome(target?: User): void {
    const user = target || this.currentUser();
    if (!user) {
      this.router.navigate(['/login']);
      return;
    }

    // Pending accounts wait for approval
    if (user.status === 'pending') {
      this.router.navigate(['/pending-access']);
      return;
    }

    // More than one dashboard: show the dashboard picker
    if ((user.dashboards || []).length > 1) {
      this.router.navigate(['/portal']);
      return;
    }

    // Otherwise go straight to the scholarship dashboard
    this.router.navigate(['/scholarship']);
  }

  private setUser(user: User): void {
    this.currentUser.set(user);
    try {
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
    } catch {}
  }

  private setTokens(token: string, refreshToken: string): void {
    try {
      localStorage.setItem(STORAGE_KEY_TOKEN, token);
      if (refreshToken) localStorage.setItem(STORAGE_KEY_REFRESH, refreshToken);
    } catch {}
  }

  private read(key: string): string {
    try {
      return localStorage.getItem(key) ?? '';
    } catch {
      return '';
    }
  }

  private clearSession(): void {
    this.currentUser.set(null);
    try {
      localStorage.removeItem(STORAGE_KEY_USER);
      localStorage.removeItem(STORAGE_KEY_TOKEN);
      localStorage.removeItem(STORAGE_KEY_REFRESH);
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
