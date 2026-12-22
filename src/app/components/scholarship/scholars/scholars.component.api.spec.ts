import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { apiUrl, paged } from '../../../testing/otm-http.testing';
import { ScholarsComponent } from './scholars.component';

const settle = async (f: ComponentFixture<unknown>, ms = 30) => {
  await new Promise((r) => setTimeout(r, ms));
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
};

const scholar = (i: number) => ({
  id: i, applicationId: 100 + i, examBatchId: 1, firstName: `Sam${i}`, middleName: null, lastName: 'Cruz', suffixName: null,
  birthDate: '2005-01-01T00:00:00', gender: 'Male', school: 'TSU', course: 'BSIT', yearLevel: '1st Year', barangay: 'Poblacion',
  dateApplied: '2026-11-01T00:00:00', status: 'Active', contactNumber: '09171234567', email: `s${i}@x.com`, examResult: 80, examTotal: 100
});
const rows = (n: number) => Array.from({ length: n }, (_, i) => scholar(i + 1));

/** The screen asks for scholars and batches together; answer both the way the API would. */
function answer(http: HttpTestingController, scholars: object[] | 500) {
  for (const req of http.match(() => true)) {
    if (req.request.url === apiUrl('/api/Otm/meap/scholars')) {
      if (scholars === 500) req.flush({}, { status: 500, statusText: 'Server Error' });
      else req.flush(paged(scholars));
    } else {
      req.flush(paged([]));
    }
  }
}

/** The real Scholars screen on the real service, with the HTTP layer answered by the test. */
describe('ScholarsComponent (real API shapes)', () => {
  let fixture: ComponentFixture<ScholarsComponent>;
  let el: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ScholarsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScholarsComponent);
    el = fixture.nativeElement;
  });

  it('shows a skeleton, then a first page of scholars with a pager', async () => {
    fixture.detectChanges();
    expect(el.querySelector('app-skeleton')).toBeTruthy();
    answer(http, rows(25));
    await settle(fixture);
    expect(el.querySelector('app-skeleton')).toBeNull();
    const c = fixture.componentInstance;
    expect(c.scholars().length).toBe(25);
    expect(c.pagedScholars().length).toBe(10);
    expect(el.querySelector('app-pagination')).toBeTruthy();
  });

  it('shows an error with Retry on a 500, and Retry recovers', async () => {
    fixture.detectChanges();
    answer(http, 500);
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeTruthy();

    (el.querySelector('app-error-state button') as HTMLButtonElement).click();
    fixture.detectChanges();
    answer(http, rows(25));
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeNull();
    expect(fixture.componentInstance.pagedScholars().length).toBe(10);
  });

  it('waits for typing to stop (300ms) before filtering', async () => {
    fixture.detectChanges();
    answer(http, rows(25));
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

  afterEach(() => http.match(() => true));
});
