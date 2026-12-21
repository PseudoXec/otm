import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AccountBarComponent } from '../shared/account-bar/account-bar.component';
import { BreadcrumbsComponent, Crumb } from '../shared/breadcrumbs/breadcrumbs.component';
import { EmptyStateComponent } from '../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../shared/feedback/error-state.component';
import { SkeletonComponent } from '../shared/feedback/skeleton.component';
import { PaginationComponent } from '../shared/pagination/pagination.component';
import { AuditLog, AuditLogApiService } from '../../services/audit-log-api.service';
import { createLoader } from '../../api/resource-loader';
import { debounced } from '../../api/debounced';
import { PageQuery } from '../../models/api.models';

const PAGE_SIZE = 20;

/** Pretty-prints the JSON the server stores for old / new values; anything else is shown as it is. */
function pretty(raw: string): string {
  if (!raw) return '';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

@Component({
  selector: 'app-audit-log',
  imports: [FormsModule, AccountBarComponent, BreadcrumbsComponent, EmptyStateComponent, ErrorStateComponent, SkeletonComponent, PaginationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="al-main" id="main-content" tabindex="-1">
      <app-breadcrumbs [items]="crumbs" />
      <div class="al-head">
        <div>
          <h1 class="al-title">Audit Log</h1>
          <p class="al-sub">Who changed what, and when. Read-only.</p>
        </div>
        <app-account-bar />
      </div>

      <form class="al-filters" (submit)="$event.preventDefault()">
        <input class="al-input al-search" type="search" placeholder="Search summary, user or record" aria-label="Search" [ngModel]="search()" (ngModelChange)="search.set($event); page.set(1)" name="q" />
        <input class="al-input" type="text" placeholder="Module" aria-label="Module" [ngModel]="module()" (ngModelChange)="module.set($event); page.set(1)" name="module" />
        <input class="al-input" type="text" placeholder="Action" aria-label="Action" [ngModel]="action()" (ngModelChange)="action.set($event); page.set(1)" name="action" />
        <input class="al-input" type="text" placeholder="Outcome (e.g. Success)" aria-label="Outcome" [ngModel]="outcome()" (ngModelChange)="outcome.set($event); page.set(1)" name="outcome" />
        <label class="al-date">From <input class="al-input" type="date" [ngModel]="from()" (ngModelChange)="from.set($event); page.set(1)" name="from" /></label>
        <label class="al-date">To <input class="al-input" type="date" [ngModel]="to()" (ngModelChange)="to.set($event); page.set(1)" name="to" /></label>
        @if (hasFilters()) {
          <button type="button" class="al-clear" (click)="clear()">Clear filters</button>
        }
      </form>

      @if (loader.state() === 'error') {
        <app-error-state [title]="'Couldn\\'t load the audit log'" [message]="loader.error()?.message ?? ''" [retrying]="loader.state() === 'loading'" (retry)="loader.reload()" />
      } @else if (loader.state() === 'loading' && rows().length === 0) {
        <app-skeleton [rows]="8" [cols]="5" />
      } @else if (rows().length === 0) {
        <app-empty-state icon="search" [title]="hasFilters() ? 'No entries match your filters' : 'No audit entries yet'" description="Changes made in the system will appear here." />
      } @else {
        <div class="al-table-wrap">
          <table class="al-table">
            <thead>
              <tr><th>Time</th><th>User</th><th>Module</th><th>Action</th><th>Record</th><th>Summary</th><th>Outcome</th></tr>
            </thead>
            <tbody>
              @for (r of rows(); track r.id) {
                <tr tabindex="0" (click)="open(r)" (keydown.enter)="open(r)">
                  <td data-label="Time" class="nowrap">{{ r.time }}</td>
                  <td data-label="User">{{ r.userName }}</td>
                  <td data-label="Module">{{ r.module }}</td>
                  <td data-label="Action">{{ r.action }}</td>
                  <td data-label="Record">{{ r.entityType }} {{ r.entityId }}</td>
                  <td data-label="Summary" class="summary">{{ r.summary }}</td>
                  <td data-label="Outcome"><span class="chip" [class.bad]="!isOk(r)">{{ r.outcome }}</span></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pagination [total]="total()" [page]="page()" [pageSize]="pageSize" (pageChange)="page.set($event)" />
      }

      @if (selected(); as r) {
        <div class="al-backdrop" (click)="close()">
          <section class="al-dialog" role="dialog" aria-modal="true" aria-labelledby="al-dlg-title" (click)="$event.stopPropagation()">
            <header class="al-dlg-head">
              <h2 id="al-dlg-title">{{ r.action }} · {{ r.entityType }} {{ r.entityId }}</h2>
              <button type="button" class="al-x" aria-label="Close" (click)="close()">×</button>
            </header>
            <p class="al-dlg-sum">{{ r.summary }}</p>
            <dl class="al-dl">
              <dt>Time</dt><dd>{{ r.time }}</dd>
              <dt>User</dt><dd>{{ r.userName }} @if (r.userRoles) { <span class="muted">({{ r.userRoles }})</span> }</dd>
              <dt>Module</dt><dd>{{ r.module }}</dd>
              <dt>Request</dt><dd>{{ r.httpMethod }} {{ r.requestPath }}</dd>
              <dt>Outcome</dt><dd><span class="chip" [class.bad]="!isOk(r)">{{ r.outcome }}</span> {{ r.failureReason }}</dd>
              @if (r.ipAddress) { <dt>IP address</dt><dd>{{ r.ipAddress }}</dd> }
              <dt>Correlation ID</dt><dd class="mono">{{ r.correlationId }}</dd>
            </dl>
            @if (r.oldValues || r.newValues) {
              <div class="al-diff">
                <div><h3>Before</h3><pre>{{ pretty(r.oldValues) || '—' }}</pre></div>
                <div><h3>After</h3><pre>{{ pretty(r.newValues) || '—' }}</pre></div>
              </div>
            }
          </section>
        </div>
      }
    </main>
  `,
  styles: `
    .al-main { max-width: 80rem; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
    .al-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin: 1rem 0 1.25rem; }
    .al-title { margin: 0; font-size: 1.6rem; }
    .al-sub { margin: 0.2rem 0 0; color: var(--color-text-muted, #6b7280); }
    .al-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-bottom: 1rem; }
    .al-input { padding: 0.5rem 0.7rem; border: 1px solid var(--color-border, #d5dae2); border-radius: 8px; background: var(--color-surface, #fff); font: inherit; min-width: 9rem; }
    .al-search { flex: 1 1 16rem; }
    .al-date { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; color: var(--color-text-muted, #6b7280); }
    .al-clear { border: 0; background: none; color: var(--color-primary, #4777c5); font: inherit; cursor: pointer; text-decoration: underline; }
    .al-table-wrap { overflow-x: auto; border: 1px solid var(--color-border, #e3e7ee); border-radius: 12px; background: var(--color-surface, #fff); }
    .al-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    .al-table th { text-align: left; padding: 0.7rem 0.8rem; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #6b7280); border-bottom: 1px solid var(--color-border, #e3e7ee); }
    .al-table td { padding: 0.65rem 0.8rem; border-bottom: 1px solid var(--color-border, #eef0f3); vertical-align: top; }
    .al-table tbody tr { cursor: pointer; }
    .al-table tbody tr:hover, .al-table tbody tr:focus-visible { background: var(--color-primary-pale, #eef3fb); outline: none; }
    .nowrap { white-space: nowrap; }
    .summary { max-width: 26rem; }
    .chip { display: inline-block; padding: 0.1rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #e3f4ea; color: #25613f; }
    .chip.bad { background: #fbe4e1; color: #9b2c22; }
    .al-backdrop { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 1rem; background: rgba(15, 23, 42, 0.45); }
    .al-dialog { width: min(52rem, 100%); max-height: 90vh; overflow: auto; padding: 1.25rem 1.5rem; border-radius: 14px; background: var(--color-surface, #fff); }
    .al-dlg-head { display: flex; justify-content: space-between; gap: 1rem; }
    .al-dlg-head h2 { margin: 0; font-size: 1.15rem; }
    .al-x { border: 0; background: none; font-size: 1.6rem; line-height: 1; cursor: pointer; }
    .al-dlg-sum { margin: 0.5rem 0 1rem; }
    .al-dl { display: grid; grid-template-columns: 9rem 1fr; gap: 0.35rem 1rem; margin: 0 0 1rem; font-size: 0.88rem; }
    .al-dl dt { color: var(--color-text-muted, #6b7280); }
    .al-dl dd { margin: 0; overflow-wrap: anywhere; }
    .muted { color: var(--color-text-muted, #6b7280); }
    .mono { font-family: ui-monospace, monospace; font-size: 0.8rem; }
    .al-diff { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    .al-diff h3 { margin: 0 0 0.3rem; font-size: 0.8rem; text-transform: uppercase; color: var(--color-text-muted, #6b7280); }
    .al-diff pre { margin: 0; padding: 0.7rem; max-height: 18rem; overflow: auto; border-radius: 8px; background: var(--color-surface-muted, #f4f6f9); font-size: 0.78rem; }
    @media (max-width: 720px) {
      .al-head { flex-direction: column; }
      .al-diff { grid-template-columns: 1fr; }
      .al-dl { grid-template-columns: 1fr; }
      .al-table thead { display: none; }
      .al-table, .al-table tbody, .al-table tr, .al-table td { display: block; width: 100%; }
      .al-table tr { padding: 0.5rem 0; border-bottom: 1px solid var(--color-border, #e3e7ee); }
      .al-table td { border: 0; padding: 0.2rem 0.8rem; }
      .al-table td::before { content: attr(data-label) ': '; font-weight: 700; color: var(--color-text-muted, #6b7280); }
    }
  `
})
export class AuditLogComponent {
  private readonly api = inject(AuditLogApiService);
  readonly pageSize = PAGE_SIZE;
  readonly crumbs: Crumb[] = [{ label: 'Dashboards', route: '/portal' }, { label: 'Audit Log' }];

  readonly search = signal('');
  readonly module = signal('');
  readonly action = signal('');
  readonly outcome = signal('');
  readonly from = signal('');
  readonly to = signal('');
  readonly page = signal(1);
  private readonly searchQ = debounced(this.search);
  private readonly moduleQ = debounced(this.module);
  private readonly actionQ = debounced(this.action);
  private readonly outcomeQ = debounced(this.outcome);

  readonly rows = signal<AuditLog[]>([]);
  readonly total = signal(0);
  readonly selected = signal<AuditLog | null>(null);

  private readonly query = computed<PageQuery>(() => ({
    page: this.page(),
    pageSize: PAGE_SIZE,
    search: this.searchQ().trim(),
    filters: { module: this.moduleQ().trim(), action: this.actionQ().trim(), outcome: this.outcomeQ().trim(), from: this.from(), to: this.to() }
  }));
  readonly loader = createLoader(
    this.query,
    (q) => this.api.list(q),
    (r) => {
      this.rows.set(r.items);
      this.total.set(r.total);
      if (r.items.length === 0 && r.total > 0 && this.page() > 1) this.page.set(r.totalPages);
    }
  );
  readonly hasFilters = computed(() => !!(this.search() || this.module() || this.action() || this.outcome() || this.from() || this.to()));
  readonly pretty = pretty;

  isOk = (r: AuditLog): boolean => /success|ok|succeed/i.test(r.outcome);
  open(r: AuditLog): void { this.selected.set(r); }
  @HostListener('document:keydown.escape') close(): void { this.selected.set(null); }
  clear(): void {
    this.search.set(''); this.module.set(''); this.action.set(''); this.outcome.set(''); this.from.set(''); this.to.set(''); this.page.set(1);
  }
}
