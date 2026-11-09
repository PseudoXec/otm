# Feedback UI (toasts, confirms, loading, progress)

All of it is mounted once in `app.html` and used through services, so any component can call it.

| Need | Use |
| --- | --- |
| Success / error message | `inject(ToastService)` → `toast.success('Saved.')`, `toast.error(err)`, `toast.warning()`, `toast.info()` |
| "Are you sure?" | `inject(ConfirmService)` → `await confirm.ask({...})` or `await confirm.danger({...})` |
| Confirm + run the request | pass `action: () => api.delete(id)` – the dialog shows a spinner, closes when done, and toasts the error if it fails (returns `false`) |
| Button spinner | `<button [appBusy]="saving()" [disabled]="saving()">` (`BusyDirective`) |
| Section / table loading | `<app-spinner label="Loading…" />` |
| Page-level progress bar | automatic: route changes, `ScholarshipDataService` calls and any `HttpClient` request (via `loadingInterceptor`) |
| "x of y" meter | `<app-progress label="…" [value]="n" [max]="total" />` (batch cards already have one) |
| Log out | `authService.signOut()` (confirms, spins, then toasts) |

Files: `services/{toast,confirm,loading}.service.ts`, `components/shared/feedback/*`, `interceptors/loading.interceptor.ts`, `styles/_feedback.scss`.

## Screen states

| State | Use |
| --- | --- |
| Loading | `<app-skeleton [rows]="5" [cols]="6" />` in a table row (first load only; later refreshes keep the old rows) |
| Empty | `<app-empty-state icon title description>` + a projected button. Show a "no data yet" version and a separate "no match → Clear filters" version |
| Error | keep a `loadError` signal and render `<app-error-state [message]="loadError()!" (retry)="reload()" />` |
| Disabled / press / hover / focus | global, in `styles/_feedback.scss`. Clickable rows need `class="clickable-row" tabindex="0"`; clickable cards need `role="button" tabindex="0"` |
