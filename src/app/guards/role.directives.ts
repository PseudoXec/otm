import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { UserRole } from '../models/auth.models';
import { AuthService } from '../services/auth.service';

/**
 * Shows an element only to certain roles:
 *   <button *appHasRole="['admin']">Approve</button>
 * Hiding a button is for tidiness only. The server must refuse the action too.
 */
@Directive({ selector: '[appHasRole]', standalone: true })
export class HasRoleDirective {
  private readonly auth = inject(AuthService);
  private readonly tpl = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly vcr = inject(ViewContainerRef);
  readonly appHasRole = input.required<UserRole[]>();
  private shown = false;

  constructor() {
    effect(() => {
      const allowed = this.auth.hasRole(...this.appHasRole());
      if (allowed && !this.shown) {
        this.vcr.createEmbeddedView(this.tpl);
        this.shown = true;
      } else if (!allowed && this.shown) {
        this.vcr.clear();
        this.shown = false;
      }
    });
  }
}

/**
 * Hides buttons that create, edit or delete from read-only viewers:
 *   <button *appCanWrite (click)="openNew()">New</button>
 */
@Directive({ selector: '[appCanWrite]', standalone: true })
export class CanWriteDirective {
  private readonly auth = inject(AuthService);
  private readonly tpl = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly vcr = inject(ViewContainerRef);
  private shown = false;

  constructor() {
    effect(() => {
      const allowed = this.auth.canWrite();
      if (allowed && !this.shown) {
        this.vcr.createEmbeddedView(this.tpl);
        this.shown = true;
      } else if (!allowed && this.shown) {
        this.vcr.clear();
        this.shown = false;
      }
    });
  }
}
