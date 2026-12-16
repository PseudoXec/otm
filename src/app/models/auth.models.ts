import { DashboardId, UserAccountStatus } from './dashboard.models';

/**
 * admin / staff: full access. viewer: can look but not create, edit or delete.
 * An account with no role is treated as staff, so existing accounts keep working.
 */
export type UserRole = 'admin' | 'staff' | 'viewer';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  status: UserAccountStatus;
  office?: string;
  avatar?: string;
  designation?: string;
  createdAt: string;
  dashboards?: DashboardId[];
  role?: UserRole;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  office: string;
  position: string;
  photo?: File | null;
}

export interface AuthResponse {
  token: string;
  user: User;
}
