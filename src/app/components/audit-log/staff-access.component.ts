import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs/operators';
import { toApiError } from '../../api/api-error';
import { StaffApiService, StaffMember, STAFF_ROLES } from '../../services/staff-api.service';
import { ToastService } from '../../services/toast.service';
import { AccountBarComponent } from '../shared/account-bar/account-bar.component';
import { BreadcrumbsComponent, Crumb } from '../shared/breadcrumbs/breadcrumbs.component';
import { EmptyStateComponent } from '../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../shared/feedback/error-state.component';
import { SkeletonComponent } from '../shared/feedback/skeleton.component';

/** Admin page: approve new staff accounts and set their role. */
@Component({
  selector: 'app-staff-access',
  imports: [FormsModule, AccountBarComponent, BreadcrumbsComponent, EmptyStateComponent, ErrorStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="sa-main" id="main-content" tabindex="-1">
      <app-breadcrumbs [items]="crumbs" />
      <div class="sa-head">
        <div>
          <h1 class="sa-title">Staff Access</h1>
          <p class="sa-sub">Approve new accounts and choose what each person can do.</p>
        </div>
        <app-account-bar />
      </div>

      @if (state() === 'error') {
        <app-error-state title="Couldn't load staff" [message]="error()" [retrying]="false" (retry)="load()" />
      } @else if (state() === 'loading') {
        <app-skeleton [rows]="5" [cols]="4" />
      } @else if (staff().length === 0) {
        <app-empty-state icon="search" title="No staff waiting" description="New accounts that need approval will appear here." />
      } @else {
        <div class="sa-wrap">
          <table class="sa-table">
            <thead><tr><th>Name</th><th>Office / position</th><th>Status</th><th>Role</th><th></th></tr></thead>
            <tbody>
              @for (m of staff(); track m.email) {
                <tr>
                  <td data-label="Name"><strong>{{ m.name }}</strong><div class="muted">{{ m.email }}</div></td>
                  <td data-label="Office">{{ m.office || '—' }}<div class="muted">{{ m.position }}</div></td>
                  <td data-label="Status"><span class="chip" [class.off]="!m.approved">{{ m.approved ? 'Approved' : 'Waiting' }}</span></td>
                  <td data-label="Role">
                    <select class="sa-input" [attr.aria-label]="'Role for ' + m.name" [ngModel]="roleOf(m)" (ngModelChange)="pick(m, $event)" [name]="'role-' + m.email">
                      <option value="">Choose a role…</option>
                      @for (r of roles; track r) { <option [value]="r">{{ r }}</option> }
                    </select>
                  </td>
                  <td class="actions">
                    <button type="button" class="sa-btn primary" [disabled]="busy() === m.email || !roleOf(m)" (click)="apply(m)">
                      {{ busy() === m.email ? 'Saving…' : m.approved ? 'Save role' : 'Approve' }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </main>
  `,
  styles: `
    .sa-main { max-width: 72rem; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
    .sa-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin: 1rem 0 1.25rem; }
    .sa-title { margin: 0; font-size: 1.6rem; }
    .sa-sub { margin: 0.2rem 0 0; color: var(--color-text-muted, #6b7280); }
    .sa-wrap { overflow-x: auto; border: 1px solid var(--color-border, #e3e7ee); border-radius: 12px; background: var(--color-surface, #fff); }
    .sa-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    .sa-table th { text-align: left; padding: 0.7rem 0.8rem; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #6b7280); border-bottom: 1px solid var(--color-border, #e3e7ee); }
    .sa-table td { padding: 0.65rem 0.8rem; border-bottom: 1px solid var(--color-border, #eef0f3); vertical-align: middle; }
    .muted { color: var(--color-text-muted, #6b7280); font-size: 0.8rem; }
    .chip { padding: 0.1rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #e3f4ea; color: #25613f; }
    .chip.off { background: #fdf1d9; color: #8a5a00; }
    .sa-input { padding: 0.45rem 0.6rem; border: 1px solid var(--color-border, #d5dae2); border-radius: 8px; background: var(--color-surface, #fff); font: inherit; }
    .sa-btn { padding: 0.45rem 0.9rem; border: 1px solid var(--color-border, #d5dae2); border-radius: 8px; background: var(--color-surface, #fff); font: inherit; cursor: pointer; }
    .sa-btn.primary { background: var(--color-primary, #4777c5); border-color: transparent; color: #fff; font-weight: 600; }
    .sa-btn:disabled { opacity: 0.55; cursor: default; }
    .actions { text-align: right; white-space: nowrap; }
    @media (max-width: 720px) {
      .sa-head { flex-direction: column; }
      .sa-table thead { display: none; }
      .sa-table, .sa-table tbody, .sa-table tr, .sa-table td { display: block; width: 100%; }
      .sa-table tr { padding: 0.5rem 0; border-bottom: 1px solid var(--color-border, #e3e7ee); }
      .sa-table td { border: 0; padding: 0.25rem 0.8rem; }
      .actions { text-align: left; }
    }
  `
})
export class StaffAccessComponent {
  private readonly api = inject(StaffApiService);
  private readonly toast = inject(ToastService);

  readonly roles = STAFF_ROLES;
  readonly crumbs: Crumb[] = [{ label: 'Dashboards', route: '/portal' }, { label: 'Staff Access' }];
  readonly staff = signal<StaffMember[]>([]);
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly error = signal('');
  readonly busy = signal('');
  private readonly picked = signal<Record<string, string>>({});

  constructor() {
    this.load();
  }

  load(): void {
    this.state.set('loading');
    this.api.list().pipe(take(1)).subscribe({
      next: (s) => { this.staff.set(s); this.state.set('ready'); },
      error: (e) => { this.error.set(toApiError(e).message); this.state.set('error'); }
    });
  }
  /** The role chosen in the list, or the one the person already has. */
  roleOf(m: StaffMember): string {
    const chosen = this.picked()[m.email];
    if (chosen !== undefined) return chosen;
    return this.roles.find((r) => r.toLowerCase() === m.role.toLowerCase()) ?? '';
  }
  pick(m: StaffMember, role: string): void {
    this.picked.update((p) => ({ ...p, [m.email]: role }));
  }
  apply(m: StaffMember): void {
    const role = this.roleOf(m);
    if (!role || this.busy()) return;
    this.busy.set(m.email);
    (m.approved ? this.api.changeRole(m, role) : this.api.approve(m, role)).pipe(take(1)).subscribe({
      next: () => { this.busy.set(''); this.toast.success(m.approved ? 'Role saved.' : `${m.name} approved.`); this.load(); },
      error: (e) => { this.busy.set(''); this.toast.error(toApiError(e).message); }
    });
  }
}
