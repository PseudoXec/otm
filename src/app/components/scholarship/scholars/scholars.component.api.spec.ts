import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { MeapCashPayoutDto, MeapScholarDto } from '../../../api/meap-scholars';
import { ScholarsComponent } from './scholars.component';

const URL = `${environment.apiBaseUrl}/api/Otm/meap/scholars`;

const settle = async (f: ComponentFixture<unknown>, ms = 30) => {
  await new Promise((r) => setTimeout(r, ms));
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
};

const scholar = (id: number, over: Partial<MeapScholarDto> = {}): MeapScholarDto => ({
  id, applicationId: id, citizenId: 0, firstName: `Scholar${id}`, middleName: null, lastName: 'Reyes', suffixName: null,
  birthDate: '2006-03-04', gender: 'Female', school: 'TSU', course: 'BSCS', yearLevel: '1st Year', barangay: 'Poblacion',
  dateApplied: '2026-12-09T00:00:00', status: 'Active', contactNumber: '09171234567', email: `s${id}@example.com`,
  statusRemarks: null, rejectReason: null, notes: null, examResult: 80, examTotal: 100, ...over
});
const list = (n: number) => ({ items: Array.from({ length: n }, (_, i) => scholar(i + 1)), totalCount: n, pageNumber: 1, totalPages: 1, hasNextPage: false });

/** The real Scholars screen on the real service, with the API's answers flushed by hand. */
describe('ScholarsComponent (real API contract)', () => {
  let fixture: ComponentFixture<ScholarsComponent>;
  let el: HTMLElement;
  let http: HttpTestingController;
  const listReq = () => http.expectOne((r) => r.url === URL);

  beforeEach(async () => {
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
    listReq().flush(list(25));
    await settle(fixture);
    expect(el.querySelector('app-skeleton')).toBeNull();
    const c = fixture.componentInstance;
    expect(c.scholars().length).toBe(25);
    expect(c.pagedScholars().length).toBe(10);
    expect(el.querySelector('app-pagination')).toBeTruthy();
    expect(el.textContent).toContain('Not available yet'); // documents and grade requirement are not in the API yet
  });

  it('shows an error with Retry on a 500, and Retry recovers', async () => {
    fixture.detectChanges();
    listReq().flush({ title: 'Server error' }, { status: 500, statusText: 'Server Error' });
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeTruthy();
    (el.querySelector('app-error-state button') as HTMLButtonElement).click();
    listReq().flush(list(25));
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeNull();
    expect(fixture.componentInstance.pagedScholars().length).toBe(10);
  });

  it('waits for typing to stop (300ms) before filtering', async () => {
    fixture.detectChanges();
    listReq().flush(list(25));
    await settle(fixture);
    const c = fixture.componentInstance;
    c.scholarSearch.set('Scholar7');
    fixture.detectChanges();
    await settle(fixture, 100);
    expect(c.visibleScholars().length).toBe(25); // still the full list
    await settle(fixture, 400);
    expect(c.visibleScholars().map((s) => s.name)).toEqual(['Scholar7 Reyes']);
  });

  it('loads the payouts into the timeline when a profile opens', async () => {
    fixture.detectChanges();
    listReq().flush(list(3));
    await settle(fixture);
    const c = fixture.componentInstance;
    c.viewScholarProfile(c.scholars()[0]);
    http.expectOne(`${URL}/1`).flush(scholar(1));
    const payout: MeapCashPayoutDto = { id: 9, scholarId: 1, scholarFullName: null, scholarBarangay: null, payoutBatchId: 2, payoutBatchName: 'Batch 1', createdAt: '2026-12-09T08:00:00Z', cashAmount: 5000 };
    http.expectOne(`${URL}/1/payouts`).flush([payout]);
    await settle(fixture);
    expect(c.selectedScholar()!.timeline.map((t) => t.label)).toEqual(['Batch 1']);
    expect(document.body.textContent).toContain('Documents, semesters and claim status are not available yet');
  });
});
