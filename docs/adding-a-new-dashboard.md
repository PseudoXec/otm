# Guide: Adding a New Dashboard to Victoria MEAP

This guide provides a step-by-step walkthrough for adding a new dashboard (such as Travel Order or Scheduling from Figma) to the Victoria MEAP platform while adhering to our isolation principles and delegation system.

---

## Step 1: Register the Dashboard ID

Open `src/app/core/delegation/delegation.models.ts` and add your new dashboard identifier to the `DashboardId` union:

```typescript
export type DashboardId = 'scholarship' | 'travel_order' | 'scheduling' | 'new_dashboard';
```

---

## Step 2: Register Dashboard Metadata in Super Admin Engine

In `src/app/core/delegation/super-admin.service.ts`, add the dashboard entry to `defaultDashboards`:

```typescript
{
  id: 'new_dashboard',
  name: 'New Department Dashboard',
  description: 'Manage departmental tasks, requests, and logs.',
  icon: 'ri-briefcase-line',
  route: '/new-dashboard',
  badge: 'Active',
  status: 'active', // or 'coming_soon'
  color: '#059669',
  allowedRoles: ['admin', 'staff']
}
```

This immediately registers the dashboard inside:
- Super Admin's delegation modal (can be assigned to users).
- Multi-dashboard switcher hub (`/portal`).

---

## Step 3: Create the Dashboard Folder

Create a dedicated domain folder under `src/app/dashboards/`:

```
src/app/dashboards/new-dashboard/
├── new-dashboard.component.ts
├── new-dashboard.component.html
├── new-dashboard.component.scss
├── services/                     # If needed: data services
└── modules/                      # If needed: sub-features
```

Example standalone component:
```typescript
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SidebarComponent } from '../../../shared/components/sidebar/sidebar.component';
import { HeaderComponent } from '../../../shared/components/header/header.component';

@Component({
  selector: 'app-new-dashboard',
  standalone: true,
  imports: [CommonModule, SidebarComponent, HeaderComponent],
  templateUrl: './new-dashboard.component.html',
  styleUrls: ['./new-dashboard.component.scss']
})
export class NewDashboardComponent {
  // Implementation logic
}
```

---

## Step 4: Register the Route with Access Guards

In `src/app/app.routes.ts`, add the new route protected by `authGuard` and `dashboardAccessGuard`:

```typescript
{
  path: 'new-dashboard',
  loadComponent: () =>
    import('./dashboards/new-dashboard/new-dashboard.component').then(
      (m) => m.NewDashboardComponent
    ),
  canActivate: [authGuard, dashboardAccessGuard],
  data: { dashboardId: 'new_dashboard' },
  title: 'Victoria MEAP - New Dashboard'
}
```

---

## Step 5: Verification Checklist

1. **Build Verification**: Run `npm run build` to ensure no circular dependencies or broken imports.
2. **Unit Tests**: Run `npm test -- --watch=false` to verify all test suites continue to pass.
3. **Delegation Test**: Log in as `superadmin` at `/super-admin`, grant a user access to the new dashboard, and confirm that user can access `/new-dashboard`.
