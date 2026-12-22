import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { accountStatusGuard } from './guards/account-status.guard';
import { dashboardAccessGuard } from './guards/dashboard-access.guard';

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
    path: 'scholarship',
    loadComponent: () =>
      import('./components/scholarship/scholarship-dashboard/scholarship-dashboard.component').then(
        (m) => m.ScholarshipDashboardComponent
      ),
    canActivate: [authGuard, accountStatusGuard, dashboardAccessGuard],
    data: { dashboard: 'scholarship' },
    title: 'Victoria MEAP - Scholarship Dashboard'
  },
  {
    path: 'travel-order/fuel',
    loadComponent: () =>
      import('./components/travel-order/fuel-orders.component').then((m) => m.FuelOrdersComponent),
    canActivate: [authGuard, accountStatusGuard, dashboardAccessGuard],
    data: { dashboard: 'travel_order' },
    title: 'Victoria MEAP - Fuel Orders'
  },
  {
    path: 'travel-order',
    loadComponent: () =>
      import('./components/travel-order/travel-order.component').then(
        (m) => m.TravelOrderComponent
      ),
    canActivate: [authGuard, accountStatusGuard, dashboardAccessGuard],
    data: { dashboard: 'travel_order' },
    title: 'Victoria MEAP - Documents'
  },
  {
    path: 'scheduling',
    loadComponent: () =>
      import('./components/scheduling/scheduling.component').then(
        (m) => m.SchedulingComponent
      ),
    canActivate: [authGuard, accountStatusGuard, dashboardAccessGuard],
    data: { dashboard: 'scheduling' },
    title: 'Victoria MEAP - Scheduling'
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];
