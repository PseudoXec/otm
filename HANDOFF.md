# OTM front end: hand-off (before the API exists)

Everything below runs today against an in-memory mock backend. Nothing in the screens knows the backend is fake,
so connecting the real API is a matter of turning the mock off and making the real endpoints match what the
services already call.

## 1. Switch to the real API

1. `src/environments/environment.prod.ts` (and `environment.ts` for dev): set `apiBaseUrl`, and `useMocks: false`.
2. Make the endpoints in section 3 exist (paths, shapes and error format are the contract).
3. Delete the mock layer (section 2). Nothing else imports it.

Other settings in the same files: `mockDelayMs` (simulated latency, 500ms in dev) and `requestTimeoutMs`
(a request with no answer after this long fails with "taking too long" and a Retry button).

## 2. Delete when the backend is real

| Path | What it is |
| --- | --- |
| `src/app/mock/` | mock routes, seed data, and the in-memory Scholarship engine |
| `src/app/interceptors/mock-api.interceptor.ts` | answers API calls from the mock routes |
| `src/app/app.config.ts` | the `if (environment.useMocks) { register...Mocks() }` block and `mockApiInterceptor` |
| `AuthService` | the two hard-coded test accounts (`test@victoria.gov.ph` / `test1234`, admin; `viewer@victoria.gov.ph` / `viewer1234`, read-only) |

The `*.spec.ts` files that import from `mock/` use the mock as a test double. Either keep the mock for tests or
replace those with HttpTestingController tests.

## 3. What the services call (the contract to confirm)

All paths are relative to `apiBaseUrl`. Lists take `page`, `pageSize`, `search`, `sortBy`, `sortDir` plus filters,
and return `{ items, total, page, pageSize, totalPages }` (Travel Order, Scheduling). Scholarship lists return plain arrays.

**Errors** must look like `{ "message": "readable text", "fieldErrors": { "fieldName": ["message"] } }`:

| Status | What the app does |
| --- | --- |
| 400 | `fieldErrors` keys must equal the form control names; each message shows under its field and clears on edit. With no `fieldErrors`, `message` is shown as a toast. |
| 401 | signs the user out, goes to `/login?returnUrl=...`, shows "session expired" |
| 403 / 404 / 500 | error screen with Retry (loads) or toast (saves) |

**Travel Order** (`services/travel-order-api.service.ts`)
`GET /travel-order/tickets` (filters `dateIso`, `vehicleType`), `GET /travel-order/summary?date=`,
`POST /travel-order/tickets`, `PUT /travel-order/tickets/:id/printed`, `DELETE /travel-order/tickets/:id`;
`GET|POST /travel-order/drivers`, `PUT|DELETE /travel-order/drivers/:id`; same for `/vehicles`.
The server makes the TT/PO numbers and each driver's and vehicle's `tripCount`, and refuses to delete a driver or vehicle that is on a record.

**Scheduling** (`services/scheduling-api.service.ts`)
`GET /scheduling/tasks` (filters `status`, `from`, `to`), `POST`, `PUT /tasks/:id`, `PUT /tasks/:id/done`, `DELETE`;
`GET|POST /scheduling/people`, `PUT|DELETE /people/:id` (with `taskCount`);
`GET /scheduling/events` (filters `status`, `from`, `to`), `GET /events/highlights`, `POST`, `PUT|DELETE /events/:id`;
`GET|PUT /scheduling/settings`.

**Applicants are now on the real API** (`/api/Otm/meap/applicants`; mapping in `src/app/api/meap-applicants.ts`).
There are no application batches: applicants are a raw list, and batching only exists on exams and payouts.
Still assumed, please confirm with the backend: the status text (`Pending Review` / `Eligible for Examination` /
`Rejected`), that `citizenId` and `examBatchId` may be left out (0) on create, and that `examBatchId` can be
cleared to take an applicant out of an exam batch. Applicant documents are kept in this browser only until the
file endpoints exist (`docFilesOf` / `saveDocFiles` in the same file; delete them then).
Everything below this note is still the mock, except applicants.

**Scholarship** (`services/scholarship-data.service.ts`, 41 endpoints under `/scholarship`)
`applicant-batches`, `applicants`, `exams` (+ `/batches`, `/eligible`), `exam-batches/:id/(applicants|attendees|results)`,
`scholars` (+ `disqualify`, `reinstate`), `payouts` (+ `/batches`, `/eligible`), `payout-batches/:id/(scholars|claims)`, `dashboard`.
The full list is in `scholarship-data.service.ts`; each method is one line.

The server-side rules the screens rely on are in `mock/scholarship.engine.ts` (duplicate names and emails, the
exam, results, scholar and payout chain) and `mock/travel-order.mock.ts` / `mock/scheduling.mock.ts`. Treat them as the spec.

## 4. Decisions for the backend team

- **Scholarship lists** return full arrays and the screens page them. Fine for hundreds of rows; if they will be
  thousands, move them to the `{ items, total, ... }` shape like the other two modules.
- **Roles are enforced on the screen only.** `admin` / `staff` can write, `viewer` cannot (buttons hidden), and
  `user.dashboards` decides which dashboards open. Hiding is cosmetic: the API must refuse the same actions.
  An account with no `role` is treated as `staff`.
- **Sorting:** no screen offers column sorting yet. The list endpoints accept `sortBy` / `sortDir` if wanted.
- **Documents:** applicants store file names only. `ScholarshipDataService.documentUrl()` is the one place to point at real files.
- **Notification log** (Scheduling) is built in the browser. Real delivery and its log belong on the server.
- **Token** is kept in `localStorage` (web). A native app should use secure storage.
- **Printing a travel order** marks it printed (a write). Viewers can still print; hide it if that should be refused.

## 5. How the front end is organised

| Folder | Purpose |
| --- | --- |
| `src/app/api/` | `ApiClient` (the only HttpClient user), error mapping, `createLoader` (load + retry + cancel stale), `debounced`, `url-state`, `form-errors` |
| `src/app/models/` | request / response types and shared limits (`validation.ts`) |
| `src/app/services/*-api.service.ts` | one service per module; components never call HTTP |
| `src/app/interceptors/` | token, loading bar, 401 + timeout handling, mock |
| `src/app/guards/` | auth, account status, dashboard access, role directives |
| `src/app/mock/` | everything fake (section 2) |

Behaviours every list and form shares: skeleton while loading, empty vs no-results screens, error screen with Retry,
300ms search debounce, page / search / filters kept in the address bar, field-level validation with messages,
save buttons that lock while saving, toasts for results, an offline banner, and a 15s request timeout.

## 6. Checks

- `ng test`: 110 unit and screen tests (services, mock backend, guards, directives, screens).
- A real-browser pass in Chromium covered: layout at phone, tablet and desktop widths on every screen and modal; the
  viewer and admin flows; 401, 500 and offline handling; address-bar sync; every Scholarship form's messages.
- **Not yet checked on a real phone:** the on-screen keyboard and the notch. These were simulated (a shrunken screen
  and Chrome's safe-area override). Please try the forms on a real iPhone and Android before sign-off.
