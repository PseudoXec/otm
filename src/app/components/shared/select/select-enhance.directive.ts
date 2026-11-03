import { AfterViewChecked, AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';

/**
 * Upgrades every native <select> in a template to a modern dropdown that always opens
 * below its trigger. The native <select> stays in the DOM (hidden) so ngModel, reactive
 * forms and (change) handlers keep working unchanged.
 * Add `nativeSelect` to a <select> to opt out.
 */
@Directive({
  selector: 'select:not([nativeSelect])',
  standalone: true
})
export class SelectEnhanceDirective implements AfterViewInit, AfterViewChecked, OnDestroy {
  private readonly select = inject<ElementRef<HTMLSelectElement>>(ElementRef).nativeElement;

  private root!: HTMLDivElement;
  private trigger!: HTMLButtonElement;
  private label!: HTMLSpanElement;
  private panel: HTMLDivElement | null = null;
  private items: { el: HTMLElement; option: HTMLOptionElement }[] = [];
  private active = -1;
  private lastSig = '';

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
    const sel = this.select;
    this.root = document.createElement('div');
    this.root.className = 'cs-root';
    if (this.isBlock()) this.root.classList.add('cs-block');

    this.trigger = document.createElement('button');
    this.trigger.type = 'button';
    this.trigger.className = 'cs-trigger';
    this.trigger.setAttribute('aria-haspopup', 'listbox');
    this.trigger.setAttribute('aria-expanded', 'false');
    if (sel.id) this.trigger.setAttribute('data-for', sel.id);

    this.label = document.createElement('span');
    this.label.className = 'cs-label';
    this.trigger.appendChild(this.label);
    this.trigger.insertAdjacentHTML(
      'beforeend',
      '<svg class="cs-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>'
    );
    this.root.appendChild(this.trigger);

    sel.classList.add('cs-native-hidden');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    sel.insertAdjacentElement('afterend', this.root);

    this.trigger.addEventListener('click', () => (this.panel ? this.close() : this.open()));
    this.trigger.addEventListener('keydown', (e) => this.onKey(e));
    sel.addEventListener('change', this.onNativeChange);
    this.refresh();
  }

  ngAfterViewChecked(): void {
    if (!this.root) return;
    const sig = this.signature();
    if (sig !== this.lastSig) this.refresh();
  }

  ngOnDestroy(): void {
    this.close();
    this.select.removeEventListener('change', this.onNativeChange);
    this.root?.remove();
  }

  // ── helpers ────────────────────────────────────────────────────────────────
  private isBlock(): boolean {
    const sel = this.select;
    if (/form|input|control/.test(sel.className)) return true;
    if (sel.closest('.form-field, .form-group, .modal-form-grid, .setting-row, .field')) return true;
    const parent = sel.parentElement;
    return !!parent && sel.offsetWidth > 0 && sel.offsetWidth >= parent.clientWidth * 0.85;
  }

  private isPlaceholder(o: HTMLOptionElement): boolean {
    return o.disabled && o.value === '';
  }

  private signature(): string {
    const s = this.select;
    let sig = `${s.selectedIndex}|${s.disabled}|`;
    for (let i = 0; i < s.options.length; i++) sig += s.options[i].value + '\u0001' + s.options[i].text + '\u0002';
    return sig;
  }

  private refresh(): void {
    const s = this.select;
    this.lastSig = this.signature();
    const chosen = s.selectedIndex >= 0 ? s.options[s.selectedIndex] : null;
    const placeholderOpt = Array.from(s.options).find((o) => this.isPlaceholder(o));
    const showPlaceholder = !chosen || this.isPlaceholder(chosen);
    this.label.textContent = showPlaceholder
      ? (placeholderOpt?.text.trim() || 'Select…')
      : chosen!.text.trim();
    this.trigger.classList.toggle('cs-placeholder', showPlaceholder);
    this.trigger.disabled = s.disabled;
    if (this.panel) this.buildItems();
  }

  private open(): void {
    if (this.select.disabled) return;
    const panel = document.createElement('div');
    panel.className = 'cs-panel';
    panel.setAttribute('role', 'listbox');
    this.panel = panel;
    this.buildItems();
    document.body.appendChild(panel);

    const r = this.trigger.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 16;
    const flip = below < 160 && r.top > below;
    const maxH = Math.max(140, Math.min(300, flip ? r.top - 16 : below));
    panel.style.left = `${Math.max(8, r.left)}px`;
    panel.style.minWidth = `${r.width}px`;
    panel.style.maxHeight = `${maxH}px`;
    if (flip) {
      panel.style.bottom = `${window.innerHeight - r.top + 6}px`;
      panel.classList.add('cs-flip');
    } else {
      panel.style.top = `${r.bottom + 6}px`;
    }

    this.trigger.classList.add('open');
    this.trigger.setAttribute('aria-expanded', 'true');
    document.addEventListener('mousedown', this.onDocDown, true);
    window.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.onResize);
    this.active = this.items.findIndex((i) => i.option.index === this.select.selectedIndex);
    this.highlight(this.active);
  }

  private close(): void {
    if (!this.panel) return;
    this.panel.remove();
    this.panel = null;
    this.items = [];
    this.active = -1;
    this.trigger?.classList.remove('open');
    this.trigger?.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', this.onDocDown, true);
    window.removeEventListener('scroll', this.onScroll, true);
    window.removeEventListener('resize', this.onResize);
  }

  private buildItems(): void {
    if (!this.panel) return;
    this.panel.textContent = '';
    this.items = [];
    Array.from(this.select.options).forEach((option) => {
      if (this.isPlaceholder(option)) return;
      const el = document.createElement('div');
      el.className = 'cs-item';
      el.setAttribute('role', 'option');
      el.textContent = option.text.trim();
      if (option.index === this.select.selectedIndex) el.classList.add('cs-selected');
      if (option.disabled) el.classList.add('cs-disabled');
      else {
        el.addEventListener('mousedown', (e) => e.preventDefault());
        el.addEventListener('click', () => this.choose(option));
        el.addEventListener('mouseenter', () => this.highlight(this.items.findIndex((i) => i.el === el), false));
      }
      this.panel!.appendChild(el);
      this.items.push({ el, option });
    });
  }

  private choose(option: HTMLOptionElement): void {
    const changed = this.select.selectedIndex !== option.index;
    this.select.selectedIndex = option.index;
    this.close();
    if (changed) this.select.dispatchEvent(new Event('change', { bubbles: true }));
    this.refresh();
    this.trigger.focus();
  }

  private highlight(index: number, scroll = true): void {
    this.items.forEach((i, n) => i.el.classList.toggle('cs-active', n === index));
    this.active = index;
    if (scroll && index >= 0) this.items[index]?.el.scrollIntoView({ block: 'nearest' });
  }

  private step(dir: 1 | -1): void {
    if (!this.items.length) return;
    let n = this.active;
    for (let i = 0; i < this.items.length; i++) {
      n = (n + dir + this.items.length) % this.items.length;
      if (!this.items[n].option.disabled) break;
    }
    this.highlight(n);
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.panel) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        this.open();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); this.step(1); break;
      case 'ArrowUp': e.preventDefault(); this.step(-1); break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (this.active >= 0) this.choose(this.items[this.active].option);
        break;
      case 'Escape': e.preventDefault(); this.close(); break;
      case 'Tab': this.close(); break;
    }
  }
}
