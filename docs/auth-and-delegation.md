# Authentication & Delegation System

## 1. Overview

The platform uses a centralized authentication and delegation engine located in `src/app/core/auth/` and `src/app/core/delegation/`. It implements a **Delegated Role-Based Access Control (RBAC)** architecture that decouples user credentials from dashboard privileges.

---

## 2. The Delegation Data Model

### `UserDashboardAccess` (`src/app/core/delegation/delegation.models.ts`)
```typescript
export interface UserDashboardAccess {
  id: string;
  userId: string;
  dashboardId: DashboardId; // 'scholarship' | 'travel_order' | 'scheduling'
  assignedAt: string;
  assignedBy: string;
  isActive: boolean;
}
```

- Each user has a primary role (`super_admin`, `admin`, `staff`, or `user`) and an account status (`active`, `pending`, `suspended`, `rejected`).
- Access to specific dashboards is recorded in the `user_dashboard_access` table managed by `SuperAdminService`.
- If a user has `role: 'super_admin'`, they inherently have global authorization across all dashboards.

---

## 3. End-to-End User Lifecycle

```
[ User Signs Up ] ──> Status: "Pending" ──> Directed to /pending-access
                             │
                             ▼
                 [ Super Admin Reviews at /super-admin ]
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
      [ Approved ]                       [ Rejected ]
   Assign Dashboards                  Account marked "rejected"
   (e.g., Scholarship)
            │
            ▼
[ User Logs In / Re-checks ]
            │
  Has 1 dashboard? ───────► Directly routed to that dashboard (e.g. /dashboard-staff)
  Has multiple dashboards? ─► Routed to /portal (Unified Hub with switcher)
```

---

## 4. Route Guards & Enforcement Chain

Routes in `src/app/app.routes.ts` are protected by specialized functional route guards:

| Guard | File | Purpose | Redirect On Fail |
| :--- | :--- | :--- | :--- |
| **`authGuard`** | `src/app/core/auth/auth.guard.ts` | Ensures user is authenticated | `/login` |
| **`superAdminGuard`** | `src/app/core/auth/super-admin.guard.ts` | Restricts `/super-admin` exclusively to `super_admin` users | `/portal` |
| **`dashboardAccessGuard`** | `src/app/core/auth/dashboard-access.guard.ts` | Checks `user_dashboard_access` table for the route's `dashboardId` | `/portal` (or `/pending-access` if pending) |
| **`roleGuard`** | `src/app/core/auth/role.guard.ts` | Checks if user's role satisfies `expectedRoles`. Super Admin and delegated users are safely mapped to prevent loops | Returns `UrlTree` to `/dashboard-staff` or `/portal` |

---

## 5. Infinite Loading Prevention & Timeout Fallback

In prior versions, navigating directly to a dashboard could cause an infinite loading spinner if the user's role and delegation state was being resolved asynchronously.

This has been permanently addressed:
1. **`dashboardAccessGuard`** intercepts unauthorized requests before the component instantiates.
2. `DashboardStaffComponent` (the single scholarship dashboard) implements a resilient 4-state state machine:
   - `'checking'`: Verifies permissions via `superAdminService.hasDashboardAccess(user.id, 'scholarship')`.
   - `'authorized'`: Renders dashboard controls and fetches administrative data.
   - `'unauthorized'`: Displays an immediate feedback card with a direct link back to `/portal`.
   - `'timeout'`: If verification or data fetching hangs past 4000ms, the timeout state triggers, rendering actionable fallback actions to ensure the UI never hangs indefinitely.
