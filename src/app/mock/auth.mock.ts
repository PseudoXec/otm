import { registerMockRoutes, mockError } from './mock-routes';
import { TEST_TOKEN_PREFIX } from '../services/test-accounts';

/**
 * In-memory Auth "server" for the sign-in, register, confirm-email and password-reset screens.
 * Accounts created here disappear on reload. The built-in test accounts (test-accounts.ts) always work.
 * Email codes are not sent: the code is always 123456.
 */
export const MOCK_EMAIL_CODE = '123456';

interface Account { email: string; password: string; firstName: string; lastName: string; office: string; position: string; confirmed: boolean }
const accounts: Account[] = [];
const find = (email: unknown) => accounts.find((a) => a.email === String(email ?? '').trim().toLowerCase());

let current: Account | null = null;

export function registerAuthMocks(): void {
  const B = '/api/Auth';
  registerMockRoutes([
    {
      method: 'POST', path: `${B}/register-staff`,
      handler: ({ body }) => {
        const f = body as FormData;
        const email = String(f.get('Email') ?? '').trim().toLowerCase();
        if (find(email)) return mockError(400, 'An account with this email already exists.');
        accounts.push({
          email, password: String(f.get('Password') ?? ''), firstName: String(f.get('FirstName') ?? ''),
          lastName: String(f.get('LastName') ?? ''), office: String(f.get('Office') ?? ''),
          position: String(f.get('Position') ?? ''), confirmed: false
        });
        return { body: 'Registered. Enter the code sent to your email.' };
      }
    },
    {
      method: 'POST', path: `${B}/confirm-email-code`,
      handler: ({ body }) => {
        const { email, code } = body as { email: string; code: string };
        const a = find(email);
        if (!a || code !== MOCK_EMAIL_CODE) return mockError(400, 'That code is not valid.');
        a.confirmed = true;
        return { body: 'Email confirmed.' };
      }
    },
    {
      method: 'POST', path: `${B}/login`,
      handler: ({ body }) => {
        const { email, password } = body as { email: string; password: string };
        const a = find(email);
        if (!a || a.password !== password) return mockError(401, 'Invalid email or password.');
        if (!a.confirmed) return mockError(400, 'Please confirm your email first.');
        current = a;
        return { body: { accessToken: TEST_TOKEN_PREFIX + Date.now(), refreshToken: '' } };
      }
    },
    {
      method: 'GET', path: `${B}/manage-my-info`,
      handler: () =>
        current
          ? { body: { email: current.email, firstName: current.firstName, lastName: current.lastName, office: current.office, position: current.position, isPositionApproved: false } }
          : mockError(401, 'Your session has expired.')
    },
    { method: 'POST', path: `${B}/forgot-password-request`, handler: () => ({ body: 'If the email exists, a code was sent.' }) },
    {
      method: 'POST', path: `${B}/reset-password-final`,
      handler: ({ body }) => {
        const { email, code, newPassword } = body as { email: string; code: string; newPassword: string };
        const a = find(email);
        if (!a || code !== MOCK_EMAIL_CODE) return mockError(400, 'That code is not valid.');
        a.password = newPassword;
        return { body: 'Password updated.' };
      }
    }
  ]);
}
