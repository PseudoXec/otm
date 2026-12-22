import { AuthResponse, User } from '../models/auth.models';
import { environment } from '../../environments/environment';

/** Test tokens start with this. The real server does not know them. */
export const TEST_TOKEN_PREFIX = 'mock-jwt-token-';

const base = { status: 'active' as const, createdAt: 'Nov 4, 2026' };

const ACCOUNTS: { password: string; user: User }[] = [
  {
    password: 'test1234',
    user: {
      ...base, id: 'usr-test-01', name: 'Test Account', email: 'test@victoria.gov.ph', designation: 'Test User',
      dashboards: ['scholarship', 'travel_order', 'scheduling', 'audit_log', 'activity', 'staff_access'], role: 'admin'
    }
  },
  {
    password: 'viewer1234',
    user: {
      ...base, id: 'usr-test-02', name: 'Viewer Account', email: 'viewer@victoria.gov.ph',
      designation: 'Read-only Viewer', dashboards: ['scholarship', 'travel_order'], role: 'viewer'
    }
  }
];

/** Accepted only while the app runs on mocks (or in dev): a live production build never accepts these. */
export function testLogin(email: string, password: string): AuthResponse | null {
  if (environment.production && !environment.useMocks) return null;
  const hit = ACCOUNTS.find((a) => a.user.email === email.toLowerCase() && a.password === password);
  return hit ? { token: TEST_TOKEN_PREFIX + Date.now(), user: hit.user } : null;
}

/** The account the login page's "Dev login" button signs in with (demos only; mocks must be on). */
export const DEV_LOGIN = { email: ACCOUNTS[0].user.email, password: ACCOUNTS[0].password };
