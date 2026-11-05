import { AfterViewInit, Directive, ElementRef, EventEmitter, OnDestroy, OnInit, Output, inject } from '@angular/core';

let dialogSeq = 0;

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
}
