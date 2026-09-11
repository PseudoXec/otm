import { Injectable, computed, signal } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { Dashboard, DashboardId, OfficeConfig, UserAccountStatus, UserDashboardAccess } from './delegation.models';
import { User, UserRole } from '../models/auth.models';

const STORAGE_USERS = 'meap_delegation_users_v3';
const STORAGE_ACCESS = 'meap_delegation_access_v3';
const STORAGE_DASHBOARDS = 'meap_delegation_dashboards_v3';
const STORAGE_OFFICES = 'meap_delegation_offices_v1';

@Injectable({
  providedIn: 'root'
})
export class SuperAdminService {
  // Pre-seeded initial data matching design-assets/superadmin.png
  private readonly defaultUsers: User[] = [
    {
      id: 'usr-superadmin-01',
      name: 'Maria Aquino',
      username: 'superadmin',
      email: 'superadmin@meap.gov.ph',
      role: 'super_admin',
      status: 'active',
      designation: 'Super Administrator',
      createdAt: 'Aug 1, 2026',
      office: 'Regional Headquarters',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80'
    },
    {
      id: 'usr-pending-01',
      name: 'Ana Bautista',
      username: 'anabautista',
      email: 'ana.bautista@gmail.com',
      role: 'staff',
      status: 'pending',
      office: 'Nueva Ecija Office',
      createdAt: 'Sept 8, 2026',
      dashboards: []
    },
    {
      id: 'usr-pending-02',
      name: 'Pia Fernandez',
      username: 'piafernandez',
      email: 'pia.fernandez@gmail.com',
      role: 'staff',
      status: 'pending',
      office: 'Tarlac Office',
      createdAt: 'Sept 9, 2026',
      dashboards: []
    },
    {
      id: 'usr-active-01',
      name: 'Juan Dela Cruz',
      username: 'juandelacruz',
      email: 'juan.delacruz@meap.gov.ph',
      role: 'staff',
      status: 'active',
      office: 'Bulacan Office',
      createdAt: 'Aug 14, 2026',
      dashboards: ['scholarship']
    },
    {
      id: 'usr-active-02',
      name: 'Liza Ramos',
      username: 'lizaramos',
      email: 'liza.ramos@meap.gov.ph',
      role: 'staff',
      status: 'active',
      office: 'Bulacan Office',
      createdAt: 'Aug 19, 2026',
      dashboards: ['scholarship', 'travel_order']
    },
    {
      id: 'usr-active-03',
      name: 'Mark Villanueva',
      username: 'markvillanueva',
      email: 'mark.villanueva@meap.gov.ph',
      role: 'admin',
      status: 'active',
      office: 'Nueva Ecija Office',
      createdAt: 'Aug 24, 2026',
      dashboards: ['scholarship', 'travel_order', 'scheduling']
    },
    {
      id: 'usr-active-04',
      name: 'Grace Santos',
      username: 'gracesantos',
      email: 'grace.santos@meap.gov.ph',
      role: 'staff',
      status: 'active',
      office: 'Tarlac Office',
      createdAt: 'Sept 1, 2026',
      dashboards: ['scholarship']
    }
  ];

  private readonly defaultDashboards: Dashboard[] = [
    {
      id: 'scholarship',
      name: 'Scholarship Dashboard',
      description: 'Program-wide monitoring, scholar administration, payouts & exams',
      status: 'active',
      route: '/dashboard-admin',
      icon: 'dashboard',
      systemEnabled: true
    },
    {
      id: 'travel_order',
      name: 'Travel Order Dashboard',
      description: 'Officer itineraries, travel requests, PO slips, and travel order endorsements.',
      status: 'active',
      route: '/travel-order',
      icon: 'flight',
      systemEnabled: true
    },
    {
      id: 'scheduling',
      name: 'Scheduling Dashboard',
      description: 'Calendar appointments, task management, and notification scheduling.',
      status: 'active',
      route: '/scheduling',
      icon: 'calendar',
      systemEnabled: true
    }
  ];

  private readonly defaultOffices: OfficeConfig[] = [
    { id: 'off-1', name: 'Bulacan Office' },
    { id: 'off-2', name: 'Nueva Ecija Office' },
    { id: 'off-3', name: 'Tarlac Office' }
  ];

  // Reactive signals
  readonly users = signal<User[]>(this.loadUsers());
  readonly dashboards = signal<Dashboard[]>(this.loadDashboards());
  readonly offices = signal<OfficeConfig[]>(this.loadOffices());
  readonly userAccessList = signal<UserDashboardAccess[]>(this.loadAccess());

  // Derived signals
  readonly pendingUsers = computed(() =>
    this.users().filter((u) => u.status === 'pending')
  );

  readonly allSignUps = computed(() =>
    this.users().filter((u) => u.role !== 'super_admin' && u.status !== 'pending')
  );

  readonly pendingCount = computed(() => this.pendingUsers().length);

  constructor() {
    this.ensureAccessListInitialized();
  }

  /**
   * Approve a pending user and assign office + delegated dashboards
   */
  approveUser(
    userId: string,
    office: string,
    dashboardIds: DashboardId[],
    roleOrAdminId?: UserRole | string,
    adminId = 'usr-superadmin-01'
  ): void {
    let assignedRole: UserRole | undefined;
    let actualAdminId = adminId;
    if (roleOrAdminId === 'admin' || roleOrAdminId === 'staff' || roleOrAdminId === 'super_admin') {
      assignedRole = roleOrAdminId;
    } else if (typeof roleOrAdminId === 'string' && roleOrAdminId) {
      actualAdminId = roleOrAdminId;
    }

    const now = new Date().toISOString();
    const updatedUsers = this.users().map((u) => {
      if (u.id === userId) {
        return {
          ...u,
          status: 'active' as UserAccountStatus,
          office,
          dashboards: dashboardIds,
          role: assignedRole || (u.role === 'admin' ? 'admin' : 'staff')
        };
      }
      return u;
    });

    // Update access entries
    const otherAccess = this.userAccessList().filter((a) => a.userId !== userId);
    const newAccess: UserDashboardAccess[] = dashboardIds.map((dashId) => ({
      id: `acc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      dashboardId: dashId,
      grantedBy: actualAdminId,
      grantedAt: now
    }));

    this.saveUsers(updatedUsers);
    this.saveAccess([...otherAccess, ...newAccess]);
  }

  /**
   * Reject a pending sign-up
   */
  rejectUser(userId: string): void {
    const updatedUsers = this.users().map((u) => {
      if (u.id === userId) {
        return {
          ...u,
          status: 'rejected' as UserAccountStatus
        };
      }
      return u;
    });
    this.saveUsers(updatedUsers);
  }

  /**
   * Update delegation access and office for an existing user
   */
  updateUserAccess(
    userId: string,
    office: string,
    dashboardIds: DashboardId[],
    status?: UserAccountStatus,
    roleOrAdminId?: UserRole | string,
    adminId = 'usr-superadmin-01'
  ): void {
    let assignedRole: UserRole | undefined;
    let actualAdminId = adminId;
    if (roleOrAdminId === 'admin' || roleOrAdminId === 'staff' || roleOrAdminId === 'super_admin') {
      assignedRole = roleOrAdminId;
    } else if (typeof roleOrAdminId === 'string' && roleOrAdminId) {
      actualAdminId = roleOrAdminId;
    }

    const now = new Date().toISOString();
    const updatedUsers = this.users().map((u) => {
      if (u.id === userId) {
        return {
          ...u,
          office,
          dashboards: dashboardIds,
          ...(status ? { status } : {}),
          role: assignedRole || (u.role === 'admin' ? 'admin' : 'staff')
        };
      }
      return u;
    });

    const otherAccess = this.userAccessList().filter((a) => a.userId !== userId);
    const newAccess: UserDashboardAccess[] = dashboardIds.map((dashId) => ({
      id: `acc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      userId,
      dashboardId: dashId,
      grantedBy: actualAdminId,
      grantedAt: now
    }));

    this.saveUsers(updatedUsers);
    this.saveAccess([...otherAccess, ...newAccess]);
  }

  /**
   * Revoke / suspend user access
   */
  toggleUserSuspension(userId: string): void {
    const updatedUsers = this.users().map((u) => {
      if (u.id === userId) {
        const nextStatus: UserAccountStatus = u.status === 'active' ? 'suspended' : 'active';
        return { ...u, status: nextStatus };
      }
      return u;
    });
    this.saveUsers(updatedUsers);
  }

  /**
   * Toggle dashboard availability system-wide
   */
  toggleDashboardSystemWide(dashboardId: DashboardId, enabled: boolean): void {
    const updated = this.dashboards().map((d) => {
      if (d.id === dashboardId) {
        return { ...d, systemEnabled: enabled };
      }
      return d;
    });
    this.saveDashboards(updated);
  }

  /**
   * Office management
   */
  addOffice(name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newOffice: OfficeConfig = {
      id: `off-${Date.now()}`,
      name: trimmed
    };
    const updated = [...this.offices(), newOffice];
    this.saveOffices(updated);
  }

  deleteOffice(officeId: string): void {
    const updated = this.offices().filter((o) => o.id !== officeId);
    this.saveOffices(updated);
  }

  /**
   * Find user by username or email
   */
  findUserByUsernameOrEmail(identifier: string): User | undefined {
    const target = identifier.trim().toLowerCase();
    return this.users().find(
      (u) =>
        u.username.toLowerCase() === target ||
        u.email.toLowerCase() === target
    );
  }

  /**
   * Find user by ID
   */
  findUserById(userId: string): User | undefined {
    return this.users().find((u) => u.id === userId);
  }

  /**
   * Get active and system-enabled dashboards delegated to a specific user
   */
  getActiveDelegatedDashboardsForUser(userId: string): Dashboard[] {
    const user = this.findUserById(userId);
    if (!user || user.status !== 'active') return [];

    // Super admin has access to all active dashboards
    if (user.role === 'super_admin') {
      return this.dashboards().filter((d) => d.systemEnabled);
    }

    // Read directly from user_dashboard_access table (userAccessList)
    const userAccessRecords = this.userAccessList().filter((a) => a.userId === userId);
    const delegatedIds = new Set<DashboardId>([
      ...userAccessRecords.map((a) => a.dashboardId),
      ...((user.dashboards as DashboardId[]) || [])
    ]);

    const systemDashboards = this.dashboards();
    return systemDashboards.filter(
      (d) => delegatedIds.has(d.id) && d.systemEnabled
    );
  }

  /**
   * Synchronous check whether a user has active delegated access to a specific dashboard
   * by querying the user_dashboard_access table.
   */
  checkUserHasDashboardAccess(userId: string, dashboardId: DashboardId): boolean {
    const user = this.findUserById(userId);
    if (!user || user.status !== 'active') return false;
    if (user.role === 'super_admin') return true;

    // Check system-wide dashboard availability
    const dashboard = this.dashboards().find((d) => d.id === dashboardId);
    if (!dashboard || !dashboard.systemEnabled) return false;

    // Query user_dashboard_access table
    const hasAccessRow = this.userAccessList().some(
      (a) => a.userId === userId && a.dashboardId === dashboardId
    );
    const hasInUserArray = !!(user.dashboards && user.dashboards.includes(dashboardId));

    return hasAccessRow || hasInUserArray;
  }

  /**
   * Asynchronous verification with observable (simulating backend query)
   */
  verifyDashboardAccess(userId: string, dashboardId: DashboardId): Observable<boolean> {
    const hasAccess = this.checkUserHasDashboardAccess(userId, dashboardId);
    return of(hasAccess).pipe(delay(100));
  }

  /**
   * Register a new user into delegation system with 'pending' status
   */
  registerUser(newUser: User): void {
    const exists = this.users().some(
      (u) =>
        u.username.toLowerCase() === newUser.username.toLowerCase() ||
        u.email.toLowerCase() === newUser.email.toLowerCase()
    );
    if (!exists) {
      const updated = [newUser, ...this.users()];
      this.saveUsers(updated);
    }
  }

  /**
   * Reset data to default factory mocks
   */
  resetToDefaults(): void {
    this.saveUsers(this.defaultUsers);
    this.saveDashboards(this.defaultDashboards);
    this.saveOffices(this.defaultOffices);
    this.saveAccess([]);
    this.ensureAccessListInitialized();
  }

  // --- Internal Storage Helpers ---

  private loadUsers(): User[] {
    try {
      const data = localStorage.getItem(STORAGE_USERS);
      if (data) {
        const users: User[] = JSON.parse(data);
        return users.map((u) => {
          let updated = { ...u };
          if (updated.id === 'usr-active-03' && updated.dashboards && !updated.dashboards.includes('travel_order')) {
            updated.dashboards = [...updated.dashboards, 'travel_order'];
          }
          if ((updated.role as any) === 'user') {
            updated.role = updated.id === 'usr-active-03' ? 'admin' : 'staff';
          }
          return updated;
        });
      }
    } catch {}
    return this.defaultUsers;
  }

  private saveUsers(users: User[]): void {
    this.users.set(users);
    try {
      localStorage.setItem(STORAGE_USERS, JSON.stringify(users));
    } catch {}
  }

  private loadDashboards(): Dashboard[] {
    try {
      const data = localStorage.getItem(STORAGE_DASHBOARDS);
      if (data) {
        const list: Dashboard[] = JSON.parse(data);
        return list.map((d) => {
          if (d.id === 'travel_order') {
            return {
              ...d,
              status: 'active',
              route: '/travel-order',
              description: 'Officer itineraries, travel requests, PO slips, and travel order endorsements.'
            };
          }
          return d;
        });
      }
    } catch {}
    return this.defaultDashboards;
  }

  private saveDashboards(dashboards: Dashboard[]): void {
    this.dashboards.set(dashboards);
    try {
      localStorage.setItem(STORAGE_DASHBOARDS, JSON.stringify(dashboards));
    } catch {}
  }

  private loadOffices(): OfficeConfig[] {
    try {
      const data = localStorage.getItem(STORAGE_OFFICES);
      if (data) return JSON.parse(data);
    } catch {}
    return this.defaultOffices;
  }

  private saveOffices(offices: OfficeConfig[]): void {
    this.offices.set(offices);
    try {
      localStorage.setItem(STORAGE_OFFICES, JSON.stringify(offices));
    } catch {}
  }

  private loadAccess(): UserDashboardAccess[] {
    try {
      const data = localStorage.getItem(STORAGE_ACCESS);
      if (data) return JSON.parse(data);
    } catch {}
    return [];
  }

  private saveAccess(access: UserDashboardAccess[]): void {
    this.userAccessList.set(access);
    try {
      localStorage.setItem(STORAGE_ACCESS, JSON.stringify(access));
    } catch {}
  }

  private ensureAccessListInitialized(): void {
    const currentAccess = [...this.userAccessList()];
    let updated = false;
    const now = new Date().toISOString();

    for (const user of this.users()) {
      if (user.dashboards && user.dashboards.length > 0) {
        for (const dId of user.dashboards) {
          const exists = currentAccess.some(
            (a) => a.userId === user.id && a.dashboardId === dId
          );
          if (!exists) {
            currentAccess.push({
              id: `acc-${user.id}-${dId}`,
              userId: user.id,
              dashboardId: dId,
              grantedBy: 'usr-superadmin-01',
              grantedAt: now
            });
            updated = true;
          }
        }
      }
    }

    if (updated || this.userAccessList().length === 0) {
      this.saveAccess(currentAccess);
    }
  }
}
