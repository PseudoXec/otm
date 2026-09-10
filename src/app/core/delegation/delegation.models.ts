export type DashboardId = 'scholarship' | 'travel_order' | 'scheduling';
export type DashboardStatus = 'active' | 'not_built_yet' | 'disabled';

export interface Dashboard {
  id: DashboardId;
  name: string;
  description: string;
  status: DashboardStatus;
  route: string;
  icon: string;
  systemEnabled: boolean;
}

export type UserAccountStatus = 'pending' | 'active' | 'rejected' | 'suspended';

export interface UserDashboardAccess {
  id: string;
  userId: string;
  dashboardId: DashboardId;
  grantedBy: string; // ID of super admin who assigned
  grantedAt: string; // ISO date string
}

export interface OfficeConfig {
  id: string;
  name: string;
}
