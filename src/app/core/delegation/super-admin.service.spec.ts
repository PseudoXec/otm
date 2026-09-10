import { TestBed } from '@angular/core/testing';
import { SuperAdminService } from './super-admin.service';
import { AuthService } from '../auth/auth.service';
import { Router } from '@angular/router';

describe('SuperAdminService & Delegation Flow', () => {
  let service: SuperAdminService;
  let authService: AuthService;
  let routerSpy: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    routerSpy = { navigate: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        SuperAdminService,
        AuthService,
        { provide: Router, useValue: routerSpy }
      ]
    });

    service = TestBed.inject(SuperAdminService);
    authService = TestBed.inject(AuthService);
    service.resetToDefaults();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should initialize with pre-seeded users matching superadmin.png', () => {
    const users = service.users();
    expect(users.length).toBeGreaterThanOrEqual(7);

    const superAdmin = users.find((u) => u.role === 'super_admin');
    expect(superAdmin).toBeDefined();
    expect(superAdmin?.name).toBe('Maria Aquino');

    const pending = service.pendingUsers();
    expect(pending.length).toBe(2);
    expect(pending.map((u) => u.name)).toContain('Ana Bautista');
    expect(pending.map((u) => u.name)).toContain('Pia Fernandez');
  });

  it('should list all 3 registered destination dashboards', () => {
    const dashboards = service.dashboards();
    expect(dashboards.length).toBe(3);
    expect(dashboards.map((d) => d.id)).toEqual(['scholarship', 'travel_order', 'scheduling']);

    const scholarship = dashboards.find((d) => d.id === 'scholarship');
    expect(scholarship?.status).toBe('active');

    const travelOrder = dashboards.find((d) => d.id === 'travel_order');
    expect(travelOrder?.status).toBe('not_built_yet');

    const scheduling = dashboards.find((d) => d.id === 'scheduling');
    expect(scheduling?.status).toBe('not_built_yet');
  });

  it('should approve a pending user and assign office and multiple dashboards', () => {
    expect(service.pendingCount()).toBe(2);

    const ana = service.pendingUsers().find((u) => u.name === 'Ana Bautista')!;
    service.approveUser(ana.id, 'Nueva Ecija Office', ['scholarship', 'scheduling']);

    expect(service.pendingCount()).toBe(1);

    const updatedAna = service.findUserById(ana.id)!;
    expect(updatedAna.status).toBe('active');
    expect(updatedAna.office).toBe('Nueva Ecija Office');
    expect(updatedAna.dashboards).toEqual(['scholarship', 'scheduling']);
  });

  it('should update user access and toggle user suspension', () => {
    const juan = service.users().find((u) => u.name === 'Juan Dela Cruz')!;
    expect(juan.status).toBe('active');

    // Toggle suspension
    service.toggleUserSuspension(juan.id);
    expect(service.findUserById(juan.id)?.status).toBe('suspended');

    // Reactivate
    service.toggleUserSuspension(juan.id);
    expect(service.findUserById(juan.id)?.status).toBe('active');

    // Update access
    service.updateUserAccess(juan.id, 'Bulacan Office', ['scholarship', 'travel_order']);
    expect(service.findUserById(juan.id)?.dashboards).toEqual(['scholarship', 'travel_order']);
  });

  it('should manage offices in settings (add and delete)', () => {
    const initialOffices = service.offices();
    expect(initialOffices.length).toBe(3);

    service.addOffice('Pampanga Office');
    expect(service.offices().length).toBe(4);
    expect(service.offices().some((o) => o.name === 'Pampanga Office')).toBe(true);

    const added = service.offices().find((o) => o.name === 'Pampanga Office')!;
    service.deleteOffice(added.id);
    expect(service.offices().length).toBe(3);
  });

  it('should toggle dashboard availability system-wide', () => {
    service.toggleDashboardSystemWide('scholarship', false);
    const dash = service.dashboards().find((d) => d.id === 'scholarship')!;
    expect(dash.systemEnabled).toBe(false);

    // Active delegated list for a user should exclude system-disabled dashboards
    const juan = service.users().find((u) => u.name === 'Juan Dela Cruz')!;
    const activeForJuan = service.getActiveDelegatedDashboardsForUser(juan.id);
    expect(activeForJuan.some((d) => d.id === 'scholarship')).toBe(false);
  });

  describe('Routing Logic on Login / Navigation', () => {
    it('should route super_admin to /super-admin', () => {
      const superAdmin = service.users().find((u) => u.role === 'super_admin')!;
      authService.navigateToRoleDashboard(superAdmin);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/super-admin']);
    });

    it('should route pending users to /pending-access', () => {
      const pendingUser = service.pendingUsers()[0];
      authService.navigateToRoleDashboard(pendingUser);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/pending-access']);
    });

    it('should route single dashboard user to their specific dashboard', () => {
      const singleUser = service.users().find((u) => u.name === 'Juan Dela Cruz')!;
      authService.navigateToRoleDashboard(singleUser);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/dashboard-staff']);
    });

    it('should route multi-dashboard user to /portal', () => {
      const multiUser = service.users().find((u) => u.name === 'Mark Villanueva')!;
      authService.navigateToRoleDashboard(multiUser);
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/portal']);
    });

    it('should confirm delegated dashboard access directly from user_dashboard_access table', () => {
      const ana = service.pendingUsers().find((u) => u.name === 'Ana Bautista')!;
      // Before approval: no access
      expect(service.checkUserHasDashboardAccess(ana.id, 'scholarship')).toBe(false);

      // Super admin delegates scholarship access to Ana (creating a row in user_dashboard_access)
      service.approveUser(ana.id, 'Nueva Ecija Office', ['scholarship']);

      // After delegation: access is immediately recognized
      expect(service.checkUserHasDashboardAccess(ana.id, 'scholarship')).toBe(true);

      // Scheduling was not delegated to Ana -> returns false
      expect(service.checkUserHasDashboardAccess(ana.id, 'scheduling')).toBe(false);
    });
  });
});

