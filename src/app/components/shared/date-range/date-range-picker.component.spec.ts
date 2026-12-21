import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DateRangePickerComponent } from './date-range-picker.component';

@Component({
  standalone: true,
  imports: [DateRangePickerComponent],
  template: `<app-date-range-picker [(from)]="from" [(to)]="to" />`,
})
class Host {
  from = signal('');
  to = signal('');
}

describe('DateRangePickerComponent', () => {
  const setup = () => {
    const fx = TestBed.createComponent(Host);
    fx.detectChanges();
    const el = fx.nativeElement as HTMLElement;
    const click = (sel: string, i = 0) => { (el.querySelectorAll(sel)[i] as HTMLElement).click(); fx.detectChanges(); };
    return { fx, el, click };
  };

  it('starts with all dates and opens the popup', () => {
    const { el, click } = setup();
    expect(el.querySelector('.t-main')?.textContent).toContain('All dates');
    click('.trigger');
    expect(el.querySelector('.pop')).toBeTruthy();
  });

  it('applies a preset and closes', () => {
    const { fx, el, click } = setup();
    click('.trigger');
    click('.presets button', 0); // Today
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(fx.componentInstance.from()).toBe(iso);
    expect(fx.componentInstance.to()).toBe(iso);
    expect(el.querySelector('.pop')).toBeNull();
    expect(el.querySelector('.t-main')?.textContent).toContain('Today');
  });

  it('picks a range with two clicks, in either order', () => {
    const { fx, el, click } = setup();
    click('.trigger');
    const days = Array.from(el.querySelectorAll<HTMLElement>('.day:not(.outside)'));
    days[9].click(); fx.detectChanges();
    expect(el.querySelector('.hint')?.textContent).toContain('last day');
    days[3].click(); fx.detectChanges();
    const { from, to } = fx.componentInstance;
    expect(from() < to()).toBe(true);
    expect(el.querySelector('.t-main')?.textContent).toContain('Custom');
  });

  it('clears with All dates and shifts a full month with the arrows', () => {
    const { fx, click } = setup();
    fx.componentInstance.from.set('2026-12-01');
    fx.componentInstance.to.set('2026-12-31');
    fx.detectChanges();
    click('.step', 0);
    expect(fx.componentInstance.from()).toBe('2026-11-01');
    expect(fx.componentInstance.to()).toBe('2026-11-30');
    click('.trigger');
    click('.presets button', 7);
    expect(fx.componentInstance.from()).toBe('');
  });
});
