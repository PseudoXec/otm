import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs/operators';
import { debounced } from '../../api/debounced';
import { toApiError } from '../../api/api-error';
import { createLoader } from '../../api/resource-loader';
import { CanWriteDirective } from '../../guards/role.directives';
import { PageQuery } from '../../models/api.models';
import { FuelOrder, FuelOrderRequest, TRAVEL_LIMITS } from '../../models/travel-order.models';
import { AUDIT_ENTITY, HistoryTarget } from '../../services/audit-log-api.service';
import { ConfirmService } from '../../services/confirm.service';
import { FuelOrderApiService } from '../../services/fuel-order-api.service';
import { ToastService } from '../../services/toast.service';
import { AccountBarComponent } from '../shared/account-bar/account-bar.component';
import { BreadcrumbsComponent, Crumb } from '../shared/breadcrumbs/breadcrumbs.component';
import { EmptyStateComponent } from '../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../shared/feedback/error-state.component';
import { SkeletonComponent } from '../shared/feedback/skeleton.component';
import { PaginationComponent } from '../shared/pagination/pagination.component';
import { RecordHistoryComponent } from '../shared/record-history/record-history.component';

const PAGE_SIZE = 15;
const today = () => new Date().toISOString().slice(0, 10);

/** Fuel purchase orders on their own: list, add, edit, delete. */
@Component({
  selector: 'app-fuel-orders',
  imports: [FormsModule, CanWriteDirective, AccountBarComponent, BreadcrumbsComponent, EmptyStateComponent, ErrorStateComponent, SkeletonComponent, PaginationComponent, RecordHistoryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="fo-main" id="main-content" tabindex="-1">
      <app-record-history [target]="historyTarget()" (closed)="historyTarget.set(null)" />
      <app-breadcrumbs [items]="crumbs" />
      <div class="fo-head">
        <div>
          <h1 class="fo-title">Fuel Orders</h1>
          <p class="fo-sub">Purchase orders for fuel. Each one is shown with its PO number.</p>
        </div>
        <div class="fo-head-actions">
          <button *appCanWrite type="button" class="fo-btn primary" (click)="openAdd()">New fuel order</button>
          <app-account-bar />
        </div>
      </div>

      <form class="fo-filters" (submit)="$event.preventDefault()">
        <input class="fo-input fo-search" type="search" placeholder="Search person or purpose" aria-label="Search" [ngModel]="search()" (ngModelChange)="search.set($event); page.set(1)" name="q" />
        <label class="fo-date">From <input class="fo-input" type="date" [ngModel]="from()" (ngModelChange)="from.set($event); page.set(1)" name="from" /></label>
        <label class="fo-date">To <input class="fo-input" type="date" [ngModel]="to()" (ngModelChange)="to.set($event); page.set(1)" name="to" /></label>
      </form>

      @if (loader.state() === 'error') {
        <app-error-state [title]="'Couldn\\'t load fuel orders'" [message]="loader.error()?.message ?? ''" [retrying]="loader.state() === 'loading'" (retry)="loader.reload()" />
      } @else if (loader.state() === 'loading' && rows().length === 0) {
        <app-skeleton [rows]="6" [cols]="5" />
      } @else if (rows().length === 0) {
        <app-empty-state icon="search" title="No fuel orders found" description="Fuel orders you create will appear here." />
      } @else {
        <div class="fo-wrap">
          <table class="fo-table">
            <thead><tr><th>PO no.</th><th>Date</th><th>Requesting person</th><th>Purpose</th><th class="num">Liters</th><th></th></tr></thead>
            <tbody>
              @for (r of rows(); track r.id) {
                <tr>
                  <td data-label="PO no.">{{ r.poNo }}</td>
                  <td data-label="Date" class="nowrap">{{ r.date }}</td>
                  <td data-label="Requesting person">{{ r.requestingPerson }}</td>
                  <td data-label="Purpose">{{ r.purpose }}</td>
                  <td data-label="Liters" class="num">{{ r.quantity }}</td>
                  <td class="actions">
                    <button type="button" class="fo-link" (click)="historyTarget.set({ type: AUDIT.fuelOrder, id: r.id, title: r.poNo })">History</button>
                    <button *appCanWrite type="button" class="fo-link" (click)="openEdit(r)">Edit</button>
                    <button *appCanWrite type="button" class="fo-link danger" (click)="remove(r)">Delete</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <app-pagination [total]="total()" [page]="page()" [pageSize]="pageSize" (pageChange)="page.set($event)" />
      }

      @if (form(); as f) {
        <div class="fo-backdrop" (click)="closeForm()">
          <section class="fo-dialog" role="dialog" aria-modal="true" aria-labelledby="fo-dlg" (click)="$event.stopPropagation()">
            <h2 id="fo-dlg" class="fo-dlg-title">{{ editing() ? 'Edit fuel order' : 'New fuel order' }}</h2>
            <label for="fo-date">Date</label>
            <input id="fo-date" class="fo-input" type="date" [(ngModel)]="f.date" name="date" />
            @if (errors()['date']) { <small class="fo-err">{{ errors()['date'] }}</small> }
            <label for="fo-person">Requesting person</label>
            <input id="fo-person" class="fo-input" type="text" maxlength="200" [(ngModel)]="f.requestingPerson" name="person" />
            @if (errors()['requestingPerson']) { <small class="fo-err">{{ errors()['requestingPerson'] }}</small> }
            <label for="fo-purpose">Purpose</label>
            <input id="fo-purpose" class="fo-input" type="text" maxlength="500" [(ngModel)]="f.purpose" name="purpose" />
            @if (errors()['purpose']) { <small class="fo-err">{{ errors()['purpose'] }}</small> }
            <label for="fo-liters">Liters</label>
            <input id="fo-liters" class="fo-input" type="number" min="1" [max]="limits.maxLiters" [(ngModel)]="f.quantity" name="quantity" />
            @if (errors()['quantity']) { <small class="fo-err">{{ errors()['quantity'] }}</small> }
            @if (formError()) { <p class="fo-err" role="alert">{{ formError() }}</p> }
            <div class="fo-dlg-actions">
              <button type="button" class="fo-btn" (click)="closeForm()" [disabled]="saving()">Cancel</button>
              <button type="button" class="fo-btn primary" (click)="save()" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
            </div>
          </section>
        </div>
      }
    </main>
  `,
  styles: `
    .fo-main { max-width: 72rem; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
    .fo-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin: 1rem 0 1.25rem; }
    .fo-head-actions { display: flex; align-items: center; gap: 0.75rem; }
    .fo-title { margin: 0; font-size: 1.6rem; }
    .fo-sub { margin: 0.2rem 0 0; color: var(--color-text-muted, #6b7280); }
    .fo-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; margin-bottom: 1rem; }
    .fo-input { padding: 0.5rem 0.7rem; border: 1px solid var(--color-border, #d5dae2); border-radius: 8px; background: var(--color-surface, #fff); font: inherit; }
    .fo-search { flex: 1 1 16rem; }
    .fo-date { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; color: var(--color-text-muted, #6b7280); }
    .fo-btn { padding: 0.5rem 1rem; border: 1px solid var(--color-border, #d5dae2); border-radius: 8px; background: var(--color-surface, #fff); font: inherit; cursor: pointer; }
    .fo-btn.primary { background: var(--color-primary, #4777c5); border-color: transparent; color: #fff; font-weight: 600; }
    .fo-btn:disabled { opacity: 0.6; cursor: default; }
    .fo-wrap { overflow-x: auto; border: 1px solid var(--color-border, #e3e7ee); border-radius: 12px; background: var(--color-surface, #fff); }
    .fo-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .fo-table th { text-align: left; padding: 0.7rem 0.8rem; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #6b7280); border-bottom: 1px solid var(--color-border, #e3e7ee); }
    .fo-table td { padding: 0.65rem 0.8rem; border-bottom: 1px solid var(--color-border, #eef0f3); }
    .num { text-align: right; } .nowrap { white-space: nowrap; }
    .actions { white-space: nowrap; text-align: right; }
    .fo-link { border: 0; background: none; color: var(--color-primary, #4777c5); font: inherit; cursor: pointer; padding: 0 0.4rem; text-decoration: underline; }
    .fo-link.danger { color: #9b2c22; }
    .fo-backdrop { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 1rem; background: rgba(15, 23, 42, 0.45); }
    .fo-dialog { width: min(28rem, 100%); padding: 1.2rem 1.4rem; border-radius: 14px; background: var(--color-surface, #fff); display: grid; gap: 0.35rem; }
    .fo-dlg-title { margin: 0 0 0.4rem; font-size: 1.15rem; }
    .fo-dialog label { font-size: 0.85rem; font-weight: 600; margin-top: 0.4rem; }
    .fo-err { color: #9b2c22; font-size: 0.82rem; margin: 0; }
    .fo-dlg-actions { display: flex; justify-content: flex-end; gap: 0.6rem; margin-top: 0.8rem; }
    @media (max-width: 720px) {
      .fo-head { flex-direction: column; }
      .fo-table thead { display: none; }
      .fo-table, .fo-table tbody, .fo-table tr, .fo-table td { display: block; width: 100%; }
      .fo-table tr { padding: 0.5rem 0; border-bottom: 1px solid var(--color-border, #e3e7ee); }
      .fo-table td { border: 0; padding: 0.2rem 0.8rem; text-align: left; }
      .fo-table td[data-label]::before { content: attr(data-label) ': '; font-weight: 700; color: var(--color-text-muted, #6b7280); }
    }
  `
})
export class FuelOrdersComponent {
  private readonly api = inject(FuelOrderApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  readonly pageSize = PAGE_SIZE;
  readonly limits = TRAVEL_LIMITS;
  readonly AUDIT = AUDIT_ENTITY;
  readonly crumbs: Crumb[] = [{ label: 'Dashboards', route: '/portal' }, { label: 'Travel Order', route: '/travel-order' }, { label: 'Fuel Orders' }];

  readonly search = signal('');
  readonly from = signal('');
  readonly to = signal('');
  readonly page = signal(1);
  private readonly searchQ = debounced(this.search);
  readonly rows = signal<FuelOrder[]>([]);
  readonly total = signal(0);
  readonly historyTarget = signal<HistoryTarget | null>(null);

  private readonly query = computed<PageQuery>(() => ({
    page: this.page(), pageSize: PAGE_SIZE, search: this.searchQ().trim(), filters: { from: this.from(), to: this.to() }
  }));
  readonly loader = createLoader(this.query, (q) => this.api.list(q), (r) => {
    this.rows.set(r.items);
    this.total.set(r.total);
    if (r.items.length === 0 && r.total > 0 && this.page() > 1) this.page.set(r.totalPages);
  });

  /* Add / edit */
  readonly form = signal<{ date: string; requestingPerson: string; purpose: string; quantity: number } | null>(null);
  readonly editing = signal<FuelOrder | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly errors = signal<Record<string, string>>({});

  openAdd(): void {
    this.editing.set(null);
    this.formError.set(''); this.errors.set({});
    this.form.set({ date: today(), requestingPerson: '', purpose: '', quantity: 20 });
  }
  openEdit(r: FuelOrder): void {
    this.editing.set(r);
    this.formError.set(''); this.errors.set({});
    this.form.set({ date: r.dateIso, requestingPerson: r.requestingPerson, purpose: r.purpose, quantity: r.quantity });
  }
  closeForm(): void {
    if (!this.saving()) this.form.set(null);
  }
  save(): void {
    const f = this.form();
    if (!f || this.saving()) return;
    const e: Record<string, string> = {};
    if (!f.date) e['date'] = 'Pick a date.';
    if (!f.requestingPerson.trim()) e['requestingPerson'] = 'Enter who is requesting.';
    if (!f.purpose.trim()) e['purpose'] = 'Enter the purpose.';
    const liters = Number(f.quantity);
    if (!Number.isInteger(liters) || liters < 1 || liters > TRAVEL_LIMITS.maxLiters) e['quantity'] = `Enter 1 to ${TRAVEL_LIMITS.maxLiters} whole liters.`;
    this.errors.set(e);
    if (Object.keys(e).length) return;
    const body: FuelOrderRequest = { date: f.date, requestingPerson: f.requestingPerson.trim(), purpose: f.purpose.trim(), quantity: liters };
    const target = this.editing();
    this.saving.set(true);
    this.formError.set('');
    (target ? this.api.update(target.id, body) : this.api.create(body)).pipe(take(1)).subscribe({
      next: (r) => { this.saving.set(false); this.form.set(null); this.toast.success(r.message); this.loader.reload(); },
      error: (err) => {
        this.saving.set(false);
        const apiErr = toApiError(err);
        this.formError.set(apiErr.message);
        const fe: Record<string, string> = {};
        for (const [k, v] of Object.entries(apiErr.fieldErrors)) fe[k === 'fuelQuantity' ? 'quantity' : k] = v[0];
        this.errors.set(fe);
      }
    });
  }
  async remove(r: FuelOrder): Promise<void> {
    const ok = await this.confirm.danger({
      title: 'Delete this fuel order?', message: `${r.poNo} for ${r.requestingPerson} (${r.quantity} L) will be removed.`, detail: 'This cannot be undone.', confirmText: 'Delete',
      action: () => this.api.remove(r.id)
    });
    if (ok) { this.toast.success('Fuel order deleted.'); this.loader.reload(); }
  }
}
