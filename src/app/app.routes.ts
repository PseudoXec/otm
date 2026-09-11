import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { roleGuard } from './core/auth/role.guard';
import { superAdminGuard } from './core/auth/super-admin.guard';
import { dashboardAccessGuard } from './core/auth/dashboard-access.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login'
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./dashboards/portal/login/login.component').then((m) => m.LoginComponent),
    title: 'Victoria MEAP - Sign In'
  },
  {
    path: 'super-admin',
    loadComponent: () =>
      import('./dashboards/super-admin/super-admin.component').then(
        (m) => m.SuperAdminComponent
      ),
    canActivate: [authGuard, superAdminGuard],
    title: 'Victoria MEAP - Super Admin Delegation'
  },
  {
    path: 'pending-access',
    loadComponent: () =>
      import('./dashboards/portal/pending-access/pending-access.component').then(
        (m) => m.PendingAccessComponent
      ),
    canActivate: [authGuard],
    title: 'Victoria MEAP - Pending Access'
  },
  {
    path: 'portal',
    loadComponent: () =>
      import('./dashboards/portal/hub/dashboard-portal.component').then(
        (m) => m.DashboardPortalComponent
      ),
    canActivate: [authGuard],
    title: 'Victoria MEAP - Unified Portal'
  },
  {
    path: 'dashboard-admin',
    loadComponent: () =>
      import('./dashboards/scholarship/admin/dashboard-admin.component').then(
        (m) => m.DashboardAdminComponent
      ),
    canActivate: [authGuard, dashboardAccessGuard, roleGuard],
    data: { dashboardId: 'scholarship', expectedRoles: ['admin', 'super_admin'] },
    title: 'Victoria MEAP - Admin Dashboard'
  },
  {
    path: 'dashboard-staff',
    loadComponent: () =>
      import('./dashboards/scholarship/staff/dashboard-staff.component').then(
        (m) => m.DashboardStaffComponent
      ),
    canActivate: [authGuard, dashboardAccessGuard, roleGuard],
    data: { dashboardId: 'scholarship', expectedRoles: ['staff', 'admin'] },
    title: 'Victoria MEAP - Staff Portal'
  },
  {
    path: 'travel-order',
    loadComponent: () =>
      import('./dashboards/travel-order/travel-order.component').then(
        (m) => m.TravelOrderComponent
      ),
    canActivate: [authGuard, dashboardAccessGuard],
    data: { dashboardId: 'travel_order' },
    title: 'Victoria MEAP - Travel Order'
  },
  {
    path: 'scheduling',
    loadComponent: () =>
      import('./dashboards/scheduling/scheduling.component').then(
        (m) => m.SchedulingComponent
      ),
    canActivate: [authGuard, dashboardAccessGuard],
    data: { dashboardId: 'scheduling' },
    title: 'Victoria MEAP - Scheduling'
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];
