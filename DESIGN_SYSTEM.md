# Victoria MEAP design system

One source of truth: `src/styles/`. Components use tokens, never raw values. `npm run lint:design` fails the check if a component adds a hard-coded hex color, a hard-coded `font-size`, or an off-scale breakpoint.

## Files
| File | What lives there |
|---|---|
| `_variables.scss` | Color, spacing, radius and shadow tokens |
| `_typography.scss` | Font families, font-size scale, weights, line heights, heading roles |
| `_motion.scss` | Easing and transition tokens |
| `_mixins.scss` | `flex-center`, `flex-between`, `card-base`, `truncate`, `modal-backdrop`... |
| `_global-components.scss` / `styles.scss` | Buttons (`.btn-primary/-secondary/-danger`), table container, form controls, `.table-responsive`, KPI card row (`.counter-cards-grid`, add `--4` for four cards) |
| `_feedback.scss` | Focus ring, skip link, toast / confirm styling |

## Typography
- Display / headings: `--font-display` (Fraunces). Body / UI: `--font-family` (Hanken Grotesk). Mono: `--font-mono`.
- Sizes: only `var(--font-size-*)`. Core scale: 3xs 10 · 2xs 11 · xs 12 · sm 13 · base 14 · md 15 · lg 16 · xl 18 · 2xl 20 · 3xl 24 · 4xl 28 · 5xl 32.
  The named in-between sizes (`label`, `caption`, `compact`, `body-sm`...) exist for historic components; **prefer the core scale for new work.**
- Weights: `--font-weight-*`. Page titles use `--heading-page-*`, panels `--heading-panel-*`, modals `--heading-modal-*`.

## Color
- Brand: `--color-primary*` (teal, from the municipal seal) and `--brand-yellow*` (seal yellow, accents / active nav only).
- Surfaces: `--bg-app`, `--bg-card`, `--bg-muted`, `--bg-secondary`. Text: `--text-main`, `--text-muted`, `--text-light`, `--text-white`. Lines: `--border-*`.
- Status: success `--status-active-*`, warning `--status-pending-*` / `--status-warning-*`, danger `--color-danger*`, info `--status-eligible-*`.
- Rules: no hex in component styles. White text is `--text-white`, white surface is `--bg-card`. Need a new color? Add a token to `_variables.scss` first.
- Exception: print documents (travel order / trip ticket / PO) are written to a separate window with no CSS variables, so they keep literal values.

## Spacing, radius, shadow
- Spacing: `--space-3xs … --space-6xl` (0.15 · 0.25 · 0.35 · 0.5 · 0.75 · 1 · 1.25 · 1.5 · 1.75 · 2 · 2.5 · 3 rem). Use for `padding`, `margin`, `gap`.
- Radius: `--radius-xs … --radius-5xl`, `--radius-full` (pills), `--radius-circle`.
- Shadow: `--shadow-sm / md / lg / modal / popover`, focus rings `--shadow-focus-ring`.

## Breakpoints (max-width, mobile-first overrides)
| Name | Value | Typical use |
|---|---|---|
| phone | `600px` | single column, stacked toolbars |
| tablet | `720px` | tables become cards / filters wrap |
| laptop | `959px` (`min-width: 960px` pairs with it) | sidebar becomes a drawer |
| wide | `1100px` | multi-column dashboards collapse |

Also respected everywhere: `prefers-reduced-motion`, `hover: none` (touch), `forced-colors`.
Heights use `100dvh` (with a `100vh` fallback) so mobile browser toolbars don't cut content off.

## Reusable components (`src/app/components/shared/`)
`app-header` · `app-sidebar` · `app-breadcrumbs` · `app-pagination` · `app-modal` + `appDialog` directive (focus trap, Esc, ARIA) · `app-badge` · `app-stat-card` · `app-batch-card` · `app-toggle-group` · `app-donut-chart` · feedback set (`app-empty-state`, `app-error-state`, `app-skeleton`, `app-spinner`, toast, confirm dialog, progress bar).

Rules: reuse these before writing new markup; buttons are always the global `.btn-*` classes (do not redefine them per component); every modal panel gets `appDialog`; every table sits in `.table-responsive` or `.meap-table-container`.

## Known follow-ups (not blocking)
- Search box, filter select and form input styles are still repeated in a few component stylesheets; moving them into `_global-components.scss` would remove ~150 lines.
- About 600 spacing values off the scale (0.4, 0.6, 0.65, 0.85...) remain literal; adopt the scale as screens are touched.

## Tables on phones
Tables stack into labelled cards at 720px and below. Nothing to do per table: `table.meap-table` / `table.task-table` get `StackTableDirective` (import it in the component), which copies each column header into `data-label` on the cells. Use `colspan` for empty/loading rows; leave the header text of an actions column empty-looking ("Action") and it renders as a button row.

## Checks
- `npm run lint:design` – token rules. `npm run shots` – screenshots at 390 / 820 / 1366px into `shots/`, fails on console errors or sideways page scroll. `npm run check:contrast` – WCAG AA text contrast on rendered screens. Both browser checks need `npx ng build --configuration development` and Playwright (`pip install playwright && playwright install chromium`). All run in CI.
