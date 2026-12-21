import { Injectable, signal } from '@angular/core';
import { FieldErrors } from '../models/api.models';

export interface ForcedFailure {
  status: 0 | 400 | 401 | 403 | 404 | 500;
  message?: string;
  fieldErrors?: FieldErrors;
  /** Fail only the next request, then go back to normal. Default true. */
  once?: boolean;
}

/**
 * Lets QA (or a spec) make the next mock call fail, to test error screens:
 *   inject(MockControlService).fail({ status: 500 });
 * In dev builds it is also on window: __mock.fail({ status: 404 }), __mock.clear().
 */
@Injectable({ providedIn: 'root' })
export class MockControlService {
  readonly forced = signal<ForcedFailure | null>(null);

  constructor() {
    if (typeof window !== 'undefined') {
      (window as unknown as { __mock?: unknown }).__mock = {
        fail: (f: ForcedFailure) => this.fail(f),
        clear: () => this.clear()
      };
    }
  }

  fail(f: ForcedFailure): void {
    this.forced.set(f);
  }

  clear(): void {
    this.forced.set(null);
  }

  /** Called by the interceptor: returns the failure to apply and consumes it when `once`. */
  take(): ForcedFailure | null {
    const f = this.forced();
    if (f && f.once !== false) this.forced.set(null);
    return f;
  }
}
