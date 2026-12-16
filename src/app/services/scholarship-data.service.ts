import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { UploadedFiles } from './uploaded-files.service';
import { ApiClient } from '../api/api-client';
import { ApiRequestError, toApiError } from '../api/api-error';
import {
  Applicant,
  ApplicantBatch,
  ApplicantFilters,
  DashboardStats,
  ExamAttendee,
  ExamSchedule,
  PayoutClaim,
  PayoutSchedule,
  Scholar,
  ScholarFilters
} from '../models/scholarship.models';

export type { ApplicantFilters, ScholarFilters } from '../models/scholarship.models';

const BASE = '/scholarship';

type ExamPayload = { examName: string; dateScheduled: string; timeOfExam: string; venue: string; passingScore: number };
type PayoutPayload = { payoutName: string; dateStarted: string; timeOfPayout: string; venue: string };
type AssignResult = { added: number; skipped: number };

/**
 * Every scholarship HTTP call lives here. Components keep calling the same methods; a failed call
 * throws an `ApiRequestError` whose `message` is the server's readable message.
 *
 * The scholarship chain is:
 *   Applicants -> exam schedule (with rooms) -> results -> scholars -> payout schedule -> claims.
 * List endpoints return full arrays; the screens page them.
 */
@Injectable({ providedIn: 'root' })
export class ScholarshipDataService {
  private readonly api = inject(ApiClient);
  private readonly files = inject(UploadedFiles);

  private call<T>(o: Observable<T>): Observable<T> {
    return o.pipe(catchError((e) => throwError(() => new ApiRequestError(toApiError(e)))));
  }
  private qs(f?: ApplicantFilters | ScholarFilters): Record<string, string | undefined> {
    return { barangay: f?.barangay, status: f?.status, search: f?.search?.trim(), batchId: f?.batchId };
  }

  /* ── Application batches & applicants ── */
  getApplicantBatches(): Observable<ApplicantBatch[]> {
    return this.call(this.api.get(`${BASE}/applicant-batches`));
  }
  createApplicantBatch(name?: string): Observable<ApplicantBatch> {
    return this.call(this.api.post(`${BASE}/applicant-batches`, { name }));
  }
  renameApplicantBatch(id: string, name: string): Observable<ApplicantBatch> {
    return this.call(this.api.put(`${BASE}/applicant-batches/${encodeURIComponent(id)}`, { name }));
  }
  deleteApplicantBatch(id: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/applicant-batches/${encodeURIComponent(id)}`));
  }
  approveCompleteInBatch(batchId: string): Observable<number> {
    return this.call(this.api.post(`${BASE}/applicant-batches/${encodeURIComponent(batchId)}/approve-complete`, {}));
  }
  getApplicants(filters?: ApplicantFilters): Observable<Applicant[]> {
    return this.call(this.api.get(`${BASE}/applicants`, this.qs(filters)));
  }
  createApplicant(payload: Omit<Applicant, 'id' | 'refNo' | 'batchName' | 'examResult' | 'scholarId'>): Observable<Applicant> {
    return this.call(this.api.post(`${BASE}/applicants`, payload));
  }
  updateApplicantStatus(id: string, status: Applicant['status']): Observable<Applicant> {
    return this.call(this.api.put(`${BASE}/applicants/${encodeURIComponent(id)}/status`, { status }));
  }
  updateApplicant(id: string, payload: Partial<Omit<Applicant, 'id' | 'refNo' | 'status'>>): Observable<Applicant> {
    return this.call(this.api.put(`${BASE}/applicants/${encodeURIComponent(id)}`, payload));
  }
  deleteApplicant(id: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/applicants/${encodeURIComponent(id)}`));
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
  getEligibleForExam(examId: string): Observable<Applicant[]> {
    return this.call(this.api.get(`${BASE}/exams/${encodeURIComponent(examId)}/eligible`));
  }
  assignApplicantsToExam(examId: string, applicantIds: string[], room: string): Observable<AssignResult> {
    return this.call(this.api.post(`${BASE}/exams/${encodeURIComponent(examId)}/applicants`, { applicantIds, room }));
  }
  unassignApplicantFromExam(examId: string, applicantId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/exams/${encodeURIComponent(examId)}/applicants/${encodeURIComponent(applicantId)}`));
  }
  assignExamRoom(examId: string, attendeeIds: string[], room: string): Observable<number> {
    return this.call(this.api.put(`${BASE}/exams/${encodeURIComponent(examId)}/room`, { attendeeIds, room }));
  }
  getExamAttendees(examId: string): Observable<ExamAttendee[]> {
    return this.call(this.api.get(`${BASE}/exams/${encodeURIComponent(examId)}/attendees`));
  }
  saveExamResults(examId: string, incoming: ExamAttendee[]): Observable<boolean> {
    return this.call(this.api.put(`${BASE}/exams/${encodeURIComponent(examId)}/results`, { attendees: incoming }));
  }

  /* ── Scholars ── */
  getScholars(filters?: ScholarFilters): Observable<Scholar[]> {
    return this.call(this.api.get(`${BASE}/scholars`, this.qs(filters)));
  }
  getScholarDetail(id: string): Observable<Scholar> {
    return this.call(this.api.get(`${BASE}/scholars/${encodeURIComponent(id)}`));
  }
  disqualifyScholar(id: string, reason: string): Observable<Scholar> {
    return this.call(this.api.put(`${BASE}/scholars/${encodeURIComponent(id)}/disqualify`, { reason }));
  }
  reinstateScholar(id: string): Observable<Scholar> {
    return this.call(this.api.put(`${BASE}/scholars/${encodeURIComponent(id)}/reinstate`, {}));
  }

  /**
   * Where a stored document opens from. Today the screens only keep file names, so this builds a link
   * from the name; swap it for the real file link once uploads exist. Every document link uses it.
   */
  documentUrl(fileName: string): string {
    return this.files.urlFor(fileName) ?? `${environment.apiBaseUrl}/documents/${encodeURIComponent(fileName)}`;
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
  getEligibleScholarsForPayout(payoutId: string): Observable<Scholar[]> {
    return this.call(this.api.get(`${BASE}/payouts/${encodeURIComponent(payoutId)}/eligible`));
  }
  assignScholarsToPayout(payoutId: string, scholarIds: string[]): Observable<AssignResult> {
    return this.call(this.api.post(`${BASE}/payouts/${encodeURIComponent(payoutId)}/scholars`, { scholarIds }));
  }
  unassignScholarFromPayout(payoutId: string, scholarId: string): Observable<boolean> {
    return this.call(this.api.delete(`${BASE}/payouts/${encodeURIComponent(payoutId)}/scholars/${encodeURIComponent(scholarId)}`));
  }
  getPayoutClaims(payoutId: string): Observable<PayoutClaim[]> {
    return this.call(this.api.get(`${BASE}/payouts/${encodeURIComponent(payoutId)}/claims`));
  }
  savePayoutClaims(payoutId: string, incoming: PayoutClaim[]): Observable<boolean> {
    return this.call(this.api.put(`${BASE}/payouts/${encodeURIComponent(payoutId)}/claims`, { claims: incoming }));
  }

  /* ── Dashboard ── */
  getDashboardStats(): Observable<DashboardStats> {
    return this.call(this.api.get(`${BASE}/dashboard`));
  }
}
