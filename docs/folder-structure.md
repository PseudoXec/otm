# Folder Structure & "Where Things Live" Directory

## 1. Directory Tree

```
c:/otm/
├── docs/                               # System documentation
│   ├── README.md                       # Documentation hub & quick start
│   ├── overview.md                     # High-level architecture & tech stack
│   ├── folder-structure.md             # This folder map & file index
│   ├── auth-and-delegation.md          # Auth flow, RBAC, and delegation model
│   └── adding-a-new-dashboard.md       # Step-by-step guide to add new dashboards
│
├── src/
│   ├── app/
│   │   ├── core/                       # Global singleton infrastructure
│   │   │   ├── auth/                   # Authentication service & guards
│   │   │   │   ├── auth.service.ts     # Login, logout, registration, reactive user state
│   │   │   │   ├── auth.guard.ts       # Validates logged-in state
│   │   │   │   ├── role.guard.ts       # Validates user role matches route
│   │   │   │   ├── super-admin.guard.ts# Guards /super-admin for super_admin role only
│   │   │   │   └── dashboard-access.guard.ts # Validates user_dashboard_access permissions
│   │   │   │
│   │   │   ├── delegation/             # Super Admin delegation engine
│   │   │   │   ├── delegation.models.ts# Dashboard, DashboardId, OfficeConfig, UserDashboardAccess
│   │   │   │   ├── super-admin.service.ts # State store for users, access delegations, and audits
│   │   │   │   └── super-admin.service.spec.ts # 11 unit tests for delegation logic
│   │   │   │
│   │   │   ├── interceptors/           # HTTP Interceptors (JWT token injection)
│   │   │   │   └── auth.interceptor.ts
│   │   │   │
│   │   │   └── models/                 # Core domain models
│   │   │       └── auth.models.ts      # User, UserRole, LoginRequest, RegisterRequest
│   │   │
│   │   ├── dashboards/                 # Domain-isolated dashboards
│   │   │   ├── super-admin/            # Super Admin Delegation Dashboard
│   │   │   │   ├── super-admin.component.ts
│   │   │   │   ├── super-admin.component.html
│   │   │   │   ├── super-admin.component.scss
│   │   │   │   └── super-admin.component.spec.ts
│   │   │   │
│   │   │   ├── scholarship/            # Scholarship Management Dashboard
│   │   │   │   ├── admin/              # Scholarship Admin View (/dashboard-admin)
│   │   │   │   │   ├── dashboard-admin.component.ts
│   │   │   │   │   ├── dashboard-admin.component.html
│   │   │   │   │   ├── dashboard-admin.component.scss
│   │   │   │   │   └── dashboard-admin.component.spec.ts
│   │   │   │   │
│   │   │   │   ├── staff/              # Scholarship Staff View (/dashboard-staff)
│   │   │   │   │   ├── dashboard-staff.component.ts
│   │   │   │   │   ├── dashboard-staff.component.html
│   │   │   │   │   └── dashboard-staff.component.scss
│   │   │   │   │
│   │   │   │   ├── modules/            # Scholarship Sub-Features
│   │   │   │   │   ├── exam-management/
│   │   │   │   │   ├── payout-management/
│   │   │   │   │   └── scholars/
│   │   │   │   │
│   │   │   │   └── services/           # Scholarship-scoped Data Stores
│   │   │   │       ├── admin-data.service.ts
│   │   │   │       └── staff-data.service.ts
│   │   │   │
│   │   │   ├── travel-order/           # Travel Order Dashboard (Figma Ready)
│   │   │   │   └── travel-order.component.ts
│   │   │   │
│   │   │   ├── scheduling/             # Scheduling Dashboard (Figma Ready)
│   │   │   │   └── scheduling.component.ts
│   │   │   │
│   │   │   └── portal/                 # Gateway / Entrypoint Pages
│   │   │       ├── login/              # Unified Login & Account Registration
│   │   │       ├── pending-access/     # Approval Wait State with Auto-Refresh
│   │   │       └── hub/                # Multi-Dashboard Selector Hub (/portal)
│   │   │
│   │   ├── shared/                     # Reusable UI & Presentation Components
│   │   │   ├── components/
│   │   │   │   ├── badge/              # Status badge component
│   │   │   │   ├── header/             # Common top navbar with user profile dropdown
│   │   │   │   ├── modal/              # Accessible modal dialog container
│   │   │   │   ├── sidebar/            # Dynamic navigation sidebar
│   │   │   │   └── stat-card/          # Metric / KPI summary card
│   │   │   └── models/
│   │   │       └── scholarship.models.ts # Applicant, Scholar, PayoutSchedule, ExamSchedule
│   │   │
│   │   ├── app.config.ts               # Angular application bootstrap providers
│   │   ├── app.routes.ts               # Application routes & lazy-loading definitions
│   │   └── app.ts                      # Root AppComponent
│   │
│   └── styles.scss                     # Global utility classes & design system tokens
```

---

## 2. "Where Things Live" Quick Index

| Looking For... | Go To Path |
| :--- | :--- |
| **Super Admin delegation dashboard** | `src/app/dashboards/super-admin/super-admin.component.ts` |
| **Delegation data, users & permissions** | `src/app/core/delegation/super-admin.service.ts` |
| **Delegation types (`user_dashboard_access`)** | `src/app/core/delegation/delegation.models.ts` |
| **Route guards (`dashboardAccessGuard`, `roleGuard`)** | `src/app/core/auth/` |
| **Scholarship Admin dashboard** | `src/app/dashboards/scholarship/admin/dashboard-admin.component.ts` |
| **Scholarship Staff dashboard** | `src/app/dashboards/scholarship/staff/dashboard-staff.component.ts` |
| **Scholarship sub-features (Exams, Payouts, Scholars)** | `src/app/dashboards/scholarship/modules/` |
| **Scholarship data stores & mock seed data** | `src/app/dashboards/scholarship/services/` |
| **Login and Signup screen** | `src/app/dashboards/portal/login/login.component.ts` |
| **Pending access screen** | `src/app/dashboards/portal/pending-access/pending-access.component.ts` |
| **Multi-dashboard hub** | `src/app/dashboards/portal/hub/dashboard-portal.component.ts` |
| **Travel Order placeholder** | `src/app/dashboards/travel-order/travel-order.component.ts` |
| **Scheduling placeholder** | `src/app/dashboards/scheduling/scheduling.component.ts` |
| **Shared UI widgets (Header, Sidebar, Badge, Modal)** | `src/app/shared/components/` |
| **Route mapping** | `src/app/app.routes.ts` |
