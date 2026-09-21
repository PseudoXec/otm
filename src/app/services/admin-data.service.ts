import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { delay } from 'rxjs/operators';
import {
  Applicant,
  DashboardStats,
  ExamAttendee,
  ExamBatch,
  ExamSchedule,
  PayoutBatch,
  PayoutClaim,
  PayoutSchedule,
  Scholar
} from '../models/scholarship.models';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AdminDataService {
  // In-memory mock data stores simulating a database

  // TODO(backend): replace with GET /api/v1/admin/dashboard-stats (see BACKEND_NOTES.md §4.1)
  // Model: DashboardStats
  private dashboardStats: DashboardStats = {
    totalApplicants: 0,
    totalActiveScholars: 0,
    examPassRates: 0,
    needsAction: {
      applicationsAwaitingReview: 0,
      enrollmentDocsPending: 0,
      scholarsFlagged: 0,
      payoutsOnHold: 0
    },
    barangayDistribution: [],
    upcomingExams: []
  };

  // TODO(backend): replace with GET /api/v1/applicants (see BACKEND_NOTES.md §4.2)
  // Model: Applicant[]
  private applicants: Applicant[] = [];

  // TODO(backend): replace with GET /api/v1/exams (see BACKEND_NOTES.md §4.6)
  // Model: ExamSchedule[]
  private examSchedules: ExamSchedule[] = [];

  // TODO(backend): replace with GET /api/v1/exams/:examId/batches (see BACKEND_NOTES.md §4.6)
  // Model: Record<string, ExamBatch[]>
  private examBatches: Record<string, ExamBatch[]> = {};

  // TODO(backend): replace with GET /api/v1/exams/batches/:batchId/attendees (see BACKEND_NOTES.md §4.6)
  // Model: Record<string, ExamAttendee[]>
  private examAttendees: Record<string, ExamAttendee[]> = {};

  // TODO(backend): replace with GET /api/v1/scholars (see BACKEND_NOTES.md §4.7)
  // Model: Scholar[]
  private scholars: Scholar[] = [];

  // TODO(backend): replace with GET /api/v1/payouts (see BACKEND_NOTES.md §4.8)
  // Model: PayoutSchedule[]
  private payoutSchedules: PayoutSchedule[] = [];

  // TODO(backend): replace with GET /api/v1/payouts/:payoutId/batches (see BACKEND_NOTES.md §4.8)
  // Model: Record<string, PayoutBatch[]>
  private payoutBatches: Record<string, PayoutBatch[]> = {};

  // TODO(backend): replace with GET /api/v1/payouts/batches/:batchId/claims (see BACKEND_NOTES.md §4.8)
  // Model: Record<string, PayoutClaim[]>
  private payoutClaims: Record<string, PayoutClaim[]> = {};

  constructor() {}

  /**
   * Fetch primary dashboard metrics and aggregations
   */
  // TODO(backend): GET /api/v1/admin/dashboard-stats
  // Request: QueryParams { academicYear?: string, semester?: string }
  // Response: { totalApplicants: number, totalActiveScholars: number, examPassRates: number, needsAction: object, barangayDistribution: array, upcomingExams: array }
  // Validation needed: ensure user role is 'admin', validate date filters
  getDashboardStats(): Observable<DashboardStats> {
    return of(this.dashboardStats).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch applicants list with optional query filters
   */
  // TODO(backend): GET /api/v1/applicants
  // Request: QueryParams { barangay?: string, status?: string, search?: string, page?: number, limit?: number }
  // Response: { data: Applicant[], totalCount: number, page: number, totalPages: number }
  // Validation needed: sanitize search strings, validate enum values for status and barangay
  getApplicants(filters?: { barangay?: string; status?: string; search?: string }): Observable<Applicant[]> {
    let result = [...this.applicants];

    if (filters?.barangay && filters.barangay !== 'All Barangay') {
      result = result.filter((a) => a.barangay.toLowerCase() === filters.barangay?.toLowerCase());
    }

    if (filters?.status && filters.status !== 'All Status') {
      result = result.filter((a) => a.status.toLowerCase() === filters.status?.toLowerCase());
    }

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.refNo.toLowerCase().includes(q) ||
          a.school.toLowerCase().includes(q)
      );
    }

    return of(result).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Submit new applicant application
   */
  // TODO(backend): POST /api/v1/applicants
  // Request: { name: string, school: string, course: string, yearLevel: string, barangay: string, contactNumber: string, email: string, documents: object, status?: string }
  // Response: { id: string, refNo: string, applicant: Applicant }
  // Validation needed: required fields, unique email/phone check, file uploads verification (max 5MB, PDF/JPEG)
  createApplicant(payload: Omit<Applicant, 'id' | 'refNo'>): Observable<Applicant> {
    const newRefNo = `APP-00${this.applicants.length + 126}`;
    const newApplicant: Applicant = {
      ...payload,
      id: `app-gen-${Date.now()}`,
      refNo: newRefNo
    };

    this.applicants.unshift(newApplicant);
    this.dashboardStats.totalApplicants++;
    if (newApplicant.status === 'Pending Review') {
      this.dashboardStats.needsAction.applicationsAwaitingReview++;
    }

    return of(newApplicant).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Update applicant review status (e.g. Eligible for Exam or Rejected)
   */
  // TODO(backend): PATCH /api/v1/applicants/:id/status
  // Request: { status: 'Pending Review' | 'Eligible for Examination' | 'Rejected', notes?: string }
  // Response: { success: boolean, applicant: Applicant }
  // Validation needed: check current status transition rules, trigger automated applicant notification email/SMS
  updateApplicantStatus(id: string, status: Applicant['status']): Observable<Applicant> {
    const item = this.applicants.find((a) => a.id === id);
    if (!item) {
      return throwError(() => new Error(`Applicant ${id} not found`));
    }

    item.status = status;
    return of(item).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete an applicant submission
   */
  // TODO(backend): DELETE /api/v1/applicants/:id
  // Request: Headers { Authorization: 'Bearer <token>' }
  // Response: { success: boolean, message: string }
  // Validation needed: restrict to 'admin' role only, write audit log entry, soft-delete record
  deleteApplicant(id: string): Observable<boolean> {
    const initialLen = this.applicants.length;
    this.applicants = this.applicants.filter((a) => a.id !== id);
    return of(this.applicants.length < initialLen).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Update applicant basic info fields (name, school, course, contacts, docs)
   */
  // TODO(backend): PUT /api/v1/applicants/:id
  // Request: Partial<Applicant> payload (name, school, course, yearLevel, barangay, contactNumber, email, documents)
  // Response: { success: boolean, applicant: Applicant }
  // Validation needed: same as create — unique email/phone, required fields
  updateApplicant(id: string, payload: Partial<Omit<Applicant, 'id' | 'refNo' | 'status'>>): Observable<Applicant> {
    const item = this.applicants.find((a) => a.id === id);
    if (!item) {
      return throwError(() => new Error(`Applicant ${id} not found`));
    }
    Object.assign(item, payload);
    return of(item).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch exam management schedules
   */
  // TODO(backend): GET /api/v1/exams
  // Request: QueryParams { academicYear?: string, status?: string }
  // Response: { data: ExamSchedule[] }
  // Validation needed: check permissions
  getExamSchedules(): Observable<ExamSchedule[]> {
    return of(this.examSchedules).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Schedule a new qualifying exam
   */
  // TODO(backend): POST /api/v1/exams
  // Request: { examName: string, dateScheduled: string, venue: string, passingScore: number }
  // Response: { id: string, exam: ExamSchedule }
  // Validation needed: exam date cannot be in the past, passing score between 50 and 100
  createExamSchedule(payload: { examName: string; dateScheduled: string; venue: string; passingScore: number }): Observable<ExamSchedule> {
    const newExam: ExamSchedule = {
      id: `exam-${Date.now()}`,
      examName: payload.examName,
      dateScheduled: payload.dateScheduled,
      venue: payload.venue,
      passingScore: payload.passingScore,
      batchesCount: 1,
      assignedApplicants: 0,
      presentAttendance: 0,
      resultsStatus: 'Pending',
      status: 'Upcoming'
    };

    this.examSchedules.unshift(newExam);
    return of(newExam).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch batches for a given exam
   */
  // TODO(backend): GET /api/v1/exams/:examId/batches
  // Request: PathParam examId
  // Response: { batches: ExamBatch[] }
  // Validation needed: check exam exists
  getExamBatches(examId: string): Observable<ExamBatch[]> {
    const batches = this.examBatches[examId] || [];
    return of(batches).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch attendance & results list for an exam batch
   */
  // TODO(backend): GET /api/v1/exams/batches/:batchId/attendees
  // Request: PathParam batchId
  // Response: { attendees: ExamAttendee[] }
  // Validation needed: check batch exists
  getExamAttendees(batchId: string): Observable<ExamAttendee[]> {
    const list = this.examAttendees[batchId] || [];
    return of(list).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Record attendance and test results for batch applicants
   */
  // TODO(backend): PUT /api/v1/exams/batches/:batchId/results
  // Request: { attendees: Array<{ applicantId: string, score: number, status: 'Present' | 'Absent', remarks: 'Passed' | 'Failed' }> }
  // Response: { success: boolean, updatedCount: number }
  // Validation needed: validate score range, automatically promote 'Passed' candidates to Scholar status
  saveExamResults(batchId: string, attendees: ExamAttendee[]): Observable<boolean> {
    this.examAttendees[batchId] = attendees;
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Create a new batch under an exam, with optional assigned applicant IDs
   */
  // TODO(backend): POST /api/v1/exams/:examId/batches
  // Request: { batchName: string, dateScheduled: string, timeOfExam: string, venue: string, applicantIds?: string[] }
  // Response: { id: string, batch: ExamBatch }
  // Validation needed: exam must exist and be 'Upcoming', no duplicate batch names
  createExamBatch(
    examId: string,
    payload: { batchName: string; dateScheduled: string; timeOfExam: string; venue: string },
    assignedApplicantIds: string[] = []
  ): Observable<ExamBatch> {
    if (!this.examBatches[examId]) this.examBatches[examId] = [];
    const newBatch: ExamBatch = {
      id: `batch-${examId}-${Date.now()}`,
      examId,
      batchName: payload.batchName,
      dateScheduled: payload.dateScheduled,
      timeOfExam: payload.timeOfExam,
      venue: payload.venue,
      assignedCount: assignedApplicantIds.length,
      presentCount: 0,
      status: 'Assigned'
    };
    this.examBatches[examId].push(newBatch);
    // Update parent exam's batchesCount and assignedApplicants
    const exam = this.examSchedules.find((e) => e.id === examId);
    if (exam) {
      exam.batchesCount = this.examBatches[examId].length;
      exam.assignedApplicants += assignedApplicantIds.length;
    }
    return of(newBatch).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete an exam schedule
   */
  // TODO(backend): DELETE /api/v1/exams/:examId
  // Request: Headers { Authorization: 'Bearer <token>' }
  // Response: { success: boolean }
  // Validation needed: admin only, cascade-delete batches, write audit log
  deleteExamSchedule(examId: string): Observable<boolean> {
    this.examSchedules = this.examSchedules.filter((e) => e.id !== examId);
    delete this.examBatches[examId];
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete a single exam batch
   */
  // TODO(backend): DELETE /api/v1/exams/batches/:batchId
  // Request: Headers { Authorization: 'Bearer <token>' }
  // Response: { success: boolean }
  // Validation needed: cascade-delete attendee records
  deleteExamBatch(examId: string, batchId: string): Observable<boolean> {
    if (this.examBatches[examId]) {
      this.examBatches[examId] = this.examBatches[examId].filter((b) => b.id !== batchId);
    }
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch scholars directory
   */
  // TODO(backend): GET /api/v1/scholars
  // Request: QueryParams { barangay?: string, status?: string, search?: string }
  // Response: { data: Scholar[], totalCount: number }
  // Validation needed: permissions check
  getScholars(filters?: { barangay?: string; status?: string; search?: string }): Observable<Scholar[]> {
    let result = [...this.scholars];

    if (filters?.barangay && filters.barangay !== 'All Barangay') {
      result = result.filter((s) => s.barangay.toLowerCase() === filters.barangay?.toLowerCase());
    }

    if (filters?.status && filters.status !== 'All Status') {
      result = result.filter((s) => s.status.toLowerCase() === filters.status?.toLowerCase());
    }

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter((s) => s.name.toLowerCase().includes(q) || s.school.toLowerCase().includes(q));
    }

    return of(result).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch detailed scholar profile with timeline and compliance history
   */
  // TODO(backend): GET /api/v1/scholars/:id
  // Request: PathParam id
  // Response: { scholar: Scholar }
  // Validation needed: check scholar exists, format complete grade transcripts
  getScholarDetail(id: string): Observable<Scholar> {
    const scholar = this.scholars.find((s) => s.id === id);
    if (!scholar) {
      return of({} as Scholar).pipe(delay(environment.mockDelayMs));
    }
    return of(scholar).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch payout cycles
   */
  // TODO(backend): GET /api/v1/payouts
  // Request: QueryParams { status?: string, academicYear?: string }
  // Response: { data: PayoutSchedule[] }
  // Validation needed: admin role
  getPayoutSchedules(): Observable<PayoutSchedule[]> {
    return of(this.payoutSchedules).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Schedule a new semester fund payout release
   */
  // TODO(backend): POST /api/v1/payouts
  // Request: { payoutName: string, dateStarted: string, venue: string }
  // Response: { id: string, payout: PayoutSchedule }
  // Validation needed: verify municipal budget allotment, validate schedule dates
  createPayoutSchedule(payload: { payoutName: string; dateStarted: string; venue: string }): Observable<PayoutSchedule> {
    const newPayout: PayoutSchedule = {
      id: `payout-${Date.now()}`,
      payoutName: payload.payoutName,
      dateStarted: payload.dateStarted,
      venue: payload.venue,
      noOfBatches: 1,
      assignedCount: 0,
      claimedCount: 0,
      status: 'Pending'
    };

    this.payoutSchedules.unshift(newPayout);
    return of(newPayout).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch batches under a payout schedule
   */
  // TODO(backend): GET /api/v1/payouts/:payoutId/batches
  // Request: PathParam payoutId
  // Response: { batches: PayoutBatch[] }
  // Validation needed: check payoutId exists
  getPayoutBatches(payoutId: string): Observable<PayoutBatch[]> {
    const batches = this.payoutBatches[payoutId] || [];
    return of(batches).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch claims list for a specific payout batch
   */
  // TODO(backend): GET /api/v1/payouts/batches/:batchId/claims
  // Request: PathParam batchId
  // Response: { claims: PayoutClaim[] }
  // Validation needed: check batchId exists
  getPayoutClaims(batchId: string): Observable<PayoutClaim[]> {
    const claims = this.payoutClaims[batchId] || [];
    return of(claims).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Verify scholar eligibility before releasing funds
   */
  // TODO(backend): POST /api/v1/payouts/claims/:claimId/verify-eligibility
  // Request: { reportOfGradePassed: boolean, corVerified: boolean, notes?: string }
  // Response: { claim: PayoutClaim, eligible: boolean }
  // Validation needed: enforce municipal scholarship policy (both grade report >= 85% and active COR required)
  verifyPayoutEligibility(claimId: string, reportOfGradePassed: boolean, corVerified: boolean): Observable<PayoutClaim> {
    const allClaims = Object.values(this.payoutClaims).flat();
    const claim = allClaims.find((c) => c.id === claimId);
    if (!claim) {
      return throwError(() => new Error(`Claim ${claimId} not found`));
    }

    claim.reportOfGradePassed = reportOfGradePassed;
    claim.corVerified = corVerified;
    claim.eligibilityStatus = reportOfGradePassed && corVerified ? 'Eligible' : 'Not Eligible';

    return of(claim).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Mark fund release as Claimed by scholar at venue
   */
  // TODO(backend): POST /api/v1/payouts/claims/:claimId/disburse
  // Request: { verifiedByStaffId: string, claimMethod: 'Cash' | 'GCash' | 'Cheque', signatureProofUrl?: string }
  // Response: { claim: PayoutClaim, receiptNumber: string, disbursedAt: string }
  // Validation needed: claim must be in 'Eligible' status, scholar must present valid government/school ID
  markPayoutClaimed(claimId: string): Observable<PayoutClaim> {
    const allClaims = Object.values(this.payoutClaims).flat();
    const claim = allClaims.find((c) => c.id === claimId);
    if (!claim) {
      return throwError(() => new Error(`Claim ${claimId} not found`));
    }

    claim.claimStatus = 'Claimed';
    return of(claim).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete a payout schedule
   */
  deletePayoutSchedule(payoutId: string): Observable<boolean> {
    this.payoutSchedules = this.payoutSchedules.filter((p) => p.id !== payoutId);
    delete this.payoutBatches[payoutId];
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Create a new batch under a payout
   */
  createPayoutBatch(
    payoutId: string,
    payload: { batchName: string; dateScheduled: string; timeOfPayout: string; venue: string },
    assignedScholarIds: string[] = []
  ): Observable<PayoutBatch> {
    if (!this.payoutBatches[payoutId]) this.payoutBatches[payoutId] = [];
    const newBatch: PayoutBatch = {
      id: `pbatch-${payoutId}-${Date.now()}`,
      payoutId,
      batchName: payload.batchName,
      dateScheduled: payload.dateScheduled,
      timeOfPayout: payload.timeOfPayout,
      venue: payload.venue,
      assignedCount: assignedScholarIds.length || 50,
      claimedCount: 0,
      status: 'Incomplete'
    };
    this.payoutBatches[payoutId].push(newBatch);

    const payout = this.payoutSchedules.find((p) => p.id === payoutId);
    if (payout) {
      payout.noOfBatches = this.payoutBatches[payoutId].length;
      payout.assignedCount += newBatch.assignedCount;
    }
    return of(newBatch).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete a batch under a payout
   */
  deletePayoutBatch(payoutId: string, batchId: string): Observable<boolean> {
    if (this.payoutBatches[payoutId]) {
      this.payoutBatches[payoutId] = this.payoutBatches[payoutId].filter((b) => b.id !== batchId);
      const payout = this.payoutSchedules.find((p) => p.id === payoutId);
      if (payout) {
        payout.noOfBatches = this.payoutBatches[payoutId].length;
      }
    }
    delete this.payoutClaims[batchId];
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Save and update claims for a batch
   */
  savePayoutBatchClaims(batchId: string, claims: PayoutClaim[]): Observable<boolean> {
    this.payoutClaims[batchId] = claims;
    return of(true).pipe(delay(environment.mockDelayMs));
  }
}
