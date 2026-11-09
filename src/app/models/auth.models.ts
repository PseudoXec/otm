import { DashboardId, UserAccountStatus } from './dashboard.models';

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
}

export interface LoginRequest {
  email: string;
  password: string;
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
