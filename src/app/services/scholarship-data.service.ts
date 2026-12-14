import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, forkJoin, throwError } from 'rxjs';
import { catchError, expand, map, reduce, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { ApiClient } from '../api/api-client';
import { ApiRequestError, toApiError } from '../api/api-error';
import {
  ExamBatchDto, MeapCashPayoutDto, MeapScholarDto, OtmDashboardDto, SCHOLAR_STATUS, SCHOLARS_PATH, DASHBOARD_PATH,
  EXAM_BATCHES_PATH, toDashboardStats, toScholar
} from '../api/meap-scholars';
import {
  APPLICANT_STATUS, APPLICANTS_PATH, MeapApplicantDto, PagedResult, saveDocFiles, toApiFields, toApplicant
} from '../api/meap-applicants';
import {
  Applicant,
  ApplicantFilters,
  ApplicantInput,
  DashboardStats,
  ExamAttendee,
  ExamBatch,
  ExamSchedule,
  PayoutBatch,
  PayoutClaim,
  PayoutSchedule,
  Scholar,
  ScholarFilters
} from '../models/scholarship.models';

export type { ApplicantFilters, ScholarFilters } from '../models/scholarship.models';

const BASE = '/scholarship';

type ExamPayload = { examName: string; dateScheduled: string; venue: string; passingScore: number };
type PayoutPayload = { payoutName: string; dateStarted: string; venue: string };
type ExamBatchPayload = { batchName: string; dateScheduled: string; timeOfExam: string; venue: string };
type PayoutBatchPayload = { batchName: string; dateScheduled: string; timeOfPayout: string; venue: string };
type AssignResult = { added: number; skipped: number };

/**
 * Every scholarship HTTP call lives here. Components keep calling the same methods; a failed call
 * throws an `ApiRequestError` whose `message` is the server's readable message.
 *
 * The scholarship chain is:
 *   Applicants (a raw list) -> exam batches -> results -> scholars -> payout batches -> claims.
 * Applicants talk to the real API; the rest still answers from the mock until its endpoints are connected.
 * List endpoints return full arrays; the screens page them.
 */
@Injectable({ providedIn: 'root' })
export class ScholarshipDataService {
  private readonly api = inject(ApiClient);

  private call<T>(o: Observable<T>): Observable<T> {
    return o.pipe(catchError((e) => throwError(() => new ApiRequestError(toApiError(e)))));
  }
  private qs(f?: ScholarFilters): Record<string, string | undefined> {
    return { barangay: f?.barangay, status: f?.status, search: f?.search?.trim(), batchId: f?.batchId };
  }

  /* ── Applicants (real API: /api/Otm/meap/applicants) ──
   * Applicants are a raw list. There are no application batches: batching only exists on exams and payouts. */
  getApplicants(filters?: ApplicantFilters): Observable<Applicant[]> {
    const params = { Barangay: filters?.barangay, Status: filters?.status, SearchTerm: filters?.search?.trim() };
    return this.call(this.allPages<MeapApplicantDto>(APPLICANTS_PATH, params).pipe(map((l) => l.map(toApplicant))));
  }
  createApplicant(input: ApplicantInput): Observable<Applicant> {
    const body = { ...toApiFields(input), status: APPLICANT_STATUS.pending, examResult: 0, examTotal: 0 };
    return this.call(this.api.post<MeapApplicantDto>(APPLICANTS_PATH, body).pipe(
      tap((d) => saveDocFiles(d.id, input.documentFiles)),
      map(toApplicant)
    ));
  }
  /** The API replaces the whole record on PUT, so the current one is read first and only the form fields change. */
  updateApplicant(id: string, input: Partial<ApplicantInput>): Observable<Applicant> {
    const url = `${APPLICANTS_PATH}/${encodeURIComponent(id)}`;
    return this.call(this.api.get<MeapApplicantDto>(url).pipe(
      switchMap((current) => this.api.put<MeapApplicantDto>(url, { ...current, ...toApiFields(input) })),
      tap((d) => { if (input.documentFiles) saveDocFiles(d.id, input.documentFiles); }),
      map(toApplicant)
    ));
  }
  updateApplicantStatus(id: string, status: Applicant['status'], reason?: string): Observable<Applicant> {
    const body = { status, statusRemarks: null, rejectReason: status === APPLICANT_STATUS.rejected ? (reason ?? null) : null };
    return this.call(this.api.patch<MeapApplicantDto>(`${APPLICANTS_PATH}/${encodeURIComponent(id)}/status`, body).pipe(map(toApplicant)));
  }
  deleteApplicant(id: string): Observable<boolean> {
    return this.call(this.api.delete(`${APPLICANTS_PATH}/${encodeURIComponent(id)}`).pipe(
      tap(() => saveDocFiles(id, {})),
      map(() => true)
    ));
  }

  /** Walks every page of a list endpoint (the screens page and filter the full list themselves). */
  private allPages<T>(path: string, params: Record<string, string | number | undefined> = {}): Observable<T[]> {
    const get = (n: number) => this.api.get<PagedResult<T>>(path, { ...params, PageNumber: n, PageSize: 100 });
    let n = 1;
    return get(n).pipe(
      expand((r) => (r.hasNextPage && n < 200 ? get(++n) : EMPTY)),
      reduce((acc, r) => acc.concat(r.items), [] as T[])
    );
  }

  /* ── Exams ── */
  getExamSchedules(): Observable<ExamSchedule[]> {
    return this.call(this.api.get(`${BASE}/exams`));
  }
  createExamSchedule(payload: ExamPayload): Observable<ExamSchedule> {
    return this.call(this.api.post(`${BASE}/exams`, payload));
  }
  updateExamSchedule(examId: string, payload: ExamPayload): Observable<ExamSchedule> {
    return this.call(this.api.put(`${BASE}/exams/${encodeURIComponent(examId)}`, payload));
  }
  deleteExamSchedule(examId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/exams/${encodeURIComponent(examId)}`));
  }
  getExamBatches(examId: string): Observable<ExamBatch[]> {
    return this.call(this.api.get(`${BASE}/exams/${encodeURIComponent(examId)}/batches`));
  }
  getEligibleForExam(examId: string): Observable<Applicant[]> {
    return this.call(this.api.get(`${BASE}/exams/${encodeURIComponent(examId)}/eligible`));
  }
  createExamBatch(examId: string, payload: ExamBatchPayload, assignedApplicantIds: string[] = []): Observable<ExamBatch> {
    return this.call(this.api.post(`${BASE}/exams/${encodeURIComponent(examId)}/batches`, { ...payload, assignedApplicantIds }));
  }
  updateExamBatch(examId: string, batchId: string, payload: ExamBatchPayload): Observable<ExamBatch> {
    return this.call(this.api.put(`${BASE}/exams/${encodeURIComponent(examId)}/batches/${encodeURIComponent(batchId)}`, payload));
  }
  deleteExamBatch(examId: string, batchId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/exams/${encodeURIComponent(examId)}/batches/${encodeURIComponent(batchId)}`));
  }
  assignApplicantsToExamBatch(batchId: string, applicantIds: string[]): Observable<AssignResult> {
    return this.call(this.api.post(`${BASE}/exam-batches/${encodeURIComponent(batchId)}/applicants`, { applicantIds }));
  }
  unassignApplicantFromExamBatch(batchId: string, applicantId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/exam-batches/${encodeURIComponent(batchId)}/applicants/${encodeURIComponent(applicantId)}`));
  }
  getExamAttendees(batchId: string): Observable<ExamAttendee[]> {
    return this.call(this.api.get(`${BASE}/exam-batches/${encodeURIComponent(batchId)}/attendees`));
  }
  saveExamResults(batchId: string, incoming: ExamAttendee[]): Observable<boolean> {
    return this.call(this.api.put(`${BASE}/exam-batches/${encodeURIComponent(batchId)}/results`, { attendees: incoming }));
  }

  /* ── Scholars (real API: /api/Otm/meap/scholars) ── */
  getScholars(filters?: ScholarFilters): Observable<Scholar[]> {
    const params = { Barangay: filters?.barangay, Status: filters?.status, SearchTerm: filters?.search?.trim() };
    return this.call(this.allPages<MeapScholarDto>(SCHOLARS_PATH, params).pipe(map((l) => l.map((d) => toScholar(d)))));
  }
  /** The scholar plus their cash payouts (the timeline). */
  getScholarDetail(id: string): Observable<Scholar> {
    const url = `${SCHOLARS_PATH}/${encodeURIComponent(id)}`;
    return this.call(forkJoin([this.api.get<MeapScholarDto>(url), this.api.get<MeapCashPayoutDto[]>(`${url}/payouts`)]).pipe(
      map(([d, payouts]) => toScholar(d, payouts))
    ));
  }
  disqualifyScholar(id: string, reason: string): Observable<Scholar> {
    return this.setScholarStatus(id, { status: SCHOLAR_STATUS.disqualified, statusRemarks: null, rejectReason: reason.trim() });
  }
  reinstateScholar(id: string): Observable<Scholar> {
    return this.setScholarStatus(id, { status: SCHOLAR_STATUS.active, statusRemarks: null, rejectReason: null });
  }
  private setScholarStatus(id: string, body: { status: string; statusRemarks: string | null; rejectReason: string | null }): Observable<Scholar> {
    return this.call(this.api.patch<MeapScholarDto>(`${SCHOLARS_PATH}/${encodeURIComponent(id)}/status`, body).pipe(map((d) => toScholar(d))));
  }

  /**
   * Where a stored document opens from. Today the screens only keep file names, so this builds a link
   * from the name; swap it for the real file link once uploads exist. Every document link uses it.
   */
  documentUrl(fileName: string): string {
    return `${environment.apiBaseUrl}/documents/${encodeURIComponent(fileName)}`;
  }

  /* ── Payouts ── */
  getPayoutSchedules(): Observable<PayoutSchedule[]> {
    return this.call(this.api.get(`${BASE}/payouts`));
  }
  createPayoutSchedule(payload: PayoutPayload): Observable<PayoutSchedule> {
    return this.call(this.api.post(`${BASE}/payouts`, payload));
  }
  updatePayoutSchedule(payoutId: string, payload: PayoutPayload): Observable<PayoutSchedule> {
    return this.call(this.api.put(`${BASE}/payouts/${encodeURIComponent(payoutId)}`, payload));
  }
  deletePayoutSchedule(payoutId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/payouts/${encodeURIComponent(payoutId)}`));
  }
  getPayoutBatches(payoutId: string): Observable<PayoutBatch[]> {
    return this.call(this.api.get(`${BASE}/payouts/${encodeURIComponent(payoutId)}/batches`));
  }
  getEligibleScholarsForPayout(payoutId: string): Observable<Scholar[]> {
    return this.call(this.api.get(`${BASE}/payouts/${encodeURIComponent(payoutId)}/eligible`));
  }
  createPayoutBatch(payoutId: string, payload: PayoutBatchPayload, assignedScholarIds: string[] = []): Observable<PayoutBatch> {
    return this.call(this.api.post(`${BASE}/payouts/${encodeURIComponent(payoutId)}/batches`, { ...payload, assignedScholarIds }));
  }
  updatePayoutBatch(payoutId: string, batchId: string, payload: PayoutBatchPayload): Observable<PayoutBatch> {
    return this.call(this.api.put(`${BASE}/payouts/${encodeURIComponent(payoutId)}/batches/${encodeURIComponent(batchId)}`, payload));
  }
  deletePayoutBatch(payoutId: string, batchId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/payouts/${encodeURIComponent(payoutId)}/batches/${encodeURIComponent(batchId)}`));
  }
  assignScholarsToPayoutBatch(batchId: string, scholarIds: string[]): Observable<AssignResult> {
    return this.call(this.api.post(`${BASE}/payout-batches/${encodeURIComponent(batchId)}/scholars`, { scholarIds }));
  }
  unassignScholarFromPayoutBatch(batchId: string, scholarId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/payout-batches/${encodeURIComponent(batchId)}/scholars/${encodeURIComponent(scholarId)}`));
  }
  getPayoutClaims(batchId: string): Observable<PayoutClaim[]> {
    return this.call(this.api.get(`${BASE}/payout-batches/${encodeURIComponent(batchId)}/claims`));
  }
  savePayoutBatchClaims(batchId: string, incoming: PayoutClaim[]): Observable<boolean> {
    return this.call(this.api.put(`${BASE}/payout-batches/${encodeURIComponent(batchId)}/claims`, { claims: incoming }));
  }

  /* ── Dashboard (real API: /api/Otm/dashboard, plus the scholar and exam batch lists for the chart and the schedule) ── */
  getDashboardStats(): Observable<DashboardStats> {
    return this.call(forkJoin([
      this.api.get<OtmDashboardDto>(DASHBOARD_PATH),
      this.allPages<MeapScholarDto>(SCHOLARS_PATH),
      this.allPages<ExamBatchDto>(EXAM_BATCHES_PATH)
    ]).pipe(map(([d, scholars, batches]) => toDashboardStats(d, scholars, batches))));
  }
}
