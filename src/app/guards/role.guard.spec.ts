import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { roleGuard } from './role.guard';
import { AuthService } from '../services/auth.service';
import { User } from '../models/auth.models';
import { signal } from '@angular/core';

describe('roleGuard (RBAC)', () => {
  let mockAuthService: { currentUser: ReturnType<typeof signal<User | null>> };
  let router: Router;

  const adminUser: User = {
    id: 'usr-admin',
    name: 'Admin User',
    username: 'admin',
    email: 'admin@victoria.gov.ph',
    role: 'admin',
    status: 'active',
    createdAt: '2026-01-01'
  };

  const staffUser: User = {
    id: 'usr-staff',
    name: 'Staff User',
    username: 'staff',
    email: 'staff@victoria.gov.ph',
    role: 'staff',
    status: 'active',
    createdAt: '2026-01-01'
  };

  const pendingUser: User = {
    id: 'usr-pending',
    name: 'Pending User',
    username: 'pending',
    email: 'pending@victoria.gov.ph',
    role: 'staff',
    status: 'pending',
    createdAt: '2026-01-01'
  };

  beforeEach(() => {
    mockAuthService = {
      currentUser: signal<User | null>(null)
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: mockAuthService }
      ]
    });

    router = TestBed.inject(Router);
  });

  const runGuard = (routeData: Record<string, any>, url: string = '/test') => {
    const routeSnapshot = { data: routeData } as unknown as ActivatedRouteSnapshot;
    const stateSnapshot = { url } as RouterStateSnapshot;
    return TestBed.runInInjectionContext(() => roleGuard(routeSnapshot, stateSnapshot));
  };

  describe('Scenario 1: Scholarship Feature', () => {
    it('allows admin to access /dashboard-admin', () => {
      mockAuthService.currentUser.set(adminUser);
      const result = runGuard({ expectedRoles: ['admin'] }, '/dashboard-admin');
      expect(result).toBe(true);
    });

    it('blocks staff from accessing /dashboard-admin and redirects to /pending-access', () => {
      mockAuthService.currentUser.set(staffUser);
      const result = runGuard({ expectedRoles: ['admin'] }, '/dashboard-admin');
      expect(result instanceof UrlTree).toBe(true);
      expect((result as UrlTree).toString()).toBe('/pending-access');
    });

    it('allows staff to access /dashboard-staff', () => {
      mockAuthService.currentUser.set(staffUser);
      const result = runGuard({ expectedRoles: ['staff', 'admin'] }, '/dashboard-staff');
      expect(result).toBe(true);
    });

    it('allows admin to access /dashboard-staff per expectedRoles', () => {
      mockAuthService.currentUser.set(adminUser);
      const result = runGuard({ expectedRoles: ['staff', 'admin'] }, '/dashboard-staff');
      expect(result).toBe(true);
    });
  });

  describe('Scenario 2: Travel Order Feature', () => {
    it('allows admin to access /travel-order', () => {
      mockAuthService.currentUser.set(adminUser);
      const result = runGuard({ expectedRoles: ['admin', 'staff'] }, '/travel-order');
      expect(result).toBe(true);
    });

    it('allows staff to access /travel-order', () => {
      mockAuthService.currentUser.set(staffUser);
      const result = runGuard({ expectedRoles: ['admin', 'staff'] }, '/travel-order');
      expect(result).toBe(true);
    });
  });

  describe('Scenario 3: Scheduling Feature', () => {
    it('allows admin to access /scheduling', () => {
      mockAuthService.currentUser.set(adminUser);
      const result = runGuard({ expectedRoles: ['admin', 'staff'] }, '/scheduling');
      expect(result).toBe(true);
    });

    it('allows staff to access /scheduling', () => {
      mockAuthService.currentUser.set(staffUser);
      const result = runGuard({ expectedRoles: ['admin', 'staff'] }, '/scheduling');
      expect(result).toBe(true);
    });
  });

  describe('Status and Authentication checks', () => {
    it('redirects unauthenticated users to /login with returnUrl', () => {
      mockAuthService.currentUser.set(null);
      const result = runGuard({ expectedRoles: ['admin'] }, '/dashboard-admin');
      expect(result instanceof UrlTree).toBe(true);
      expect((result as UrlTree).toString()).toContain('/login');
    });

    it('redirects pending users to /pending-access', () => {
      mockAuthService.currentUser.set(pendingUser);
      const result = runGuard({ expectedRoles: ['admin', 'staff'] }, '/travel-order');
      expect(result instanceof UrlTree).toBe(true);
      expect((result as UrlTree).toString()).toBe('/pending-access');
    });
  });
});
