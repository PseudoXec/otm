import { User, UserRole, RegisterRequest } from '../models/auth.models';
import { DashboardId } from '../models/dashboard.models';

/**
 * Everything that depends on the backend's auth contract lives here.
 * Request bodies match the OpenAPI spec. The spec does not describe the auth responses,
 * so readTokens / readUser are assumptions: fix them here if the API differs.
 */
export const AUTH_PATHS = {
  login: '/api/Auth/login',
  refresh: '/api/Auth/refresh',
  register: '/api/Auth/register-staff',
  confirmEmail: '/api/Auth/confirm-email-code',
  forgotPassword: '/api/Auth/forgot-password-request',
  resetPassword: '/api/Auth/reset-password-final',
  me: '/api/Auth/manage-my-info'
} as const;

export const authBodies = {
  login: (email: string, password: string) => ({ email, password }),
  refresh: (refreshToken: string) => ({ refreshToken }),
  confirmEmail: (email: string, code: string) => ({ email, code }),
  forgotPassword: (email: string) => ({ email }),
  resetPassword: (email: string, code: string, newPassword: string) => ({ email, code, newPassword }),
  register: (r: RegisterRequest): FormData => {
    const form = new FormData();
    form.append('Email', r.email);
    form.append('Password', r.password);
    form.append('FirstName', r.firstName);
    form.append('LastName', r.lastName);
    form.append('Office', r.office);
    form.append('Position', r.position);
    if (r.photo) form.append('Photo', r.photo);
    return form;
  }
};

type Json = Record<string, unknown>;

/** Unwraps { data: {...} } / { result: {...} } envelopes. */
function unwrap(body: unknown): Json {
  const o = (body ?? {}) as Json;
  return (o['data'] ?? o['result'] ?? o) as Json;
}

function text(o: Json, ...keys: string[]): string {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'string' && v) return v;
  }
  return '';
}

export function readTokens(body: unknown): { token: string; refreshToken: string } {
  const o = unwrap(body);
  return {
    token: text(o, 'accessToken', 'token', 'jwtToken'),
    refreshToken: text(o, 'refreshToken')
  };
}

export function readUser(body: unknown): User {
  const o = unwrap(body);
  const email = text(o, 'email', 'userName');
  const fullName = [text(o, 'firstName'), text(o, 'lastName')].filter(Boolean).join(' ');
  const status = text(o, 'status').toLowerCase();
  const roles = o['roles'];
  const role = (text(o, 'role') || String((Array.isArray(roles) && roles[0]) || '')).toLowerCase();
  // Pending unless the server says the position is approved (ApplicationUser.isPositionApproved).
  const pending = o['isPositionApproved'] !== true || status.includes('pending');
  const dashboards = o['dashboards'] as DashboardId[] | undefined;

  return {
    id: text(o, 'id', 'userId') || email,
    name: fullName || text(o, 'fullName', 'name') || email,
    email,
    phone: text(o, 'phoneNumber', 'phone') || undefined,
    office: text(o, 'office') || undefined,
    designation: text(o, 'position') || undefined,
    avatar: text(o, 'photoUrl') || undefined,
    status: status === 'rejected' || status === 'suspended' ? status : pending ? 'pending' : 'active',
    createdAt: text(o, 'createdAt'),
    // Until the API says otherwise, an approved account sees every dashboard.
    dashboards: dashboards ?? (pending ? [] : (['scholarship', 'travel_order', 'scheduling', 'audit_log', 'activity', ...(role === 'admin' ? ['staff_access'] : [])] as DashboardId[])),
    role: (['admin', 'staff', 'viewer'].includes(role) ? role : 'staff') as UserRole
  };
}

/** Readable message from the error shapes ASP.NET commonly returns. */
export function authErrorMessage(status: number, body: unknown, fallback: string): string {
  if (status === 0) return 'Cannot reach the server. Check your network and try again.';
  if (status >= 500) return 'Something went wrong on the server. Please try again.';
  if (typeof body === 'string' && body && !body.startsWith('<')) return body;
  if (Array.isArray(body)) {
    const list = body.map((e) => (typeof e === 'string' ? e : e?.description)).filter(Boolean);
    if (list.length) return list.join(' ');
  }
  const o = (body ?? {}) as Json;
  const errors = o['errors'];
  if (errors && typeof errors === 'object') {
    const list = Object.values(errors as Json).flat().map((e) =>
      typeof e === 'string' ? e : (e as { description?: string })?.description
    ).filter(Boolean);
    if (list.length) return list.join(' ');
  }
  return text(o, 'message', 'detail', 'title') || fallback;
}
