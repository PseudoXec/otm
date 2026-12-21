import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineBannerComponent } from './offline-banner.component';

describe('OfflineBannerComponent', () => {
  let fixture: ComponentFixture<OfflineBannerComponent>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const flush = () => fixture.detectChanges();

  beforeEach(() => {
    vi.useFakeTimers();
    fixture = TestBed.createComponent(OfflineBannerComponent);
    flush();
  });
  afterEach(() => vi.useRealTimers());

  it('is hidden while online', () => {
    expect(fixture.nativeElement.querySelector('.offline-banner')).toBeNull();
  });

  it('shows a clear message the moment the connection drops', () => {
    window.dispatchEvent(new Event('offline'));
    flush();
    expect(text()).toContain('No internet connection');
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeTruthy();
  });

  it('says "Back online" when it returns, then goes away', () => {
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    flush();
    expect(text()).toContain('Back online');
    vi.advanceTimersByTime(3100);
    flush();
    expect(fixture.nativeElement.querySelector('.offline-banner')).toBeNull();
  });
});
