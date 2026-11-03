import { DashboardId, UserAccountStatus } from './dashboard.models';

export type UserRole = 'admin' | 'staff';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  status: UserAccountStatus;
  office?: string;
  avatar?: string;
  designation?: string;
  createdAt: string;
  dashboards?: DashboardId[];
}

export interface LoginRequest {
  email: string;
  password: string;
  role?: UserRole;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}
