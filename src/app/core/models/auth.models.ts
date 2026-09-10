import { DashboardId, UserAccountStatus } from '../delegation/delegation.models';

export type UserRole = 'super_admin' | 'admin' | 'staff' | 'user';

export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  status: UserAccountStatus;
  office?: string;
  avatar?: string;
  designation?: string;
  createdAt: string;
  dashboards?: DashboardId[];
}

export interface LoginRequest {
  usernameOrEmail: string;
  password: string;
  role?: UserRole;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  username: string;
  password: string;
  birthdate: string;
  gender: string;
  address: string;
  role?: UserRole;
  requestedOffice?: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

