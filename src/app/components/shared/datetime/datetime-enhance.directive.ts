import { AfterViewChecked, AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const CHEV_L = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>';
const CHEV_R = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';
const ICON_CAL = '<svg class="cp-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path></svg>';
const ICON_CLOCK = '<svg class="cp-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/**
 * Upgrades native <input type="date"> and <input type="time"> to a modern popover picker.
 * The native input stays in the DOM (hidden) so ngModel / reactive forms / (change) keep working.
 * Add `nativeDate` to an input to opt out.
 */
@Directive({
  selector: 'input[type=date]:not([nativeDate]), input[type=time]:not([nativeDate])',
  standalone: true
})
export class DateTimeEnhanceDirective implements AfterViewInit, AfterViewChecked, OnDestroy {
  private readonly input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;

  private isTime = false;
  private root!: HTMLDivElement;
  private trigger!: HTMLButtonElement;
  private label!: HTMLSpanElement;
  private panel: HTMLDivElement | null = null;
  private lastSig = '';

  // date state
  private viewY = 0;
  private viewM = 0;
  private mode: 'days' | 'months' = 'days';
  // time state
  private h12 = 9;
  private mm = 0;
  private ap: 'AM' | 'PM' = 'AM';

  private readonly onDocDown = (e: Event) => {
    const t = e.target as Node;
    if (this.root.contains(t) || this.panel?.contains(t)) return;
    this.close();
  };
  private readonly onScroll = (e: Event) => {
    if (this.panel && e.target instanceof Node && this.panel.contains(e.target)) return;
    this.close();
  };
  private readonly onResize = () => this.close();
  private readonly onNativeChange = () => this.refresh();

  ngAfterViewInit(): void {
    const el = this.input;
    this.isTime = el.type === 'time';

    this.root = document.createElement('div');
    this.root.className = 'cs-root' + (this.isBlock() ? ' cs-block' : '');

    this.trigger = document.createElement('button');
    this.trigger.type = 'button';
    this.trigger.className = 'cs-trigger cp-trigger';
    this.trigger.setAttribute('aria-haspopup', 'dialog');
    this.trigger.setAttribute('aria-expanded', 'false');
    if (el.id) this.trigger.setAttribute('data-for', el.id);

    this.label = document.createElement('span');
    this.label.className = 'cs-label';
    this.trigger.appendChild(this.label);
    this.trigger.insertAdjacentHTML('beforeend', this.isTime ? ICON_CLOCK : ICON_CAL);
    this.root.appendChild(this.trigger);

    el.classList.add('cs-native-hidden');
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    el.insertAdjacentElement('afterend', this.root);

    this.trigger.addEventListener('click', () => (this.panel ? this.close() : this.open()));
    this.trigger.addEventListener('keydown', (e) => {
      if (this.panel && e.key === 'Escape') { e.preventDefault(); this.close(); }
      else if (!this.panel && ['ArrowDown', 'Enter', ' '].includes(e.key)) { e.preventDefault(); this.open(); }
    });
    el.addEventListener('change', this.onNativeChange);
    this.refresh();
  }

  ngAfterViewChecked(): void {
    if (!this.root) return;
    const el = this.input;
    const sig = `${el.value}|${el.disabled}|${el.min}|${el.max}`;
    if (sig !== this.lastSig) this.refresh();
  }

  ngOnDestroy(): void {
    this.close();
    this.input.removeEventListener('change', this.onNativeChange);
    this.root?.remove();
  }

  // ── helpers ────────────────────────────────────────────────────────────────
  private isBlock(): boolean {
    const el = this.input;
    if (/form|input|control/.test(el.className)) return true;
    if (el.closest('.form-field, .form-group, .modal-form-grid, .setting-row, .field')) return true;
    const parent = el.parentElement;
    return !!parent && el.offsetWidth > 0 && el.offsetWidth >= parent.clientWidth * 0.85;
  }

  private parseDate(v: string): { y: number; m: number; d: number } | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
  }

  private parseTime(v: string): { h: number; m: number } | null {
    const m = /^(\d{1,2}):(\d{2})/.exec(v);
    return m ? { h: +m[1], m: +m[2] } : null;
  }

  private labelFor(v: string): string {
    if (this.isTime) {
      const t = this.parseTime(v);
      return t ? `${t.h % 12 || 12}:${pad(t.m)} ${t.h < 12 ? 'AM' : 'PM'}` : '';
    }
    const d = this.parseDate(v);
    return d ? new Date(d.y, d.m, d.d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  }

  private refresh(): void {
    const el = this.input;
    this.lastSig = `${el.value}|${el.disabled}|${el.min}|${el.max}`;
    const text = this.labelFor(el.value);
    this.label.textContent = text || (el.placeholder || (this.isTime ? 'Select time' : 'Select date'));
    this.trigger.classList.toggle('cs-placeholder', !text);
    this.trigger.disabled = el.disabled;
  }

  /** Writes a value to the native input and notifies Angular / listeners. */
  private commit(value: string): void {
    if (this.input.value === value) return;
    this.input.value = value;
    this.input.dispatchEvent(new Event('input', { bubbles: true }));
    this.input.dispatchEvent(new Event('change', { bubbles: true }));
    this.refresh();
  }

  // ── open / close ───────────────────────────────────────────────────────────
  private open(): void {
    if (this.input.disabled) return;
    const panel = document.createElement('div');
    panel.className = 'cp-panel' + (this.isTime ? ' cp-time-panel' : '');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', this.isTime ? 'Choose time' : 'Choose date');
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.close(); this.trigger.focus(); }
    });
    panel.addEventListener('click', (e) => this.onPanelClick(e));
    this.panel = panel;

    if (this.isTime) {
      const t = this.parseTime(this.input.value);
      if (t) { this.h12 = t.h % 12 || 12; this.mm = t.m; this.ap = t.h < 12 ? 'AM' : 'PM'; }
      else { this.h12 = 9; this.mm = 0; this.ap = 'AM'; }
    } else {
      const d = this.parseDate(this.input.value) ?? this.today();
      this.viewY = d.y; this.viewM = d.m; this.mode = 'days';
    }
    this.render();
    document.body.appendChild(panel);
    this.position();
    this.scrollTimeColumns();

    this.trigger.classList.add('open');
    this.trigger.setAttribute('aria-expanded', 'true');
    document.addEventListener('mousedown', this.onDocDown, true);
    window.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.onResize);
  }

  private close(): void {
    if (!this.panel) return;
    this.panel.remove();
    this.panel = null;
    this.trigger?.classList.remove('open');
    this.trigger?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', this.onDocDown, true);
    window.removeEventListener('scroll', this.onScroll, true);
    window.removeEventListener('resize', this.onResize);
  }

  private position(): void {
    const panel = this.panel!;
    const r = this.trigger.getBoundingClientRect();
    const w = panel.offsetWidth || (this.isTime ? 264 : 296);
    const h = panel.offsetHeight;
    panel.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
    const below = window.innerHeight - r.bottom - 12;
    if (below >= h || r.top <= below) {
      panel.style.top = `${r.bottom + 6}px`;
      if (below < h) panel.style.maxHeight = `${Math.max(220, below)}px`;
    } else {
      panel.style.bottom = `${window.innerHeight - r.top + 6}px`;
      panel.classList.add('cs-flip');
      if (r.top - 12 < h) panel.style.maxHeight = `${Math.max(220, r.top - 12)}px`;
    }
  }

  private today(): { y: number; m: number; d: number } {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() };
  }

  // ── rendering ──────────────────────────────────────────────────────────────
  private render(): void {
    if (!this.panel) return;
    const keep = this.panel.querySelectorAll<HTMLElement>('.cp-col');
    const scrolls = Array.from(keep).map((c) => c.scrollTop);
    this.panel.innerHTML = this.isTime ? this.timeHtml() : this.dateHtml();
    this.panel.querySelectorAll<HTMLElement>('.cp-col').forEach((c, i) => { if (scrolls[i] !== undefined) c.scrollTop = scrolls[i]; });
  }

  private dateHtml(): string {
    const sel = this.input.value;
    const t = this.today();
    const todayStr = ymd(t.y, t.m, t.d);
    const min = this.input.min, max = this.input.max;
    const head = (title: string, prev: string, next: string) =>
      `<div class="cp-head"><button type="button" class="cp-nav" data-act="prev" aria-label="${prev}">${CHEV_L}</button>` +
      `<button type="button" class="cp-title" data-act="toggle">${title}</button>` +
      `<button type="button" class="cp-nav" data-act="next" aria-label="${next}">${CHEV_R}</button></div>`;

    if (this.mode === 'months') {
      const curM = this.parseDate(sel);
      let grid = '';
      for (let i = 0; i < 12; i++) {
        const on = curM && curM.y === this.viewY && curM.m === i;
        grid += `<button type="button" class="cp-month${on ? ' sel' : ''}" data-month="${i}">${MONTHS[i].slice(0, 3)}</button>`;
      }
      return head(String(this.viewY), 'Previous year', 'Next year') + `<div class="cp-months">${grid}</div>`;
    }

    const first = new Date(this.viewY, this.viewM, 1).getDay();
    const start = new Date(this.viewY, this.viewM, 1 - first);
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const v = ymd(d.getFullYear(), d.getMonth(), d.getDate());
      const cls = ['cp-day'];
      if (d.getMonth() !== this.viewM) cls.push('out');
      if (v === todayStr) cls.push('today');
      if (v === sel) cls.push('sel');
      const off = (min && v < min) || (max && v > max);
      cells += `<button type="button" class="${cls.join(' ')}" data-date="${v}"${off ? ' disabled' : ''}>${d.getDate()}</button>`;
    }
    return head(`${MONTHS[this.viewM]} ${this.viewY}`, 'Previous month', 'Next month') +
      `<div class="cp-week">${WEEK.map((w) => `<span>${w}</span>`).join('')}</div>` +
      `<div class="cp-grid">${cells}</div>` +
      `<div class="cp-foot"><button type="button" class="cp-link muted" data-act="clear">Clear</button>` +
      `<button type="button" class="cp-link" data-act="today">Today</button></div>`;
  }

  private timeHtml(): string {
    const hours = Array.from({ length: 12 }, (_, i) => i + 1);
    const mins = Array.from({ length: 12 }, (_, i) => i * 5);
    if (!mins.includes(this.mm)) { mins.push(this.mm); mins.sort((a, b) => a - b); }
    const opt = (attr: string, val: string | number, text: string | number, on: boolean) =>
      `<button type="button" class="cp-opt${on ? ' sel' : ''}" ${attr}="${val}">${text}</button>`;
    return `<div class="cp-time-labels"><span>Hour</span><span>Minute</span><span></span></div>` +
      `<div class="cp-time">` +
      `<div class="cp-col">${hours.map((h) => opt('data-h', h, pad(h), h === this.h12)).join('')}</div>` +
      `<div class="cp-col">${mins.map((m) => opt('data-m', m, pad(m), m === this.mm)).join('')}</div>` +
      `<div class="cp-col">${(['AM', 'PM'] as const).map((a) => opt('data-ap', a, a, a === this.ap)).join('')}</div>` +
      `</div>` +
      `<div class="cp-foot"><button type="button" class="cp-link muted" data-act="clear">Clear</button>` +
      `<button type="button" class="cp-link" data-act="now">Now</button>` +
      `<button type="button" class="cp-done" data-act="done">Done</button></div>`;
  }

  private scrollTimeColumns(): void {
    this.panel?.querySelectorAll<HTMLElement>('.cp-col').forEach((col) => {
      const on = col.querySelector<HTMLElement>('.sel');
      if (on) col.scrollTop = on.offsetTop - col.clientHeight / 2 + on.offsetHeight / 2;
    });
  }

  // ── interaction ────────────────────────────────────────────────────────────
  private onPanelClick(e: Event): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-date],[data-month],[data-h],[data-m],[data-ap]');
    if (!t || !this.panel) return;
    const ds = t.dataset;

    if (ds['date']) { this.commit(ds['date']); this.close(); this.trigger.focus(); return; }
    if (ds['month'] !== undefined) { this.viewM = +ds['month']; this.mode = 'days'; this.render(); return; }
    if (ds['h'] !== undefined) { this.h12 = +ds['h']; this.applyTime(); return; }
    if (ds['m'] !== undefined) { this.mm = +ds['m']; this.applyTime(); return; }
    if (ds['ap']) { this.ap = ds['ap'] as 'AM' | 'PM'; this.applyTime(); return; }

    switch (ds['act']) {
      case 'prev':
        if (this.mode === 'months') this.viewY--;
        else { this.viewM--; if (this.viewM < 0) { this.viewM = 11; this.viewY--; } }
        this.render(); break;
      case 'next':
        if (this.mode === 'months') this.viewY++;
        else { this.viewM++; if (this.viewM > 11) { this.viewM = 0; this.viewY++; } }
        this.render(); break;
      case 'toggle': this.mode = this.mode === 'days' ? 'months' : 'days'; this.render(); break;
      case 'today': {
        const n = this.today(); const v = ymd(n.y, n.m, n.d);
        if ((!this.input.min || v >= this.input.min) && (!this.input.max || v <= this.input.max)) { this.commit(v); this.close(); this.trigger.focus(); }
        break;
      }
      case 'now': {
        const n = new Date();
        this.h12 = n.getHours() % 12 || 12; this.mm = Math.round(n.getMinutes() / 5) * 5 % 60;
        this.ap = n.getHours() < 12 ? 'AM' : 'PM'; this.applyTime(); this.scrollTimeColumns(); break;
      }
      case 'clear': this.commit(''); this.close(); this.trigger.focus(); break;
      case 'done': this.close(); this.trigger.focus(); break;
    }
  }

  private applyTime(): void {
    const h24 = (this.h12 % 12) + (this.ap === 'PM' ? 12 : 0);
    this.commit(`${pad(h24)}:${pad(this.mm)}`);
    this.render();
  }
}
