import {
  Applicant,
  ApplicantBatch,
  DashboardStats,
  ExamAttendee,
  ExamBatch,
  ExamSchedule,
  PayoutBatch,
  PayoutClaim,
  PayoutSchedule,
  Scholar,
  ScholarTimelineEntry,
  ApplicantFilters,
  ScholarFilters
} from '../models/scholarship.models';

/**
 * The scholarship backend, in memory. Used ONLY by the mock layer (see scholarship.mock.ts) until the
 * real API exists. The whole scholarship chain lives here so every screen sees the same data:
 *   Application batch -> applicants -> exam batches (who sits which exam)
 *   -> results (score vs passing score) -> scholars -> payout batches -> claims.
 * It validates like a real API would: problems are thrown as `Error` with a readable message.
 * Delete this file when the real backend is connected.
 */

interface ExamBatchRaw { id: string; examId: string; batchName: string; dateScheduled: string; timeOfExam: string; venue: string; completed: boolean; }
interface PayoutBatchRaw { id: string; payoutId: string; batchName: string; dateScheduled: string; timeOfPayout: string; venue: string; }
interface ApplicantBatchRaw { id: string; name: string; createdAt: string; }
interface ExamRaw { id: string; examName: string; dateScheduled: string; venue: string; passingScore: number; }
interface PayoutRaw { id: string; payoutName: string; dateStarted: string; venue: string; }

const PAYOUT_AMOUNT = 6000;
const PALETTE = ['#0f766e', '#14b8a6', '#f59e0b', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#84cc16', '#06b6d4', '#f97316'];

import { FieldErrors } from '../models/api.models';
import { EMAIL_RE, SCHOLAR_LIMITS as L, isValidPhone } from '../models/validation';

/** A validation failure tied to specific form fields. The mock server answers it as a 400 with `fieldErrors`. */
export class FieldValidationError extends Error {
  /** One wrong field: its own message (so a plain toast still says what is wrong). Several: a general one. */
  constructor(readonly fieldErrors: FieldErrors, message?: string) {
    const all = Object.values(fieldErrors).flat();
    super(message ?? (all.length === 1 ? all[0] : 'Please check the highlighted fields.'));
  }
}

export class ScholarshipEngine {
  /* ── Field validation: problems are collected per field so a form can show each next to its input ── */
  private text(e: FieldErrors, key: string, value: unknown, label: string, max: number): string {
    const v = typeof value === 'string' ? value.trim() : '';
    if (!v) e[key] = [`${label} is required.`];
    else if (v.length > max) e[key] = [`Keep this under ${max} characters.`];
    return v;
  }
  private check(e: FieldErrors): void {
    if (Object.keys(e).length) throw new FieldValidationError(e);
  }
  private same(a: string, b: string): boolean {
    return a.trim().toLowerCase() === b.trim().toLowerCase();
  }

  private applicantBatches: ApplicantBatchRaw[] = [];
  private applicants: Applicant[] = [];
  private exams: ExamRaw[] = [];
  private examBatches: ExamBatchRaw[] = [];
  private attendees: ExamAttendee[] = [];
  private scholars: Scholar[] = [];
  private payouts: PayoutRaw[] = [];
  private payoutBatches: PayoutBatchRaw[] = [];
  private claims: PayoutClaim[] = [];

  private idSeq = 0;
  private refSeq = 0;

  // ───────────────────────────── helpers ─────────────────────────────
  private uid(prefix: string): string { return `${prefix}-${Date.now()}-${++this.idSeq}`; }

  /** Runs `fn` and returns a defensive copy, like a real response. Errors thrown inside become 400 / 404 responses. */
  private run<T>(fn: () => T): T {
    return structuredClone(fn());
  }

  private label(d: Date): string {
    return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  }
  private parseLabel(s: string): Date | null {
    const d = new Date((s || '').replace(/Sept\./i, 'Sep').replace(/\./g, ''));
    return isNaN(d.getTime()) ? null : d;
  }
  private batchName(id?: string): string { return this.applicantBatches.find((b) => b.id === id)?.name ?? ''; }
  private withBatch(a: Applicant): Applicant { return { ...a, batchName: this.batchName(a.batchId) }; }
  private examOfBatch(batchId: string): ExamRaw | undefined {
    const b = this.examBatches.find((x) => x.id === batchId);
    return b ? this.exams.find((e) => e.id === b.examId) : undefined;
  }

  // ─────────────────────── application batches ───────────────────────
  getApplicantBatches(): ApplicantBatch[] {
    return this.run(() =>
      this.applicantBatches.map((b) => {
        const list = this.applicants.filter((a) => a.batchId === b.id);
        return {
          id: b.id,
          name: b.name,
          createdAt: b.createdAt,
          applicantCount: list.length,
          pendingCount: list.filter((a) => a.status === 'Pending Review').length,
          eligibleCount: list.filter((a) => a.status === 'Eligible for Examination').length,
          rejectedCount: list.filter((a) => a.status === 'Rejected').length,
          readyToApproveCount: list.filter((a) => a.status === 'Pending Review' && a.documentsStatus === 'Complete').length
        };
      })
    );
  }

  createApplicantBatch(name?: string): ApplicantBatch {
    return this.run(() => {
      const clean = (name ?? '').trim() || `Batch ${this.applicantBatches.length + 1}`;
      if (clean.length > L.batchName) this.check({ name: [`Keep this under ${L.batchName} characters.`] });
      if (this.applicantBatches.some((b) => this.same(b.name, clean))) {
        this.check({ name: [`A batch named "${clean}" already exists.`] });
      }
      const raw: ApplicantBatchRaw = { id: this.uid('abatch'), name: clean, createdAt: this.label(new Date()) };
      this.applicantBatches.push(raw);
      return { ...raw, applicantCount: 0, pendingCount: 0, eligibleCount: 0, rejectedCount: 0, readyToApproveCount: 0 };
    });
  }

  renameApplicantBatch(id: string, name: string): ApplicantBatch {
    return this.run(() => {
      const b = this.applicantBatches.find((x) => x.id === id);
      if (!b) throw new Error('Batch not found.');
      const clean = name.trim();
      if (!clean) this.check({ name: ['Please enter a batch name.'] });
      if (clean.length > L.batchName) this.check({ name: [`Keep this under ${L.batchName} characters.`] });
      if (this.applicantBatches.some((x) => x.id !== id && this.same(x.name, clean))) {
        this.check({ name: [`A batch named "${clean}" already exists.`] });
      }
      b.name = clean;
      return { ...b, applicantCount: 0, pendingCount: 0, eligibleCount: 0, rejectedCount: 0, readyToApproveCount: 0 };
    });
  }

  deleteApplicantBatch(id: string): boolean {
    return this.run(() => {
      const b = this.applicantBatches.find((x) => x.id === id);
      if (!b) throw new Error('Batch not found.');
      if (this.applicants.some((a) => a.batchId === id)) {
        throw new Error(`"${b.name}" still has applicants. Move or delete them first.`);
      }
      this.applicantBatches = this.applicantBatches.filter((x) => x.id !== id);
      return true;
    });
  }

  // ───────────────────────────── applicants ─────────────────────────────
  getApplicants(filters?: ApplicantFilters): Applicant[] {
    return this.run(() => {
      let result = [...this.applicants];
      if (filters?.batchId) result = result.filter((a) => a.batchId === filters.batchId);
      if (filters?.barangay && filters.barangay !== 'All Barangay') {
        result = result.filter((a) => a.barangay.toLowerCase() === filters.barangay!.toLowerCase());
      }
      if (filters?.status && filters.status !== 'All Status') {
        result = result.filter((a) => a.status.toLowerCase() === filters.status!.toLowerCase());
      }
      if (filters?.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        result = result.filter((a) => a.name.toLowerCase().includes(q) || a.refNo.toLowerCase().includes(q) || a.school.toLowerCase().includes(q));
      }
      return result.map((a) => this.withBatch(a));
    });
  }

  createApplicant(payload: Omit<Applicant, 'id' | 'refNo' | 'batchName' | 'examResult' | 'scholarId'>): Applicant {
    return this.run(() => {
      const e: FieldErrors = {};
      if (!this.applicantBatches.some((b) => b.id === payload.batchId)) e['batchId'] = ['Please choose a batch for this applicant.'];
      this.text(e, 'name', payload.name, 'Name', L.applicantName);
      this.text(e, 'school', payload.school, 'School', L.school);
      this.text(e, 'course', payload.course, 'Course', L.course);
      if (!payload.barangay) e['barangay'] = ['Please choose a barangay.'];
      const phone = this.text(e, 'contactNumber', payload.contactNumber, 'Contact number', L.phone);
      if (phone && !e['contactNumber'] && !isValidPhone(phone)) e['contactNumber'] = ['Enter a valid mobile number, e.g. 09171234567.'];
      const email = this.text(e, 'email', payload.email, 'Email', L.email);
      if (email && !e['email']) {
        if (!EMAIL_RE.test(email)) e['email'] = ['Enter a valid email address.'];
        else if (this.applicants.some((a) => this.same(a.email, email))) e['email'] = ['An applicant with this email already exists.'];
      }
      if (!payload.dateApplied) e['dateApplied'] = ['Date applied is required.'];
      this.check(e);
      const applicant: Applicant = { ...payload, id: this.uid('app'), refNo: `APP-${String(++this.refSeq).padStart(4, '0')}` };
      this.applicants.unshift(applicant);
      return this.withBatch(applicant);
    });
  }

  updateApplicantStatus(id: string, status: Applicant['status']): Applicant {
    return this.run(() => {
      const item = this.findApplicant(id);
      this.assertNotLocked(item, 'change the status of');
      item.status = status;
      return this.withBatch(item);
    });
  }

  /** Approves every Pending Review applicant of a batch whose documents are complete. */
  approveCompleteInBatch(batchId: string): number {
    return this.run(() => {
      let n = 0;
      for (const a of this.applicants) {
        if (a.batchId === batchId && a.status === 'Pending Review' && a.documentsStatus === 'Complete') {
          a.status = 'Eligible for Examination';
          n++;
        }
      }
      return n;
    });
  }

  updateApplicant(id: string, payload: Partial<Omit<Applicant, 'id' | 'refNo' | 'status'>>): Applicant {
    return this.run(() => {
      const item = this.findApplicant(id);
      const e: FieldErrors = {};
      if (payload.batchId && payload.batchId !== item.batchId && !this.applicantBatches.some((b) => b.id === payload.batchId)) {
        e['batchId'] = ['That batch no longer exists.'];
      }
      if (payload.name !== undefined) this.text(e, 'name', payload.name, 'Name', L.applicantName);
      if (payload.school !== undefined) this.text(e, 'school', payload.school, 'School', L.school);
      if (payload.course !== undefined) this.text(e, 'course', payload.course, 'Course', L.course);
      if (payload.contactNumber !== undefined) {
        const phone = this.text(e, 'contactNumber', payload.contactNumber, 'Contact number', L.phone);
        if (phone && !e['contactNumber'] && !isValidPhone(phone)) e['contactNumber'] = ['Enter a valid mobile number, e.g. 09171234567.'];
      }
      if (payload.email !== undefined) {
        const email = this.text(e, 'email', payload.email, 'Email', L.email);
        if (email && !e['email']) {
          if (!EMAIL_RE.test(email)) e['email'] = ['Enter a valid email address.'];
          else if (this.applicants.some((a) => a.id !== id && this.same(a.email, email))) e['email'] = ['An applicant with this email already exists.'];
        }
      }
      this.check(e);
      Object.assign(item, payload);
      return this.withBatch(item);
    });
  }

  deleteApplicant(id: string): boolean {
    return this.run(() => {
      const item = this.findApplicant(id);
      this.assertNotLocked(item, 'delete');
      this.applicants = this.applicants.filter((a) => a.id !== id);
      return true;
    });
  }

  private findApplicant(id: string): Applicant {
    const a = this.applicants.find((x) => x.id === id);
    if (!a) throw new Error('Applicant not found.');
    return a;
  }
  private assertNotLocked(a: Applicant, verb: string): void {
    if (a.scholarId) throw new Error(`Can't ${verb} ${a.name}: already a scholar.`);
    if (this.attendees.some((t) => t.applicantId === a.id)) {
      throw new Error(`Can't ${verb} ${a.name}: assigned to an exam batch. Remove them from the exam first.`);
    }
  }

  // ───────────────────────────── exams ─────────────────────────────
  private examView(e: ExamRaw): ExamSchedule {
    const batches = this.examBatches.filter((b) => b.examId === e.id);
    const ids = new Set(batches.map((b) => b.id));
    const att = this.attendees.filter((a) => ids.has(a.batchId));
    const done = batches.filter((b) => b.completed).length;
    return {
      id: e.id,
      examName: e.examName,
      dateScheduled: e.dateScheduled,
      venue: e.venue,
      passingScore: e.passingScore,
      batchesCount: batches.length,
      assignedApplicants: att.length,
      presentAttendance: att.filter((a) => a.status === 'Present').length,
      passedCount: att.filter((a) => a.remarks === 'Passed').length,
      failedCount: att.filter((a) => a.remarks === 'Failed').length,
      resultsStatus: done === 0 ? 'Pending' : done === batches.length ? 'Completed' : 'Uploaded',
      status: batches.length > 0 && done === batches.length ? 'Completed' : done > 0 ? 'In Progress' : 'Upcoming'
    };
  }
  private examBatchView(b: ExamBatchRaw): ExamBatch {
    const att = this.attendees.filter((a) => a.batchId === b.id);
    return {
      id: b.id,
      examId: b.examId,
      batchName: b.batchName,
      dateScheduled: b.dateScheduled,
      timeOfExam: b.timeOfExam,
      venue: b.venue,
      assignedCount: att.length,
      presentCount: att.filter((a) => a.status === 'Present').length,
      status: b.completed ? 'Completed' : 'Assigned'
    };
  }

  getExamSchedules(): ExamSchedule[] {
    return this.run(() => this.exams.map((e) => this.examView(e)).reverse());
  }

  /** Checks an exam form; returns the passing score as a number. */
  private validateExam(payload: { examName: string; dateScheduled: string; venue: string; passingScore: number }, selfId?: string): number {
    const e: FieldErrors = {};
    const name = this.text(e, 'examName', payload.examName, 'Exam name', L.examName);
    if (name && !e['examName'] && this.exams.some((x) => x.id !== selfId && this.same(x.examName, name))) e['examName'] = ['An exam with this name already exists.'];
    if (!payload.dateScheduled) e['dateScheduled'] = ['Exam date is required.'];
    this.text(e, 'venue', payload.venue, 'Venue', L.venue);
    const score = Number(payload.passingScore);
    if (!Number.isInteger(score) || score < 1 || score > 100) e['passingScore'] = ['Enter a whole number from 1 to 100.'];
    this.check(e);
    return score;
  }

  /** Checks an exam-batch or payout-batch form. `names` are the other batches under the same parent. */
  private validateBatch(payload: { batchName: string; dateScheduled: string; venue: string }, timeKey: 'timeOfExam' | 'timeOfPayout', time: string, names: string[]): void {
    const e: FieldErrors = {};
    const name = this.text(e, 'batchName', payload.batchName, 'Batch name', L.batchName);
    if (name && !e['batchName'] && names.some((n) => this.same(n, name))) e['batchName'] = ['A batch with this name already exists here.'];
    if (!payload.dateScheduled) e['dateScheduled'] = ['Date is required.'];
    if (!time) e[timeKey] = ['Time is required.'];
    this.text(e, 'venue', payload.venue, 'Venue', L.venue);
    this.check(e);
  }

  createExamSchedule(payload: { examName: string; dateScheduled: string; venue: string; passingScore: number }): ExamSchedule {
    return this.run(() => {
      const score = this.validateExam(payload);
      const raw: ExamRaw = { id: this.uid('exam'), examName: payload.examName.trim(), dateScheduled: payload.dateScheduled, venue: payload.venue.trim(), passingScore: score };
      this.exams.push(raw);
      return this.examView(raw);
    });
  }

  updateExamSchedule(examId: string, payload: { examName: string; dateScheduled: string; venue: string; passingScore: number }): ExamSchedule {
    return this.run(() => {
      const exam = this.exams.find((e) => e.id === examId);
      if (!exam) throw new Error('Exam not found.');
      const score = this.validateExam(payload, examId);
      if (score !== exam.passingScore && this.examBatches.some((b) => b.examId === examId && b.completed)) {
        const msg = 'This exam already has saved results, so its passing score can\'t be changed.';
        throw new FieldValidationError({ passingScore: [msg] }, msg);
      }
      Object.assign(exam, { examName: payload.examName.trim(), dateScheduled: payload.dateScheduled, venue: payload.venue.trim(), passingScore: score });
      return this.examView(exam);
    });
  }

  deleteExamSchedule(examId: string): boolean {
    return this.run(() => {
      const batches = this.examBatches.filter((b) => b.examId === examId);
      if (batches.some((b) => b.completed)) throw new Error('This exam already has saved results and can\'t be deleted.');
      const ids = new Set(batches.map((b) => b.id));
      this.attendees = this.attendees.filter((a) => !ids.has(a.batchId));
      this.examBatches = this.examBatches.filter((b) => b.examId !== examId);
      this.exams = this.exams.filter((e) => e.id !== examId);
      return true;
    });
  }

  getExamBatches(examId: string): ExamBatch[] {
    return this.run(() => this.examBatches.filter((b) => b.examId === examId).map((b) => this.examBatchView(b)));
  }

  createExamBatch(
    examId: string,
    payload: { batchName: string; dateScheduled: string; timeOfExam: string; venue: string },
    assignedApplicantIds: string[] = []
  ): ExamBatch {
    return this.run(() => {
      if (!this.exams.some((e) => e.id === examId)) throw new Error('Exam not found.');
      this.validateBatch(payload, 'timeOfExam', payload.timeOfExam, this.examBatches.filter((b) => b.examId === examId).map((b) => b.batchName));
      const raw: ExamBatchRaw = { id: this.uid('ebatch'), examId, ...payload, batchName: payload.batchName.trim(), completed: false };
      this.examBatches.push(raw);
      if (assignedApplicantIds.length) this.assignToExamBatch(raw, assignedApplicantIds);
      return this.examBatchView(raw);
    });
  }

  /** Applicants who can still be put into a batch of this exam. */
  getEligibleForExam(examId: string): Applicant[] {
    return this.run(() => this.eligibleFor(examId).map((a) => this.withBatch(a)));
  }
  private eligibleFor(examId: string): Applicant[] {
    const examBatchIds = new Set(this.examBatches.filter((b) => b.examId === examId).map((b) => b.id));
    const openBatchIds = new Set(this.examBatches.filter((b) => !b.completed).map((b) => b.id));
    const blocked = new Set(
      this.attendees.filter((t) => examBatchIds.has(t.batchId) || openBatchIds.has(t.batchId)).map((t) => t.applicantId)
    );
    return this.applicants.filter((a) => a.status === 'Eligible for Examination' && a.examResult !== 'Passed' && !blocked.has(a.id));
  }

  /** Adds applicants to an exam batch. Returns how many were added and how many were skipped. */
  assignApplicantsToExamBatch(batchId: string, applicantIds: string[]): { added: number; skipped: number } {
    return this.run(() => {
      const batch = this.examBatches.find((b) => b.id === batchId);
      if (!batch) throw new Error('Batch not found.');
      return this.assignToExamBatch(batch, applicantIds);
    });
  }
  private assignToExamBatch(batch: ExamBatchRaw, applicantIds: string[]): { added: number; skipped: number } {
    if (batch.completed) throw new Error('This batch already has saved results. Add a new batch instead.');
    const allowed = new Map(this.eligibleFor(batch.examId).map((a) => [a.id, a]));
    let added = 0;
    for (const id of new Set(applicantIds)) {
      const a = allowed.get(id);
      if (!a) continue;
      this.attendees.push({
        id: this.uid('att'),
        batchId: batch.id,
        applicantId: a.id,
        applicantName: a.name,
        applicantBatchName: this.batchName(a.batchId),
        school: a.school,
        barangay: a.barangay,
        status: 'Pending',
        remarks: 'Pending'
      });
      allowed.delete(id);
      added++;
    }
    return { added, skipped: new Set(applicantIds).size - added };
  }

  /** Takes one applicant back out of an exam batch (e.g. a misclick). They go back to the eligible list. */
  unassignApplicantFromExamBatch(batchId: string, applicantId: string): boolean {
    return this.run(() => {
      const batch = this.examBatches.find((b) => b.id === batchId);
      if (!batch) throw new Error('Batch not found.');
      const att = this.attendees.find((a) => a.batchId === batchId && a.applicantId === applicantId);
      if (!att) throw new Error('This applicant is not in the batch.');
      if (batch.completed || att.status !== 'Pending' || att.score !== undefined) {
        throw new Error(`${att.applicantName} already has results saved, so they can't be removed from this batch.`);
      }
      this.attendees = this.attendees.filter((a) => a.id !== att.id);
      return true;
    });
  }

  updateExamBatch(
    examId: string,
    batchId: string,
    payload: { batchName: string; dateScheduled: string; timeOfExam: string; venue: string }
  ): ExamBatch {
    return this.run(() => {
      const batch = this.examBatches.find((b) => b.id === batchId && b.examId === examId);
      if (!batch) throw new Error('Batch not found.');
      if (batch.completed) throw new Error('This batch already has saved results and can\'t be edited.');
      this.validateBatch(payload, 'timeOfExam', payload.timeOfExam, this.examBatches.filter((b) => b.examId === examId && b.id !== batchId).map((b) => b.batchName));
      Object.assign(batch, payload, { batchName: payload.batchName.trim() });
      return this.examBatchView(batch);
    });
  }

  deleteExamBatch(examId: string, batchId: string): boolean {
    return this.run(() => {
      const batch = this.examBatches.find((b) => b.id === batchId && b.examId === examId);
      if (!batch) throw new Error('Batch not found.');
      if (batch.completed) throw new Error('This batch already has saved results and can\'t be deleted.');
      this.attendees = this.attendees.filter((a) => a.batchId !== batchId);
      this.examBatches = this.examBatches.filter((b) => b.id !== batchId);
      return true;
    });
  }

  getExamAttendees(batchId: string): ExamAttendee[] {
    return this.run(() => this.attendees.filter((a) => a.batchId === batchId));
  }

  /**
   * Saves attendance and scores for a batch. Remarks come from the exam's passing score.
   * Applicants who passed become scholars automatically.
   */
  saveExamResults(batchId: string, incoming: ExamAttendee[]): boolean {
    return this.run(() => {
      const batch = this.examBatches.find((b) => b.id === batchId);
      const exam = this.examOfBatch(batchId);
      if (!batch || !exam) throw new Error('Batch not found.');

      const current = this.attendees.filter((a) => a.batchId === batchId);
      const next = current.map((existing) => {
        const sent = incoming.find((i) => i.id === existing.id) ?? existing;
        return this.normalizeAttendee({ ...existing, status: sent.status, score: sent.score }, exam.passingScore);
      });

      // A result can't be taken back once the scholar is already in a payout.
      for (const n of next) {
        const app = this.applicants.find((a) => a.id === n.applicantId);
        if (app?.scholarId && n.remarks !== 'Passed' && this.claims.some((c) => c.scholarId === app.scholarId)) {
          throw new Error(`${n.applicantName} is already in a payout, so this result can't be changed.`);
        }
      }

      this.attendees = this.attendees.filter((a) => a.batchId !== batchId).concat(next);
      for (const n of next) this.applyOutcome(n, exam);
      batch.completed = next.length > 0 && next.every((n) => n.status === 'Absent' || (n.status === 'Present' && n.score !== undefined));
      return true;
    });
  }

  private normalizeAttendee(a: ExamAttendee, passing: number): ExamAttendee {
    const status = a.status;
    let score = typeof a.score === 'number' && Number.isFinite(a.score) ? Math.min(100, Math.max(0, a.score)) : undefined;
    let remarks: ExamAttendee['remarks'] = 'Pending';
    if (status === 'Present' && score !== undefined) remarks = score >= passing ? 'Passed' : 'Failed';
    if (status !== 'Present') score = undefined;
    return { ...a, score, remarks };
  }

  private applyOutcome(att: ExamAttendee, exam: ExamRaw): void {
    const app = this.applicants.find((a) => a.id === att.applicantId);
    if (!app) return;
    if (att.remarks === 'Passed') {
      app.examResult = 'Passed';
      if (!app.scholarId) {
        const scholar = this.promote(app, exam, att.score);
        app.scholarId = scholar.id;
        this.scholars.unshift(scholar);
      }
      return;
    }
    // not passed (failed / absent / still pending): make sure there is no scholar from an earlier save
    if (app.scholarId) {
      this.scholars = this.scholars.filter((s) => s.id !== app.scholarId);
      app.scholarId = undefined;
    }
    app.examResult = att.remarks === 'Failed' ? 'Failed' : undefined;
  }

  private promote(app: Applicant, exam: ExamRaw, score?: number): Scholar {
    return {
      id: this.uid('sch'),
      applicantId: app.id,
      batchId: app.batchId,
      batchName: this.batchName(app.batchId),
      examName: exam.examName,
      examScore: score,
      name: app.name,
      school: app.school,
      course: app.course,
      yearLevel: '1st Year', // every applicant is an incoming first-year student
      barangay: app.barangay,
      dateStarted: this.label(new Date()),
      email: app.email,
      contactNumber: app.contactNumber,
      // The fields below are worked out in scholarView() every time a scholar is read.
      status: 'Active',
      gradeRequirement: 'Under Review',
      documentsComplied: { applicationRequirements: false, reportOfGrade: false, identificationCard: false, goodMoral: false, certificateOfIndigency: false },
      timeline: []
    };
  }

  // ───────────────────────────── scholars ─────────────────────────────
  private static readonly SEMESTERS = [
    '1st Year - 1st Sem', '1st Year - 2nd Sem', '2nd Year - 1st Sem', '2nd Year - 2nd Sem',
    '3rd Year - 1st Sem', '3rd Year - 2nd Sem', '4th Year - 1st Sem', '4th Year - 2nd Sem'
  ];
  private static readonly START_SEM: Record<string, number> = { '1st Year': 0, '2nd Year': 2, '3rd Year': 4, '4th Year': 6 };

  /** A scholar's claims in payout order (each payout = one semester). */
  private claimsOf(scholarId: string): { claim: PayoutClaim; payoutName: string }[] {
    return this.claims
      .filter((c) => c.scholarId === scholarId)
      .map((claim) => {
        const batch = this.payoutBatches.find((b) => b.id === claim.payoutBatchId);
        const idx = this.payouts.findIndex((p) => p.id === batch?.payoutId);
        return { claim, payoutName: this.payouts[idx]?.payoutName ?? '', idx };
      })
      .sort((a, b) => a.idx - b.idx);
  }

  /**
   * Everything about a scholar that must never be typed in by hand:
   * documents, grade requirement, status and the semester timeline come from the
   * application and the payout records.
   */
  private scholarView(base: Scholar): Scholar {
    const app = this.applicants.find((a) => a.id === base.applicantId);
    const rows = this.claimsOf(base.id);
    const latest = rows[rows.length - 1]?.claim;
    const start = ScholarshipEngine.START_SEM[base.yearLevel] ?? 0;
    const labels = ScholarshipEngine.SEMESTERS.slice(start);

    const appDocs = [
      { label: 'Report of Grade', ok: !!app?.documents.reportOfGrade, file: app?.documentFiles?.reportOfGrade },
      { label: 'Grade 12 I.D.', ok: !!app?.documents.grade12Id, file: app?.documentFiles?.grade12Id },
      { label: 'Good Moral Certificate', ok: !!app?.documents.goodMoral, file: app?.documentFiles?.goodMoral },
      { label: 'Certificate of Indigency', ok: !!app?.documents.indigency, file: app?.documentFiles?.indigency }
    ];
    const timeline: ScholarTimelineEntry[] = [
      {
        id: `${base.id}-app`,
        kind: 'application',
        label: 'Application',
        status: 'Passed',
        note: `Approved and passed ${base.examName ?? 'the exam'}${base.examScore !== undefined ? ` with a score of ${base.examScore}` : ''}.`,
        docs: appDocs
      }
    ];
    labels.forEach((label, i) => {
      const row = rows[i];
      if (!row) {
        timeline.push({ id: `${base.id}-s${i}`, kind: 'semester', label, status: 'Upcoming' });
        return;
      }
      const c = row.claim;
      timeline.push({
        id: `${base.id}-s${i}`,
        kind: 'semester',
        label,
        // A semester is Passed once both requirements are uploaded.
        status: c.reportOfGradeFile && c.corFile ? 'Passed' : 'Pending',
        docs: [
          { label: 'Report of Grade', ok: !!c.reportOfGradeFile, file: c.reportOfGradeFile },
          { label: 'COR', ok: !!c.corFile, file: c.corFile }
        ],
        payoutName: row.payoutName,
        payoutStatus: c.claimStatus === 'Claimed' ? 'Released' : c.claimStatus === 'On Hold' ? 'On Hold' : 'Pending'
      });
    });

    // No accept / reject step any more: the grade requirement is met once the latest report of grade is uploaded.
    const gradeRequirement: Scholar['gradeRequirement'] = latest?.reportOfGradeFile ? 'Passed' : 'Under Review';
    // Disqualified is the only status set by hand (disqualifyScholar / reinstateScholar).
    const status: Scholar['status'] =
      base.disqualification
        ? 'Disqualified'
        : rows.length >= labels.length && rows.every((r) => r.claim.claimStatus === 'Claimed')
          ? 'Completed'
          : 'Active';

    return {
      ...base,
      status,
      gradeRequirement,
      documentsComplied: {
        applicationRequirements: app?.documentsStatus === 'Complete',
        reportOfGrade: latest ? !!latest.reportOfGradeFile : !!app?.documents.reportOfGrade,
        identificationCard: !!app?.documents.grade12Id,
        goodMoral: !!app?.documents.goodMoral,
        certificateOfIndigency: !!app?.documents.indigency
      },
      timeline
    };
  }
  private scholarViews(): Scholar[] { return this.scholars.map((s) => this.scholarView(s)); }

  getScholars(filters?: ScholarFilters): Scholar[] {
    return this.run(() => {
      let result = this.scholarViews();
      if (filters?.batchId) result = result.filter((s) => s.batchId === filters.batchId);
      if (filters?.barangay && filters.barangay !== 'All Barangay') result = result.filter((s) => s.barangay.toLowerCase() === filters.barangay!.toLowerCase());
      if (filters?.status && filters.status !== 'All Status') result = result.filter((s) => s.status.toLowerCase() === filters.status!.toLowerCase());
      if (filters?.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        result = result.filter((s) => s.name.toLowerCase().includes(q) || s.school.toLowerCase().includes(q));
      }
      return result;
    });
  }

  getScholarDetail(id: string): Scholar {
    return this.run(() => {
      const s = this.scholars.find((x) => x.id === id);
      if (!s) throw new Error('Scholar not found.');
      return this.scholarView(s);
    });
  }

  /**
   * Tags a scholar as disqualified. A reason is required. Disqualified scholars can't be
   * assigned to new payouts (only Active scholars can) until they are reinstated.
   */
  disqualifyScholar(id: string, reason: string): Scholar {
    return this.run(() => {
      const s = this.scholars.find((x) => x.id === id);
      if (!s) throw new Error('Scholar not found.');
      if (!reason.trim()) this.check({ reason: ['Please enter the reason for disqualifying this scholar.'] });
      if (reason.trim().length > L.reason) this.check({ reason: [`Keep this under ${L.reason} characters.`] });
      const view = this.scholarView(s);
      if (view.status === 'Completed') throw new Error('This scholar already completed the scholarship, so they can\'t be disqualified.');
      s.disqualification = { reason: reason.trim(), date: this.label(new Date()) };
      return this.scholarView(s);
    });
  }

  /** Removes the disqualification tag; the scholar goes back to Active (or Completed). */
  reinstateScholar(id: string): Scholar {
    return this.run(() => {
      const s = this.scholars.find((x) => x.id === id);
      if (!s) throw new Error('Scholar not found.');
      if (!s.disqualification) throw new Error('This scholar is not disqualified.');
      s.disqualification = undefined;
      return this.scholarView(s);
    });
  }

  // ───────────────────────────── payouts ─────────────────────────────
  /** Payout claims that count: scholars tagged as disqualified are hidden from every payout screen and total. */
  private activeClaims(): PayoutClaim[] {
    const out = new Set(this.scholars.filter((x) => x.disqualification).map((x) => x.id));
    return this.claims.filter((c) => !out.has(c.scholarId));
  }

  private payoutView(p: PayoutRaw): PayoutSchedule {
    const batchIds = new Set(this.payoutBatches.filter((b) => b.payoutId === p.id).map((b) => b.id));
    const claims = this.activeClaims().filter((c) => batchIds.has(c.payoutBatchId));
    const claimed = claims.filter((c) => c.claimStatus === 'Claimed').length;
    return {
      id: p.id,
      payoutName: p.payoutName,
      dateStarted: p.dateStarted,
      venue: p.venue,
      noOfBatches: batchIds.size,
      assignedCount: claims.length,
      claimedCount: claimed,
      onHoldCount: claims.filter((c) => c.claimStatus === 'On Hold').length,
      status: claims.length > 0 && claimed === claims.length ? 'Completed' : claimed > 0 ? 'In Progress' : 'Upcoming'
    };
  }
  private payoutBatchView(b: PayoutBatchRaw): PayoutBatch {
    const claims = this.activeClaims().filter((c) => c.payoutBatchId === b.id);
    const claimed = claims.filter((c) => c.claimStatus === 'Claimed').length;
    return {
      id: b.id,
      payoutId: b.payoutId,
      batchName: b.batchName,
      dateScheduled: b.dateScheduled,
      timeOfPayout: b.timeOfPayout,
      venue: b.venue,
      assignedCount: claims.length,
      claimedCount: claimed,
      status: claims.length > 0 && claimed === claims.length ? 'Completed' : 'Incomplete'
    };
  }

  getPayoutSchedules(): PayoutSchedule[] {
    return this.run(() => this.payouts.map((p) => this.payoutView(p)).reverse());
  }

  private validatePayout(payload: { payoutName: string; dateStarted: string; venue: string }, selfId?: string): void {
    const e: FieldErrors = {};
    const name = this.text(e, 'payoutName', payload.payoutName, 'Payout name', L.payoutName);
    if (name && !e['payoutName'] && this.payouts.some((x) => x.id !== selfId && this.same(x.payoutName, name))) e['payoutName'] = ['A payout with this name already exists.'];
    if (!payload.dateStarted) e['dateStarted'] = ['Start date is required.'];
    this.text(e, 'venue', payload.venue, 'Venue', L.venue);
    this.check(e);
  }

  createPayoutSchedule(payload: { payoutName: string; dateStarted: string; venue: string }): PayoutSchedule {
    return this.run(() => {
      this.validatePayout(payload);
      const raw: PayoutRaw = { id: this.uid('payout'), payoutName: payload.payoutName.trim(), dateStarted: payload.dateStarted, venue: payload.venue.trim() };
      this.payouts.push(raw);
      return this.payoutView(raw);
    });
  }

  updatePayoutSchedule(payoutId: string, payload: { payoutName: string; dateStarted: string; venue: string }): PayoutSchedule {
    return this.run(() => {
      const payout = this.payouts.find((p) => p.id === payoutId);
      if (!payout) throw new Error('Payout not found.');
      this.validatePayout(payload, payoutId);
      Object.assign(payout, { payoutName: payload.payoutName.trim(), dateStarted: payload.dateStarted, venue: payload.venue.trim() });
      return this.payoutView(payout);
    });
  }

  deletePayoutSchedule(payoutId: string): boolean {
    return this.run(() => {
      const batchIds = new Set(this.payoutBatches.filter((b) => b.payoutId === payoutId).map((b) => b.id));
      if (this.claims.some((c) => batchIds.has(c.payoutBatchId) && c.claimStatus === 'Claimed')) {
        throw new Error('Funds were already released in this payout, so it can\'t be deleted.');
      }
      this.claims = this.claims.filter((c) => !batchIds.has(c.payoutBatchId));
      this.payoutBatches = this.payoutBatches.filter((b) => b.payoutId !== payoutId);
      this.payouts = this.payouts.filter((p) => p.id !== payoutId);
      return true;
    });
  }

  getPayoutBatches(payoutId: string): PayoutBatch[] {
    return this.run(() => this.payoutBatches.filter((b) => b.payoutId === payoutId).map((b) => this.payoutBatchView(b)));
  }

  createPayoutBatch(
    payoutId: string,
    payload: { batchName: string; dateScheduled: string; timeOfPayout: string; venue: string },
    assignedScholarIds: string[] = []
  ): PayoutBatch {
    return this.run(() => {
      if (!this.payouts.some((p) => p.id === payoutId)) throw new Error('Payout not found.');
      this.validateBatch(payload, 'timeOfPayout', payload.timeOfPayout, this.payoutBatches.filter((b) => b.payoutId === payoutId).map((b) => b.batchName));
      const raw: PayoutBatchRaw = { id: this.uid('pbatch'), payoutId, ...payload, batchName: payload.batchName.trim() };
      this.payoutBatches.push(raw);
      if (assignedScholarIds.length) this.assignToPayoutBatch(raw, assignedScholarIds);
      return this.payoutBatchView(raw);
    });
  }

  updatePayoutBatch(
    payoutId: string,
    batchId: string,
    payload: { batchName: string; dateScheduled: string; timeOfPayout: string; venue: string }
  ): PayoutBatch {
    return this.run(() => {
      const batch = this.payoutBatches.find((b) => b.id === batchId && b.payoutId === payoutId);
      if (!batch) throw new Error('Batch not found.');
      this.validateBatch(payload, 'timeOfPayout', payload.timeOfPayout, this.payoutBatches.filter((b) => b.payoutId === payoutId && b.id !== batchId).map((b) => b.batchName));
      Object.assign(batch, payload, { batchName: payload.batchName.trim() });
      return this.payoutBatchView(batch);
    });
  }

  deletePayoutBatch(payoutId: string, batchId: string): boolean {
    return this.run(() => {
      const batch = this.payoutBatches.find((b) => b.id === batchId && b.payoutId === payoutId);
      if (!batch) throw new Error('Batch not found.');
      if (this.claims.some((c) => c.payoutBatchId === batchId && c.claimStatus === 'Claimed')) {
        throw new Error('Funds were already released in this batch, so it can\'t be deleted.');
      }
      this.claims = this.claims.filter((c) => c.payoutBatchId !== batchId);
      this.payoutBatches = this.payoutBatches.filter((b) => b.id !== batchId);
      return true;
    });
  }

  /** Active scholars who are not yet in any batch of this payout. */
  getEligibleScholarsForPayout(payoutId: string): Scholar[] {
    return this.run(() => this.eligibleScholars(payoutId));
  }
  private eligibleScholars(payoutId: string): Scholar[] {
    const batchIds = new Set(this.payoutBatches.filter((b) => b.payoutId === payoutId).map((b) => b.id));
    const taken = new Set(this.claims.filter((c) => batchIds.has(c.payoutBatchId)).map((c) => c.scholarId));
    return this.scholarViews().filter((s) => s.status === 'Active' && !taken.has(s.id));
  }

  assignScholarsToPayoutBatch(batchId: string, scholarIds: string[]): { added: number; skipped: number } {
    return this.run(() => {
      const batch = this.payoutBatches.find((b) => b.id === batchId);
      if (!batch) throw new Error('Batch not found.');
      return this.assignToPayoutBatch(batch, scholarIds);
    });
  }
  private assignToPayoutBatch(batch: PayoutBatchRaw, scholarIds: string[]): { added: number; skipped: number } {
    const allowed = new Map(this.eligibleScholars(batch.payoutId).map((s) => [s.id, s]));
    let added = 0;
    for (const id of new Set(scholarIds)) {
      const s = allowed.get(id);
      if (!s) continue;
      this.claims.push({
        id: this.uid('clm'),
        payoutBatchId: batch.id,
        scholarId: s.id,
        scholarName: s.name,
        scholarBatchName: s.batchName,
        school: s.school,
        yearLevel: s.yearLevel,
        barangay: s.barangay,
        amount: PAYOUT_AMOUNT,
        eligibilityStatus: 'Pending Review',
        claimStatus: 'Not Claimed'
      });
      allowed.delete(id);
      added++;
    }
    return { added, skipped: new Set(scholarIds).size - added };
  }

  /** Takes one scholar back out of a payout batch (e.g. a misclick). They go back to the unassigned list. */
  unassignScholarFromPayoutBatch(batchId: string, scholarId: string): boolean {
    return this.run(() => {
      const claim = this.claims.find((c) => c.payoutBatchId === batchId && c.scholarId === scholarId);
      if (!claim) throw new Error('This scholar is not in the batch.');
      if (claim.reportOfGradeFile || claim.corFile || claim.claimStatus !== 'Not Claimed') {
        throw new Error(`${claim.scholarName} already has uploaded files or a claim status, so they can't be removed from this batch.`);
      }
      this.claims = this.claims.filter((c) => c.id !== claim.id);
      return true;
    });
  }

  getPayoutClaims(batchId: string): PayoutClaim[] {
    return this.run(() => this.activeClaims().filter((c) => c.payoutBatchId === batchId));
  }

  /** Saves the uploaded files and the claim state of every claim in a batch. */
  savePayoutBatchClaims(batchId: string, incoming: PayoutClaim[]): boolean {
    return this.run(() => {
      const batch = this.payoutBatches.find((b) => b.id === batchId);
      if (!batch) throw new Error('Batch not found.');
      for (const c of incoming) {
        if (c.claimStatus !== 'Not Claimed' && !(c.reportOfGradeFile && c.corFile)) {
          throw new Error(`${c.scholarName} can't be marked ${c.claimStatus} until the report of grade and COR are both uploaded.`);
        }
      }
      for (const c of incoming) {
        const stored = this.claims.find((x) => x.id === c.id && x.payoutBatchId === batchId);
        if (!stored) continue;
        stored.reportOfGradeFile = c.reportOfGradeFile;
        stored.corFile = c.corFile;
        stored.eligibilityStatus = c.reportOfGradeFile && c.corFile ? 'Eligible' : 'Pending Review';
        stored.claimStatus = c.claimStatus;
      }
      return true;
    });
  }

  // ───────────────────────────── dashboard ─────────────────────────────
  getDashboardStats(): DashboardStats {
    return this.run(() => {
      const views = this.scholarViews();
      const active = views.filter((s) => s.status === 'Active');
      const decided = this.attendees.filter((a) => a.remarks === 'Passed' || a.remarks === 'Failed');
      const passed = decided.filter((a) => a.remarks === 'Passed').length;

      const byBarangay = new Map<string, number>();
      for (const s of active) byBarangay.set(s.barangay, (byBarangay.get(s.barangay) ?? 0) + 1);
      const barangayDistribution = [...byBarangay.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([barangay, count], i) => ({
          barangay,
          count,
          percentage: Math.round((count / active.length) * 100),
          color: PALETTE[i % PALETTE.length]
        }));

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const upcomingExams = this.examBatches
        .filter((b) => !b.completed)
        .map((b) => ({ b, d: this.parseLabel(b.dateScheduled), exam: this.exams.find((e) => e.id === b.examId) }))
        .filter((x) => x.d && x.d >= today)
        .sort((x, y) => x.d!.getTime() - y.d!.getTime())
        .slice(0, 5)
        .map(({ b, d, exam }) => ({
          id: b.id,
          month: d!.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
          day: String(d!.getDate()).padStart(2, '0'),
          venue: b.venue,
          batch: `${exam?.examName ?? ''} · ${b.batchName}`,
          assignedCount: this.attendees.filter((a) => a.batchId === b.id).length
        }));

      return {
        totalApplicants: this.applicants.length,
        totalActiveScholars: active.length,
        examPassRates: decided.length ? Math.round((passed / decided.length) * 100) : 0,
        needsAction: {
          applicationsAwaitingReview: this.applicants.filter((a) => a.status === 'Pending Review').length,
          enrollmentDocsPending: active.filter((s) => Object.values(s.documentsComplied).some((v) => !v)).length,
          scholarsFlagged: views.filter((s) => s.status === 'Disqualified' || s.gradeRequirement === 'Failed').length,
          payoutsOnHold: this.activeClaims().filter((c) => c.claimStatus === 'On Hold').length
        },
        barangayDistribution,
        upcomingExams
      };
    });
  }
}
