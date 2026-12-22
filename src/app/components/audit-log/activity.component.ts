import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { take } from 'rxjs/operators';
import { toApiError } from '../../api/api-error';
import { ActivityApiService, ActivityItem } from '../../services/activity-api.service';
import { ToastService } from '../../services/toast.service';
import { AccountBarComponent } from '../shared/account-bar/account-bar.component';
import { BreadcrumbsComponent, Crumb } from '../shared/breadcrumbs/breadcrumbs.component';
import { EmptyStateComponent } from '../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../shared/feedback/error-state.component';
import { SkeletonComponent } from '../shared/feedback/skeleton.component';

const PAGE_SIZE = 20;

/** The signed-in user's activity feed, with unread tracking. */
@Component({
  selector: 'app-activity',
  imports: [AccountBarComponent, BreadcrumbsComponent, EmptyStateComponent, ErrorStateComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="ac-main" id="main-content" tabindex="-1">
      <app-breadcrumbs [items]="crumbs" />
      <div class="ac-head">
        <div>
          <h1 class="ac-title">Activity</h1>
          <p class="ac-sub">{{ unread() }} unread</p>
        </div>
        <div class="ac-head-actions">
          <label class="ac-check"><input type="checkbox" [checked]="unreadOnly()" (change)="setUnreadOnly($any($event.target).checked)" /> Unread only</label>
          <button type="button" class="ac-btn" [disabled]="unread() === 0 || marking()" (click)="markAll()">Mark all as read</button>
          <app-account-bar />
        </div>
      </div>

      @if (state() === 'error') {
        <app-error-state title="Couldn't load activity" [message]="error()" [retrying]="false" (retry)="reload()" />
      } @else if (state() === 'loading' && items().length === 0) {
        <app-skeleton [rows]="6" [cols]="2" />
      } @else if (items().length === 0) {
        <app-empty-state icon="search" [title]="unreadOnly() ? 'Nothing unread' : 'No activity yet'" description="New activity will show up here." />
      } @else {
        <ul class="ac-list">
          @for (a of items(); track a.id) {
            <li class="ac-item" [class.unread]="!a.isRead">
              <button type="button" class="ac-row" (click)="open(a)">
                <span class="dot" [class.on]="!a.isRead" aria-hidden="true"></span>
                <span class="ac-body">
                  <strong>{{ a.title }}</strong>
                  @if (a.message) { <span class="ac-msg">{{ a.message }}</span> }
                  <span class="ac-meta">{{ a.time }}@if (a.department) { · {{ a.department }} }@if (a.severity) { · {{ a.severity }} }</span>
                </span>
              </button>
            </li>
          }
        </ul>
        @if (more()) {
          <div class="ac-more"><button type="button" class="ac-btn" [disabled]="state() === 'loading'" (click)="loadMore()">{{ state() === 'loading' ? 'Loading…' : 'Load more' }}</button></div>
        }
      }
    </main>
  `,
  styles: `
    .ac-main { max-width: 52rem; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
    .ac-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin: 1rem 0 1.25rem; }
    .ac-head-actions { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
    .ac-title { margin: 0; font-size: 1.6rem; }
    .ac-sub { margin: 0.2rem 0 0; color: var(--color-text-muted, #6b7280); }
    .ac-check { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.88rem; }
    .ac-btn { padding: 0.45rem 0.9rem; border: 1px solid var(--color-border, #d5dae2); border-radius: 8px; background: var(--color-surface, #fff); font: inherit; cursor: pointer; }
    .ac-btn:disabled { opacity: 0.55; cursor: default; }
    .ac-list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--color-border, #e3e7ee); border-radius: 12px; overflow: hidden; background: var(--color-surface, #fff); }
    .ac-item + .ac-item { border-top: 1px solid var(--color-border, #eef0f3); }
    .ac-item.unread { background: var(--color-primary-pale, #f3f7fd); }
    .ac-row { display: flex; gap: 0.75rem; width: 100%; padding: 0.8rem 1rem; border: 0; background: none; text-align: left; font: inherit; cursor: pointer; }
    .ac-row:hover, .ac-row:focus-visible { background: rgba(71, 119, 197, 0.08); outline: none; }
    .dot { flex: none; width: 0.6rem; height: 0.6rem; margin-top: 0.4rem; border-radius: 50%; background: transparent; }
    .dot.on { background: var(--color-primary, #4777c5); }
    .ac-body { display: grid; gap: 0.15rem; }
    .ac-msg { font-size: 0.9rem; }
    .ac-meta { font-size: 0.78rem; color: var(--color-text-muted, #6b7280); }
    .ac-more { display: flex; justify-content: center; margin-top: 1rem; }
    @media (max-width: 720px) { .ac-head { flex-direction: column; } }
  `
})
export class ActivityComponent {
  private readonly api = inject(ActivityApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly crumbs: Crumb[] = [{ label: 'Dashboards', route: '/portal' }, { label: 'Activity' }];
  readonly items = signal<ActivityItem[]>([]);
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  readonly error = signal('');
  readonly unread = signal(0);
  readonly unreadOnly = signal(false);
  readonly marking = signal(false);
  readonly more = signal(false);
  private page = 1;
  readonly count = computed(() => this.items().length);

  constructor() {
    this.reload();
  }

  reload(): void {
    this.page = 1;
    this.items.set([]);
    this.fetch();
    this.api.unreadCount().pipe(take(1)).subscribe((n) => this.unread.set(n));
  }
  loadMore(): void {
    this.page++;
    this.fetch();
  }
  setUnreadOnly(v: boolean): void {
    this.unreadOnly.set(v);
    this.reload();
  }
  private fetch(): void {
    this.state.set('loading');
    this.api.feed({ page: this.page, pageSize: PAGE_SIZE, unreadOnly: this.unreadOnly(), search: '' }).pipe(take(1)).subscribe({
      next: (rows) => {
        this.items.update((cur) => [...cur, ...rows]);
        this.more.set(rows.length >= PAGE_SIZE);
        this.state.set('ready');
      },
      error: (e) => { this.error.set(toApiError(e).message); this.state.set('error'); }
    });
  }
  open(a: ActivityItem): void {
    if (!a.isRead && a.id) {
      this.api.markRead(a.id).pipe(take(1)).subscribe({
        next: () => {
          this.items.update((l) => l.map((x) => (x.id === a.id ? { ...x, isRead: true } : x)));
          this.unread.update((n) => Math.max(0, n - 1));
        },
        error: () => undefined
      });
    }
    // Only follow links that stay inside this app.
    if (a.actionUrl.startsWith('/')) void this.router.navigateByUrl(a.actionUrl);
  }
  markAll(): void {
    this.marking.set(true);
    this.api.markAllRead().pipe(take(1)).subscribe({
      next: () => { this.marking.set(false); this.toast.success('All marked as read.'); this.reload(); },
      error: (e) => { this.marking.set(false); this.toast.error(toApiError(e).message); }
    });
  }
}
