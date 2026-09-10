# System Overview

## 1. Introduction & Purpose

The **Victoria MEAP Multi-Dashboard Platform** is an enterprise-grade municipal administrative management portal. It connects multiple administrative disciplines under a single unified authentication and delegation gateway:

1. **Super Admin Delegation System**: Allows municipal super administrators to review incoming account requests, approve or reject users, and granularly delegate operational permissions across one or more departmental dashboards.
2. **Scholarship Management Dashboard**: Full-featured system handling student applicant intake, examination scheduling, payout disbursements, scholar progress tracking, and municipal reporting. Supports dual roles (`admin` and `staff`).
3. **Travel Order Dashboard (Upcoming)**: Dedicated travel voucher and municipal vehicle/movement authorization workflow (Figma design ready).
4. **Scheduling Dashboard (Upcoming)**: Municipal calendar, hall reservations, and resource scheduling system (Figma design ready).
5. **Unified Portal & Auth**: Centralized login, account signup, pending state feedback, and multi-dashboard switcher.

---

## 2. Technology Stack

- **Framework**: Angular 19+ (Standalone Components, Signals, Computed Values, Functional Guards)
- **Tooling & Dev Server**: Vite with Angular CLI integration
- **Styling**: Modern SCSS with modular variables, glassmorphism accents, and Victoria brand palette (`#16a34a` emerald green, `#2563eb` sapphire blue, dark neutral tones)
- **Testing**: Vitest (`@analogjs/vite-plugin-angular` test environment)
- **State Management**: Angular Signals (`signal`, `computed`) with persistent LocalStorage reactive fallbacks

---

## 3. Isolation & Modularity Philosophy

Prior to this cleanup, files for various dashboards were mixed together under a flat `src/app/features/` folder with ambiguous filenames like `page2.js` or `utils.js`.

Under the new architecture:
- **Zero Cross-Dashboard Leaks**: Each dashboard lives in its own dedicated directory under `src/app/dashboards/`. The Scholarship dashboard does not rely on components or models from Travel Order, Scheduling, or Super Admin.
- **Shared vs Core Distinction**:
  - `src/app/core/`: Global foundational logic that is strictly dashboard-agnostic (Authentication, Delegation engine, Guards, Interceptors).
  - `src/app/shared/`: Reusable presentation components (stat cards, modals, headers, sidebars, badges) and shared utility models.
- **Explicit Domain Ownership**: Feature modules belonging to a specific dashboard (e.g. `exam-management` or `scholars`) reside directly inside that dashboard's `modules/` folder.
