import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { ExamBatchDto, MeapCashPayoutDto, MeapScholarDto, OtmDashboardDto } from '../api/meap-scholars';
import { ScholarshipDataService } from './scholarship-data.service';

const BASE = `${environment.apiBaseUrl}/api/Otm`;
const page = <T>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, totalPages: 1, hasNextPage: false });

const dto = (over: Partial<MeapScholarDto> = {}): MeapScholarDto => ({
  id: 5, applicationId: 7, citizenId: 0, firstName: 'Ana', middleName: null, lastName: 'Reyes', suffixName: null,
  birthDate: '2006-03-04', gender: 'Female', school: 'TSU', course: 'BSCS', yearLevel: '1st Year', barangay: 'Poblacion',
  dateApplied: '2026-12-09T00:00:00', status: 'Active', contactNumber: '09171234567', email: 'ana@example.com',
  statusRemarks: null, rejectReason: null, notes: null, examResult: 88, examTotal: 100, ...over
});
const payout = (over: Partial<MeapCashPayoutDto> = {}): MeapCashPayoutDto => ({
  id: 1, scholarId: 5, scholarFullName: 'Ana Reyes', scholarBarangay: 'Poblacion', payoutBatchId: 2,
  payoutBatchName: 'Batch 1', createdAt: '2026-12-09T08:00:00Z', cashAmount: 5000, ...over
});

describe('ScholarshipDataService - scholars and dashboard on the real API', () => {
  let svc: ScholarshipDataService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(ScholarshipDataService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists scholars and says what the API cannot tell yet', async () => {
    const result = firstValueFrom(svc.getScholars({ barangay: 'Poblacion', search: ' ana ' }));
    const req = http.expectOne((r) => r.url === `${BASE}/meap/scholars`);
    expect(req.request.params.get('Barangay')).toBe('Poblacion');
    expect(req.request.params.get('SearchTerm')).toBe('ana');
    req.flush(page([dto(), dto({ id: 6, status: 'Disqualified', rejectReason: 'No grades', middleName: 'Cruz' })]));
    const [a, b] = await result;
    expect(a).toMatchObject({ id: '5', applicantId: '7', name: 'Ana Reyes', status: 'Active', dateStarted: 'Dec 09, 2026', examScore: 88, examTotal: 100 });
    expect(a.gradeRequirement).toBeUndefined();
    expect(a.documentsComplied).toBeUndefined();
    expect(a.disqualification).toBeUndefined();
    expect(b).toMatchObject({ name: 'Ana Cruz Reyes', status: 'Disqualified', disqualification: { reason: 'No grades', date: '' } });
  });

  it('builds the timeline from the scholar payouts', async () => {
    const result = firstValueFrom(svc.getScholarDetail('5'));
    http.expectOne(`${BASE}/meap/scholars/5`).flush(dto());
    http.expectOne(`${BASE}/meap/scholars/5/payouts`).flush([payout(), payout({ id: 2, payoutBatchName: null, cashAmount: 7500 })]);
    const s = await result;
    expect(s.timeline.map((t) => t.label)).toEqual(['Batch 1', 'Payout #2']);
    expect(s.timeline[0].note).toContain('₱5,000');
    expect(s.timeline[1].payoutStatus).toBe('Released');
  });

  it('disqualifies and reinstates with PATCH', async () => {
    const dq = firstValueFrom(svc.disqualifyScholar('5', '  No grades  '));
    const r1 = http.expectOne(`${BASE}/meap/scholars/5/status`);
    expect(r1.request.method).toBe('PATCH');
    expect(r1.request.body).toEqual({ status: 'Disqualified', statusRemarks: null, rejectReason: 'No grades' });
    r1.flush(dto({ status: 'Disqualified', rejectReason: 'No grades' }));
    expect((await dq).status).toBe('Disqualified');

    const back = firstValueFrom(svc.reinstateScholar('5'));
    const r2 = http.expectOne(`${BASE}/meap/scholars/5/status`);
    expect(r2.request.body).toEqual({ status: 'Active', statusRemarks: null, rejectReason: null });
    r2.flush(dto());
    expect((await back).status).toBe('Active');
  });

  it('builds the dashboard from the API, with N/A where the API cannot tell', async () => {
    const result = firstValueFrom(svc.getDashboardStats());
    const stats: OtmDashboardDto = {
      totalApplicants: 12, applicantsByStatus: [{ status: 'Pending Review', count: 4 }, { status: 'Rejected', count: 1 }],
      totalScholars: 4, activeScholars: 3, scholarsByStatus: [{ status: 'Active', count: 3 }, { status: 'Disqualified', count: 1 }],
      totalExamBatches: 3, totalPayoutBatches: 0, totalCashPayouts: 0, totalCashDisbursed: 0
    };
    http.expectOne(`${BASE}/dashboard`).flush(stats);
    http.expectOne((r) => r.url === `${BASE}/meap/scholars`).flush(page([
      dto({ id: 1, barangay: 'Poblacion' }), dto({ id: 2, barangay: 'Poblacion' }), dto({ id: 3, barangay: 'San Gavino' }),
      dto({ id: 4, barangay: 'San Gavino', status: 'Disqualified' })
    ]));
    const batch = (id: number, examSchedule: string): ExamBatchDto =>
      ({ id, batchName: `Batch ${id}`, dateCreated: '2026-01-01T00:00:00', examSchedule, venue: `Hall ${id}`, status: 'Open', totalApplicants: id * 10 });
    http.expectOne((r) => r.url === `${BASE}/exam-batches`).flush(page([
      batch(1, '2000-01-01T09:00:00'), batch(3, '2099-03-05T09:00:00'), batch(2, '2099-02-04T09:00:00')
    ]));
    const s = await result;
    expect(s).toMatchObject({ totalApplicants: 12, totalActiveScholars: 3, examPassRates: null });
    expect(s.needsAction).toEqual({ applicationsAwaitingReview: 4, enrollmentDocsPending: null, scholarsFlagged: 1, payoutsOnHold: null });
    expect(s.barangayDistribution.map((b) => [b.barangay, b.count, b.percentage])).toEqual([['Poblacion', 2, 67], ['San Gavino', 1, 33]]);
    expect(s.upcomingExams.map((e) => [e.batch, e.month, e.day, e.assignedCount])).toEqual([['Batch 2', 'FEB', '04', 20], ['Batch 3', 'MAR', '05', 30]]);
  });
});
