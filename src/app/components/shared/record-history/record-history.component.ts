import { ChangeDetectionStrategy, Component, HostListener, effect, inject, input, output, signal, untracked } from '@angular/core';
import { AuditLog, AuditLogApiService, HistoryTarget } from '../../../services/audit-log-api.service';
import { toApiError } from '../../../api/api-error';

/** A small window listing every change made to one record (driver, vehicle, applicant, event...). */
@Component({
  selector: 'app-record-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (target(); as t) {
      <div class="rh-backdrop" (click)="closed.emit()">
        <section class="rh-dialog" role="dialog" aria-modal="true" aria-labelledby="rh-title" (click)="$event.stopPropagation()">
          <header class="rh-head">
            <div>
              <h2 id="rh-title">History</h2>
              <p class="rh-sub">{{ t.title }}</p>
            </div>
            <button type="button" class="rh-x" aria-label="Close" (click)="closed.emit()">×</button>
          </header>
          @if (state() === 'loading') {
            <p class="rh-note">Loading…</p>
          } @else if (state() === 'error') {
            <p class="rh-note rh-bad">{{ error() }}</p>
          } @else if (rows().length === 0) {
            <p class="rh-note">No changes have been recorded for this record.</p>
          } @else {
            <ol class="rh-list">
              @for (r of rows(); track r.id) {
                <li class="rh-item">
                  <div class="rh-top">
                    <strong>{{ r.action }}</strong>
                    <span class="rh-chip" [class.bad]="!ok(r)">{{ r.outcome }}</span>
                    <span class="rh-time">{{ r.time }}</span>
                  </div>
                  <div class="rh-sum">{{ r.summary }}</div>
                  <div class="rh-by">by {{ r.userName }}</div>
                  @if (r.failureReason) { <div class="rh-bad">{{ r.failureReason }}</div> }
                </li>
              }
            </ol>
          }
        </section>
      </div>
    }
  `,
  styles: `
    .rh-backdrop { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 1rem; background: rgba(15, 23, 42, 0.45); }
    .rh-dialog { width: min(34rem, 100%); max-height: 85vh; overflow: auto; padding: 1.1rem 1.3rem; border-radius: 14px; background: var(--color-surface, #fff); }
    .rh-head { display: flex; justify-content: space-between; gap: 1rem; }
    .rh-head h2 { margin: 0; font-size: 1.1rem; }
    .rh-sub { margin: 0.15rem 0 0.8rem; color: var(--color-text-muted, #6b7280); font-size: 0.88rem; }
    .rh-x { border: 0; background: none; font-size: 1.6rem; line-height: 1; cursor: pointer; }
    .rh-note { color: var(--color-text-muted, #6b7280); }
    .rh-bad { color: #9b2c22; font-size: 0.85rem; }
    .rh-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.7rem; }
    .rh-item { padding: 0.65rem 0.8rem; border: 1px solid var(--color-border, #e3e7ee); border-radius: 10px; }
    .rh-top { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .rh-time { margin-left: auto; font-size: 0.78rem; color: var(--color-text-muted, #6b7280); }
    .rh-sum { margin-top: 0.25rem; font-size: 0.9rem; }
    .rh-by { font-size: 0.78rem; color: var(--color-text-muted, #6b7280); }
    .rh-chip { padding: 0.05rem 0.5rem; border-radius: 999px; font-size: 0.7rem; font-weight: 700; background: #e3f4ea; color: #25613f; }
    .rh-chip.bad { background: #fbe4e1; color: #9b2c22; }
  `
})
export class RecordHistoryComponent {
  private readonly api = inject(AuditLogApiService);
  readonly target = input<HistoryTarget | null>(null);
  readonly closed = output<void>();

  readonly rows = signal<AuditLog[]>([]);
  readonly state = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly error = signal('');

  constructor() {
    effect((onCleanup) => {
      const t = this.target();
      if (!t) return;
      untracked(() => {
        this.state.set('loading');
        this.rows.set([]);
      });
      const sub = this.api.forEntity(t.type, t.id).subscribe({
        next: (r) => { this.rows.set(r); this.state.set('ready'); },
        error: (e) => { this.error.set(toApiError(e).message); this.state.set('error'); }
      });
      onCleanup(() => sub.unsubscribe());
    });
  }

  ok = (r: AuditLog): boolean => /success|ok|succeed/i.test(r.outcome);
  @HostListener('document:keydown.escape') onEsc(): void { if (this.target()) this.closed.emit(); }
}
