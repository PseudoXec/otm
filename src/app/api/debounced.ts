import { Signal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

/** Search boxes: wait 300ms after the last keystroke before the value is used. Call in a field initializer. */
export function debounced<T>(source: Signal<T>, ms = 300): Signal<T> {
  const out = signal(source());
  toObservable(source)
    .pipe(debounceTime(ms), distinctUntilChanged(), takeUntilDestroyed())
    .subscribe((v) => out.set(v));
  return out.asReadonly();
}
