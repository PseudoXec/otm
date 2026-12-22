export type DashboardId = 'scholarship' | 'travel_order' | 'scheduling' | 'audit_log' | 'activity' | 'staff_access';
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
