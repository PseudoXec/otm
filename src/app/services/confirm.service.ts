import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, isObservable } from 'rxjs';
import { ToastService } from './toast.service';

export interface ConfirmOptions {
  title: string;
  message: string;
  /** Extra line under the message (e.g. "This cannot be undone."). */
  detail?: string;
  confirmText?: string;
  cancelText?: string;
  /** `danger` = red confirm button + warning icon. */
  tone?: 'default' | 'danger';
  /**
   * Optional work to run when the user confirms. The dialog stays open with a
   * spinner until it finishes. If it throws, the dialog closes, an error toast is
   * shown and the promise resolves to `false`.
   */
  action?: () => Observable<unknown> | Promise<unknown>;
}

export interface ConfirmRequest extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

/**
 * Promise-based replacement for window.confirm().
 *
 *   if (await confirm.ask({ title: 'Sign out?', message: '…' })) { … }
 *   const done = await confirm.danger({ title, message, action: () => api.delete(id) });
 *
 * Rendered once by <app-confirm-dialog> in the root component.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<ConfirmRequest | null>(null);
  readonly working = signal(false);
  private readonly toast = inject(ToastService);
  private queue: ConfirmRequest[] = [];

  ask(options: ConfirmOptions): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const req: ConfirmRequest = { ...options, resolve };
      if (this.current()) this.queue.push(req);
      else this.current.set(req);
    });
  }

  danger(options: ConfirmOptions): Promise<boolean> {
    return this.ask({ confirmText: 'Delete', ...options, tone: 'danger' });
  }

  async accept(): Promise<void> {
    const req = this.current();
    if (!req || this.working()) return;
    if (req.action) {
      this.working.set(true);
      try {
        const out = req.action();
        await (isObservable(out) ? firstValueFrom(out, { defaultValue: undefined }) : out);
      } catch (e) {
        this.working.set(false);
        this.finish(req, false);
        this.toast.error(e);
        return;
      }
      this.working.set(false);
    }
    this.finish(req, true);
  }

  cancel(): void {
    const req = this.current();
    if (!req || this.working()) return;
    this.finish(req, false);
  }

  private finish(req: ConfirmRequest, ok: boolean): void {
    req.resolve(ok);
    this.current.set(this.queue.shift() ?? null);
  }
}
