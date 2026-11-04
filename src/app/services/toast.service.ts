import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  title?: string;
  message: string;
  /** Auto-dismiss time in ms. 0 keeps the toast until the user closes it. */
  duration: number;
  /** Bumped when an identical toast is shown again, so the countdown restarts. */
  repeat: number;
}

export interface ToastOptions {
  title?: string;
  duration?: number;
}

const DEFAULT_DURATION: Record<ToastKind, number> = {
  success: 4000,
  info: 4500,
  warning: 6000,
  error: 7000
};
const MAX_VISIBLE = 4;

/**
 * App-wide toast notifications. Inject anywhere and call
 * `toast.success('Saved.')`, `toast.error(err)`, etc.
 * Rendered once by <app-toast-container> in the root component.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  readonly toasts = signal<Toast[]>([]);

  success(message: string, opts?: ToastOptions): number { return this.show('success', message, opts); }
  error(message: unknown, opts?: ToastOptions): number { return this.show('error', this.messageOf(message), opts); }
  warning(message: string, opts?: ToastOptions): number { return this.show('warning', message, opts); }
  info(message: string, opts?: ToastOptions): number { return this.show('info', message, opts); }

  show(kind: ToastKind, message: string, opts: ToastOptions = {}): number {
    // Same toast fired twice in a row (e.g. a double click): refresh it instead of stacking.
    const dup = this.toasts().find((t) => t.kind === kind && t.message === message && t.title === opts.title);
    if (dup) {
      this.toasts.update((l) => l.map((t) => (t.id === dup.id ? { ...t, repeat: t.repeat + 1 } : t)));
      return dup.id;
    }
    const toast: Toast = {
      id: ++this.seq,
      kind,
      title: opts.title,
      message,
      duration: opts.duration ?? DEFAULT_DURATION[kind],
      repeat: 0
    };
    this.toasts.update((l) => [...l, toast].slice(-MAX_VISIBLE));
    return toast.id;
  }

  dismiss(id: number): void {
    this.toasts.update((l) => l.filter((t) => t.id !== id));
  }

  clear(): void {
    this.toasts.set([]);
  }

  /** Turns an Error / HTTP error / string into something readable. */
  messageOf(e: unknown): string {
    if (typeof e === 'string') return e;
    if (e instanceof Error && e.message) return e.message;
    const msg = (e as { error?: { message?: string }; message?: string } | null);
    return msg?.error?.message || msg?.message || 'Something went wrong. Please try again.';
  }
}
