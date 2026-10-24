import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { roleGuard } from './guards/role.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login'
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./components/portal/login/login.component').then((m) => m.LoginComponent),
    title: 'Office of the Mayor - Sign In'
  },
  {
    path: 'pending-access',
    loadComponent: () =>
      import('./components/portal/pending-access/pending-access.component').then(
        (m) => m.PendingAccessComponent
      ),
    canActivate: [authGuard],
    title: 'Office of the Mayor - Pending Access'
  },
  {
    path: 'portal',
    loadComponent: () =>
      import('./components/portal/dashboard-portal/dashboard-portal.component').then(
        (m) => m.DashboardPortalComponent
      ),
    canActivate: [authGuard],
    title: 'Office of the Mayor - Dashboards'
  },
  {
    path: 'dashboard-admin',
    loadComponent: () =>
      import('./components/scholarship/dashboard-admin/dashboard-admin.component').then(
        (m) => m.DashboardAdminComponent
      ),
    canActivate: [authGuard, roleGuard],
    data: { expectedRoles: ['admin'] },
    title: 'Victoria MEAP - Admin Dashboard'
  },
  {
    path: 'dashboard-staff',
    loadComponent: () =>
      import('./components/scholarship/dashboard-staff/dashboard-staff.component').then(
        (m) => m.DashboardStaffComponent
      ),
    canActivate: [authGuard, roleGuard],
    data: { expectedRoles: ['staff', 'admin'] },
    title: 'Victoria MEAP - Staff Portal'
  },
  {
    path: 'travel-order',
    loadComponent: () =>
      import('./components/travel-order/travel-order.component').then(
        (m) => m.TravelOrderComponent
      ),
    canActivate: [authGuard, roleGuard],
    data: { expectedRoles: ['admin', 'staff'] },
    title: 'Victoria MEAP - Travel Order'
  },
  {
    path: 'scheduling',
    loadComponent: () =>
      import('./components/scheduling/scheduling.component').then(
        (m) => m.SchedulingComponent
      ),
    canActivate: [authGuard, roleGuard],
    data: { expectedRoles: ['admin', 'staff'] },
    title: 'Victoria MEAP - Scheduling'
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];
