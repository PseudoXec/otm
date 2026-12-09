# Overview

The **Victoria MEAP Platform** is an Angular standalone application (signals, functional route guards, SCSS) for the Office of the Mayor. It has one sign-in and a few modules:

1. **Scholarship** (`/scholarship`): applicant intake and batches, exam scheduling and results, scholars (active / disqualified / completed), and payouts.
2. **Travel Order** (`/travel-order`) and **Scheduling** (`/scheduling`).
3. **Portal** (`/portal`): picker shown when an account has more than one dashboard.

All accounts are equal: there are no admin or staff roles. See [auth.md](./auth.md).

## Code layout

- `src/app/components/`: screens and shared UI (`shared/` holds reusable pieces such as the modal, badge, toggle group and `record-modal`).
- `src/app/services/`: auth and the data services (`scholarship-data.service.ts` is the mock store the backend will replace).
- `src/app/guards/`, `interceptors/`, `models/`, `motion/`, `utils/`.
- `src/styles/`: global design tokens and shared component styles.

The mock data layer is documented against the future backend in `BACKEND_NOTES.md` and `LOOSE_ENDS.txt`.
