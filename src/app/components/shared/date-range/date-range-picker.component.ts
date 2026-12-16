import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, input, model, signal } from '@angular/core';

type Preset = { id: string; label: string };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const PRESETS: Preset[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this-week', label: 'This week' },
  { id: 'last-week', label: 'Last week' },
  { id: 'this-month', label: 'This month' },
  { id: 'last-month', label: 'Last month' },
  { id: 'last-30', label: 'Last 30 days' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s: string) => new Date(`${s}T00:00:00`);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const short = (iso: string) => fromIso(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

interface Cell { iso: string; day: number; outside: boolean; today: boolean }

/** Date range for the preset, as [from, to] ISO strings. */
function presetRange(id: string, now = new Date()): [string, string] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  switch (id) {
    case 'today': return [toIso(today), toIso(today)];
    case 'yesterday': { const y = addDays(today, -1); return [toIso(y), toIso(y)]; }
    case 'this-week': return [toIso(monday), toIso(addDays(monday, 6))];
    case 'last-week': return [toIso(addDays(monday, -7)), toIso(addDays(monday, -1))];
    case 'this-month': return [toIso(new Date(today.getFullYear(), today.getMonth(), 1)), toIso(new Date(today.getFullYear(), today.getMonth() + 1, 0))];
    case 'last-month': return [toIso(new Date(today.getFullYear(), today.getMonth() - 1, 1)), toIso(new Date(today.getFullYear(), today.getMonth(), 0))];
    default: return [toIso(addDays(today, -29)), toIso(today)];
  }
}

/**
 * Date range filter: quick presets plus a two-click calendar.
 * Two-way bind `from` and `to` (ISO yyyy-MM-dd; empty string = no limit):
 *   <app-date-range-picker [(from)]="from" [(to)]="to" />
 */
@Component({
  selector: 'app-date-range-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="drp">
      <button type="button" class="step" aria-label="Previous period" [disabled]="!hasRange()" (click)="shift(-1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
      </button>
      <button
        type="button"
        class="trigger"
        [class.open]="open()"
        aria-haspopup="dialog"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
      >
        <svg class="cal-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path></svg>
        <span class="t-main">{{ headline() }}</span>
        @if (rangeText()) {
          <span class="t-sub">{{ rangeText() }}</span>
        }
      </button>
      <button type="button" class="step" aria-label="Next period" [disabled]="!hasRange()" (click)="shift(1)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
      </button>

      @if (open()) {
        <div class="pop" role="dialog" [attr.aria-label]="label()">
          <ul class="presets">
            @for (p of presets; track p.id) {
              <li>
                <button type="button" [class.active]="activePreset() === p.id" (click)="applyPreset(p.id)">{{ p.label }}</button>
              </li>
            }
            <li>
              <button type="button" [class.active]="!hasRange()" (click)="clearAll()">All dates</button>
            </li>
          </ul>
          <div class="cal">
            <div class="cal-head">
              <button type="button" class="nav" aria-label="Previous month" (click)="moveMonth(-1)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
              </button>
              <span class="cal-title">{{ monthTitle() }}</span>
              <button type="button" class="nav" aria-label="Next month" (click)="moveMonth(1)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
              </button>
            </div>
            <div class="grid weekdays">
              @for (w of weekdays; track w) {
                <span>{{ w }}</span>
              }
            </div>
            <div class="grid days" (mouseleave)="hover.set('')">
              @for (c of cells(); track c.iso) {
                <button
                  type="button"
                  class="day"
                  [class.outside]="c.outside"
                  [class.today]="c.today"
                  [class.in-range]="inRange(c.iso)"
                  [class.edge-start]="c.iso === startIso()"
                  [class.edge-end]="c.iso === endIso()"
                  [attr.aria-label]="c.iso"
                  [attr.aria-pressed]="c.iso === startIso() || c.iso === endIso()"
                  (mouseenter)="hover.set(c.iso)"
                  (click)="pick(c.iso)"
                >{{ c.day }}</button>
              }
            </div>
            <p class="hint">{{ picking() ? 'Pick the last day' : 'Pick the first day' }}</p>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: inline-block;
      }
      .drp {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: var(--space-xs);
      }
      svg {
        width: 16px;
        height: 16px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2.2;
        stroke-linecap: round;
        stroke-linejoin: round;
        flex-shrink: 0;
      }
      button {
        font: inherit;
        color: inherit;
        cursor: pointer;
      }
      .step,
      .nav {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border: none;
        border-radius: var(--radius-md);
        background: transparent;
        color: var(--text-slate-muted);
      }
      .step:hover:not(:disabled),
      .nav:hover {
        background: var(--color-primary-soft);
        color: var(--color-primary);
      }
      .step:disabled {
        opacity: 0.35;
        cursor: default;
      }
      .trigger {
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        padding: 0.45rem 0.8rem;
        border: 1px solid var(--border-slate);
        border-radius: var(--radius-lg);
        background: var(--bg-card);
        font-size: var(--font-size-sm);
        white-space: nowrap;
      }
      .trigger:hover,
      .trigger.open {
        border-color: var(--color-primary);
      }
      .cal-icon {
        color: var(--text-slate-muted);
      }
      .t-main {
        font-weight: 700;
      }
      .t-sub {
        font-size: var(--font-size-xs);
        color: var(--text-slate-muted);
      }
      .pop {
        position: absolute;
        top: calc(100% + 8px);
        left: 0;
        z-index: 60;
        display: flex;
        gap: var(--space-md);
        padding: var(--space-md);
        background: var(--bg-card);
        border: 1px solid var(--border-slate);
        border-radius: var(--radius-xl);
        box-shadow: var(--shadow-popover);
      }
      .presets {
        list-style: none;
        margin: 0;
        padding: 0 var(--space-md) 0 0;
        min-width: 9.5rem;
        border-right: 1px solid var(--border-light);
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .presets button {
        width: 100%;
        text-align: left;
        padding: 0.5rem 0.75rem;
        border: none;
        border-radius: var(--radius-md);
        background: transparent;
        font-size: var(--font-size-sm);
        color: var(--text-slate-muted);
      }
      .presets button:hover {
        background: var(--color-primary-soft);
      }
      .presets button.active {
        background: var(--color-primary-soft);
        color: var(--color-primary);
        font-weight: 700;
      }
      .cal {
        width: 17.5rem;
      }
      .cal-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: var(--space-sm);
      }
      .cal-title {
        font-weight: 700;
        font-size: var(--font-size-sm);
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
      }
      .weekdays span {
        text-align: center;
        font-size: var(--font-size-3xs);
        font-weight: 700;
        letter-spacing: 0.06em;
        color: var(--text-slate-muted);
        padding: 0.3rem 0;
      }
      .day {
        height: 2.2rem;
        border: none;
        background: transparent;
        font-size: var(--font-size-sm);
        border-radius: 0;
      }
      .day.outside {
        color: var(--text-slate-muted);
        opacity: 0.45;
      }
      .day.today {
        font-weight: 800;
        text-decoration: underline;
        text-underline-offset: 3px;
      }
      .day.in-range {
        background: color-mix(in srgb, var(--color-primary) 14%, transparent);
      }
      .day.edge-start,
      .day.edge-end {
        background: var(--color-primary);
        color: var(--text-white);
        font-weight: 800;
        opacity: 1;
      }
      .day.edge-start {
        border-radius: var(--radius-md) 0 0 var(--radius-md);
      }
      .day.edge-end {
        border-radius: 0 var(--radius-md) var(--radius-md) 0;
      }
      .day.edge-start.edge-end {
        border-radius: var(--radius-md);
      }
      .day:not(.edge-start):not(.edge-end):hover {
        background: var(--color-primary-soft);
        border-radius: var(--radius-md);
      }
      .hint {
        margin: var(--space-sm) 0 0;
        text-align: center;
        font-size: var(--font-size-xs);
        color: var(--text-slate-muted);
      }
      @media (max-width: 600px) {
        .drp {
          flex-wrap: wrap;
        }
        .pop {
          flex-direction: column;
          left: 0;
          right: 0;
          max-width: calc(100vw - 2rem);
        }
        .presets {
          flex-direction: row;
          flex-wrap: wrap;
          border-right: none;
          border-bottom: 1px solid var(--border-light);
          padding: 0 0 var(--space-sm);
        }
        .presets button {
          width: auto;
        }
        .cal {
          width: 100%;
        }
      }
    `,
  ],
})
export class DateRangePickerComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Range start, ISO yyyy-MM-dd ('' = no limit). */
  readonly from = model('');
  /** Range end, ISO yyyy-MM-dd ('' = no limit). */
  readonly to = model('');
  /** Accessible name of the popup. */
  readonly label = input('Choose a date range');

  readonly presets = PRESETS;
  readonly weekdays = WEEKDAYS;
  readonly open = signal(false);
  /** First click of a new range, waiting for the second. */
  private readonly pending = signal('');
  readonly hover = signal('');
  /** First day of the month being shown. */
  private readonly viewMonth = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  readonly picking = computed(() => !!this.pending());
  readonly hasRange = computed(() => !!this.from() || !!this.to());

  /** While picking, the range follows the cursor. */
  readonly startIso = computed(() => {
    const p = this.pending();
    if (!p) return this.from() || this.to();
    const h = this.hover();
    return h && h < p ? h : p;
  });
  readonly endIso = computed(() => {
    const p = this.pending();
    if (!p) return this.to() || this.from();
    const h = this.hover();
    return h && h > p ? h : p;
  });

  readonly activePreset = computed(() => {
    if (!this.from() || !this.to()) return '';
    return PRESETS.find((p) => {
      const [f, t] = presetRange(p.id);
      return f === this.from() && t === this.to();
    })?.id ?? '';
  });
  readonly headline = computed(() => {
    if (!this.hasRange()) return 'All dates';
    const p = this.activePreset();
    return p ? PRESETS.find((x) => x.id === p)!.label : 'Custom';
  });
  readonly rangeText = computed(() => {
    const f = this.from(), t = this.to();
    if (f && t) return f === t ? short(f) : `${short(f)} – ${short(t)}`;
    if (f) return `From ${short(f)}`;
    if (t) return `Up to ${short(t)}`;
    return '';
  });

  readonly monthTitle = computed(() => `${MONTHS[this.viewMonth().getMonth()]} ${this.viewMonth().getFullYear()}`);
  readonly cells = computed<Cell[]>(() => {
    const first = this.viewMonth();
    const lead = (first.getDay() + 6) % 7; // Monday first
    const start = addDays(first, -lead);
    const todayIso = toIso(new Date());
    return Array.from({ length: 42 }, (_, i) => {
      const d = addDays(start, i);
      const iso = toIso(d);
      return { iso, day: d.getDate(), outside: d.getMonth() !== first.getMonth(), today: iso === todayIso };
    });
  });

  inRange(iso: string): boolean {
    const s = this.startIso(), e = this.endIso();
    return !!s && !!e && iso > s && iso < e;
  }

  toggle(): void {
    if (this.open()) return this.close();
    const anchor = this.from() || this.to();
    const d = anchor ? fromIso(anchor) : new Date();
    this.viewMonth.set(new Date(d.getFullYear(), d.getMonth(), 1));
    this.pending.set('');
    this.open.set(true);
  }
  close(): void {
    this.open.set(false);
    this.pending.set('');
    this.hover.set('');
  }

  moveMonth(delta: number): void {
    const m = this.viewMonth();
    this.viewMonth.set(new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  pick(iso: string): void {
    const p = this.pending();
    if (!p) {
      this.pending.set(iso);
      return;
    }
    const [a, b] = iso < p ? [iso, p] : [p, iso];
    this.from.set(a);
    this.to.set(b);
    this.close();
  }

  applyPreset(id: string): void {
    const [f, t] = presetRange(id);
    this.from.set(f);
    this.to.set(t);
    this.close();
  }
  clearAll(): void {
    this.from.set('');
    this.to.set('');
    this.close();
  }

  /** Arrow buttons: move the whole range back/forward, by whole months when it is a full month. */
  shift(dir: -1 | 1): void {
    const f = this.from() || this.to();
    const t = this.to() || this.from();
    if (!f || !t) return;
    const a = fromIso(f), b = fromIso(t);
    const fullMonth = a.getDate() === 1 && b.getTime() === new Date(b.getFullYear(), b.getMonth() + 1, 0).getTime() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
    if (fullMonth) {
      this.from.set(toIso(new Date(a.getFullYear(), a.getMonth() + dir, 1)));
      this.to.set(toIso(new Date(a.getFullYear(), a.getMonth() + dir + 1, 0)));
    } else {
      const days = Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
      this.from.set(toIso(addDays(a, dir * days)));
      this.to.set(toIso(addDays(b, dir * days)));
    }
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: Event): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) this.close();
  }
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.open()) this.close();
  }
}
