import { AfterViewInit, Directive, ElementRef, EventEmitter, OnDestroy, OnInit, Output, inject } from '@angular/core';

let dialogSeq = 0;

/** Buttons that count as a dialog's "save" action (danger / cancel buttons never do). */
const PRIMARY_BUTTON =
  'button.btn-primary, button.btn-submit, button.btn-teal-primary, button.btn-pill-teal-lg, button.btn-pill-teal, button.btn-save, ' +
  'button.profile-btn-save, button.btn-save-settings, button.btn-create, button[data-enter-submit], button[type="submit"]';
const FOOTER = '.modal-footer, [modal-footer], .modal-actions-footer, .modal-actions, .profile-modal-footer, .profile-footer, .modal-footer-split';
const NON_SUBMIT_INPUT = new Set(['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'image', 'range', 'color', 'search']);

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Makes a modal panel behave like a real dialog for keyboard and screen-reader users:
 *  - role="dialog", aria-modal and aria-labelledby (taken from the first heading inside it)
 *  - focus moves into the dialog when it opens, Tab / Shift+Tab stay inside it
 *  - Escape asks the owner to close it (`dialogClose`)
 *  - focus goes back to whatever opened it when it closes
 *
 * Usage: <div class="my-dialog" appDialog (dialogClose)="close()">…</div>
 */
@Directive({
  selector: '[appDialog]',
  standalone: true,
  host: { '(keydown)': 'onKeydown($event)' }
})
export class DialogDirective implements OnInit, AfterViewInit, OnDestroy {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private opener: HTMLElement | null = null;

  /** Fired when the user presses Escape. */
  @Output() dialogClose = new EventEmitter<void>();

  ngOnInit(): void {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    if (!this.el.hasAttribute('tabindex')) this.el.setAttribute('tabindex', '-1');
  }

  ngAfterViewInit(): void {
    const heading = this.el.querySelector<HTMLElement>('h1, h2, h3, .modal-title, .modal-main-title');
    if (heading) {
      if (!heading.id) heading.id = `dlg-title-${++dialogSeq}`;
      this.el.setAttribute('aria-labelledby', heading.id);
    }
    // wait one tick so conditional content is rendered, then move focus inside
    setTimeout(() => {
      const target = this.el.querySelector<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]):not([type="file"]), select:not([disabled]), textarea:not([disabled])'
      );
      (target ?? this.el).focus({ preventScroll: true });
    });
  }

  ngOnDestroy(): void {
    const opener = this.opener;
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.dialogClose.emit();
      return;
    }
    if (event.key === 'Enter') {
      this.submitOnEnter(event);
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(this.el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
    if (items.length === 0) {
      event.preventDefault();
      this.el.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === this.el)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /**
   * Enter inside a text-like field presses the dialog's primary button (Save / Create / Confirm), the same
   * as a form submit would. Skipped for textareas, selects, buttons, open dropdowns and forms that already
   * have their own submit button (the browser handles those).
   */
  private submitOnEnter(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    const t = event.target as HTMLElement | null;
    if (!(t instanceof HTMLInputElement) || NON_SUBMIT_INPUT.has(t.type)) return;
    if (t.getAttribute('role') === 'combobox' || t.getAttribute('role') === 'searchbox' || t.getAttribute('aria-expanded') === 'true' || t.hasAttribute('aria-autocomplete')) return;
    if (t.form?.querySelector('button[type="submit"], input[type="submit"], button:not([type])')) return;

    const usable = (b: HTMLButtonElement) => !b.disabled && b.offsetParent !== null && !b.matches('.btn-danger');
    const all = Array.from(this.el.querySelectorAll<HTMLButtonElement>(PRIMARY_BUTTON)).filter(usable);
    const inFooter = all.filter((b) => b.closest(FOOTER));
    const btn = (inFooter.length ? inFooter : all).at(-1);
    if (!btn) return;
    event.preventDefault();
    btn.click();
  }
}
