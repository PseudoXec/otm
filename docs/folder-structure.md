# Folder Structure

```
otm/
├── docs/                                 # This documentation
├── src/
│   ├── app/
│   │   ├── components/
│   │   │   ├── portal/                   # login, pending-access, dashboard-portal (/portal)
│   │   │   ├── scholarship/
│   │   │   │   ├── scholarship-dashboard/  # /scholarship: overview, applicants, batches
│   │   │   │   ├── exam-management/
│   │   │   │   ├── payout-management/
│   │   │   │   └── scholars/
│   │   │   ├── scheduling/               # /scheduling
│   │   │   ├── travel-order/             # /travel-order
│   │   │   └── shared/                   # modal, record-modal, badge, table, toggle-group, sidebar, header...
│   │   ├── guards/                       # auth.guard.ts, account-status.guard.ts
│   │   ├── interceptors/                 # auth.interceptor.ts (Bearer token, not wired yet)
│   │   ├── models/                       # auth, scholarship, dashboard models + dashboards.config.ts
│   │   ├── motion/                       # route transitions and motion profile
│   │   ├── services/                     # auth, scholarship-data, toast, confirm, page-trail...
│   │   ├── utils/
│   │   ├── app.config.ts / app.routes.ts / app.ts
│   └── styles/                           # tokens, global components, premium styles
```

## Where things live

| Looking for... | Path |
| :--- | :--- |
| Login / sign up | `src/app/components/portal/login/` |
| Route guards | `src/app/guards/` |
| Scholarship dashboard (applicants, batches) | `src/app/components/scholarship/scholarship-dashboard/` |
| Exams, payouts, scholars | `src/app/components/scholarship/{exam-management,payout-management,scholars}/` |
| Mock data store and seed data | `src/app/services/scholarship-data.service.ts` |
| "View details" popup used by batches, exams and payouts | `src/app/components/shared/record-modal/` |
| Dashboard list | `src/app/models/dashboards.config.ts` |
