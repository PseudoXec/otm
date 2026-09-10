# Victoria MEAP — Architecture & Engineering Documentation

Welcome to the technical documentation for the **Victoria MEAP Multi-Dashboard Platform**. This application is an Angular 19+ standalone application managing public administration operations across multiple departmental dashboards (Scholarship, Travel Order, Scheduling, and Super Admin Delegation).

---

## 📚 Documentation Index

1. **[System Overview](file:///c:/otm/docs/overview.md)**
   - High-level architecture, tech stack, and module isolation principles.
2. **[Folder Structure & "Where Things Live" Directory](file:///c:/otm/docs/folder-structure.md)**
   - Complete directory layout, dashboard boundaries, and quick index of key files.
3. **[Authentication & Delegation System](file:///c:/otm/docs/auth-and-delegation.md)**
   - End-to-end auth lifecycle, RBAC, Super Admin delegation model (`user_dashboard_access`), and route guards.
4. **[Adding a New Dashboard (Step-by-Step Guide)](file:///c:/otm/docs/adding-a-new-dashboard.md)**
   - Walkthrough for onboarding new Figma dashboards (such as Travel Order or Scheduling) into the delegation hierarchy.

---

## 🚀 Quick Commands

| Action | Command | Purpose |
| :--- | :--- | :--- |
| **Start Development Server** | `npm start` | Launches Vite/Angular dev server on `http://localhost:4200` |
| **Run Production Build** | `npm run build` | Compiles optimized standalone chunks into `dist/otm` |
| **Run Automated Tests** | `npm test -- --watch=false` | Executes Vitest unit tests across all dashboards |

---

## 🏛 Architecture Snapshot

```
                            ┌────────────────────────┐
                            │  Unified Portal / Login │
                            └───────────┬────────────┘
                                        │ Authenticates
                                        ▼
                      ┌───────────────────────────────────┐
                      │    Super Admin Delegation Guard   │
                      │       user_dashboard_access       │
                      └─────────────────┬─────────────────┘
                                        │
         ┌──────────────────────────────┼─────────────────────────────┐
         ▼                              ▼                             ▼
┌───────────────────┐         ┌───────────────────┐         ┌───────────────────┐
│  Super Admin Hub  │         │  Unified Portal   │         │  Pending Access   │
│  /super-admin     │         │  /portal          │         │  /pending-access  │
└───────────────────┘         └─────────┬─────────┘         └───────────────────┘
                                        │
           ┌────────────────────────────┼────────────────────────────┐
           ▼                            ▼                            ▼
┌───────────────────────┐   ┌───────────────────────┐   ┌───────────────────────┐
│ Scholarship Dashboard │   │ Travel Order Dashboard│   │ Scheduling Dashboard  │
│ /dashboard-admin      │   │ /travel-order         │   │ /scheduling           │
│ /dashboard-staff      │   │ (Figma Ready)         │   │ (Figma Ready)         │
└───────────────────────┘   └───────────────────────┘   └───────────────────────┘
```
