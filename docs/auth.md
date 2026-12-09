# Authentication & Access

## 1. One kind of account

There are no admin or staff roles. Every account is a plain **user** (`User` in `src/app/models/auth.models.ts`: id, name, email, status, optional phone / designation / avatar). Every active user can open every module.

## 2. Account status

| Status | What happens |
| :--- | :--- |
| `active` | Full access to every module |
| `pending` | Sent to `/pending-access` until approved |
| `suspended` / `rejected` | Sent back to `/login` |

New registrations start as `pending` (`AuthService.register`).

## 3. Guards (`src/app/guards/`)

| Guard | Purpose |
| :--- | :--- |
| `authGuard` | Must be signed in, otherwise redirect to `/login?returnUrl=...` |
| `accountStatusGuard` (`account-status.guard.ts`) | Applies the status table above |

Both are attached to `/portal`, `/scholarship`, `/travel-order` and `/scheduling` in `src/app/app.routes.ts`.

## 4. After login

`AuthService.navigateToHome()` picks the starting page: `/pending-access` for pending accounts, `/portal` when the user has more than one dashboard, otherwise `/scholarship`. The dashboard list itself is the static `DASHBOARDS` constant in `src/app/models/dashboards.config.ts`.

## 5. Scholarship screen states

`ScholarshipDashboardComponent` shows `checking`, `authorized` or `unauthorized`. It is `unauthorized` only when there is no signed-in user.
