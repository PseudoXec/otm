import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { mockApiInterceptor } from '../../../interceptors/mock-api.interceptor';
import { MockControlService } from '../../../mock/mock-control.service';
import { registerScholarshipMocks } from '../../../mock/scholarship.mock';
import { ScholarsComponent } from './scholars.component';
import { provideRouter } from '@angular/router';

const settle = async (f: ComponentFixture<unknown>, ms = 30) => {
  await new Promise((r) => setTimeout(r, ms));
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
};

/** The real Scholars screen on the real service, talking to the seeded mock backend. */
describe('ScholarsComponent (seeded mock backend)', () => {
  let fixture: ComponentFixture<ScholarsComponent>;
  let el: HTMLElement;
  const originalDelay = environment.mockDelayMs;
  beforeAll(() => { (environment as { mockDelayMs: number }).mockDelayMs = 0; });
  afterAll(() => { (environment as { mockDelayMs: number }).mockDelayMs = originalDelay; });

  beforeEach(async () => {
    registerScholarshipMocks({ seed: true });
    await TestBed.configureTestingModule({
      imports: [ScholarsComponent],
      providers: [provideRouter([]), provideHttpClient(withInterceptors([mockApiInterceptor]))]
    }).compileComponents();
    fixture = TestBed.createComponent(ScholarsComponent);
    el = fixture.nativeElement;
  });

  it('shows a skeleton, then a first page of scholars with a pager', async () => {
    fixture.detectChanges();
    expect(el.querySelector('app-skeleton')).toBeTruthy();
    await settle(fixture);
    expect(el.querySelector('app-skeleton')).toBeNull();
    const c = fixture.componentInstance;
    expect(c.scholars().length).toBeGreaterThan(10); // more than one page of 10
    expect(c.pagedScholars().length).toBe(10);
    expect(el.querySelector('app-pagination')).toBeTruthy();
  });

  it('shows an error with Retry on a 500, and Retry recovers', async () => {
    const control = TestBed.inject(MockControlService);
    control.fail({ status: 500, once: false });
    fixture.detectChanges();
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeTruthy();
    control.clear();
    (el.querySelector('app-error-state button') as HTMLButtonElement).click();
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeNull();
    expect(fixture.componentInstance.pagedScholars().length).toBe(10);
  });

  it('waits for typing to stop (300ms) before filtering', async () => {
    fixture.detectChanges();
    await settle(fixture);
    const c = fixture.componentInstance;
    const total = c.scholars().length;
    const name = c.scholars()[0].name;
    c.scholarSearch.set(name);
    fixture.detectChanges();
    await settle(fixture, 100);
    expect(c.visibleScholars().length).toBe(total); // still the full list
    await settle(fixture, 400);
    const shown = c.visibleScholars();
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.length).toBeLessThan(total);
    expect(shown.every((s) => s.name.toLowerCase().includes(name.toLowerCase()))).toBe(true);
  });
});
