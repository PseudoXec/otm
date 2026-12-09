import { Applicant, ExamAttendee, PayoutClaim } from '../models/scholarship.models';
import { FieldValidationError, ScholarshipEngine } from './scholarship.engine';
import { mockError, registerMockRoutes, MockHandler } from './mock-routes';
import { seedScholarship } from './scholarship.seed';

/**
 * Scholarship "server": the in-memory engine behind HTTP routes. Delete these files (engine, seed, this
 * one) when the real backend is connected; ScholarshipDataService already speaks HTTP.
 */
type ExamBatchBody = { batchName: string; dateScheduled: string; timeOfExam: string; venue: string; assignedApplicantIds?: string[] };
type PayoutBatchBody = { batchName: string; dateScheduled: string; timeOfPayout: string; venue: string; assignedScholarIds?: string[] };

let engine = new ScholarshipEngine();

/** Starts a fresh engine. `seed: true` fills it with 60+ applicants, exams, scholars and payouts. */
export function resetScholarshipMocks(opts: { seed: boolean } = { seed: true }): void {
  engine = new ScholarshipEngine();
  if (opts.seed) seedScholarship(engine);
}

/** Runs one engine call; its thrown Errors become 400 (or 404 for "not found") responses. */
const h = (fn: (e: ScholarshipEngine, ctx: Parameters<MockHandler>[0]) => unknown, status = 200): MockHandler => (ctx) => {
  try {
    return { status, body: fn(engine, ctx) };
  } catch (err) {
    if (err instanceof FieldValidationError) return mockError(400, err.message, err.fieldErrors);
    const message = err instanceof Error ? err.message : 'Request failed.';
    return mockError(/not found/i.test(message) ? 404 : 400, message);
  }
};

let registered = false;

/** Adds the routes once, and (re)starts the engine each time it is called. */
export function registerScholarshipMocks(opts: { seed: boolean } = { seed: true }): void {
  resetScholarshipMocks(opts);
  if (registered) return;
  registered = true;
  const B = '/scholarship';
  /** The request body, typed by whatever the engine method it is passed to expects. */
  const body = <T = Record<string, unknown>>(c: Parameters<MockHandler>[0]): T => c.body as T;
  registerMockRoutes([
    { method: 'GET', path: `${B}/applicant-batches`, handler: h((e) => e.getApplicantBatches()) },
    { method: 'POST', path: `${B}/applicant-batches`, handler: h((e, c) => e.createApplicantBatch(body<{ name?: string }>(c)?.name), 201) },
    { method: 'PUT', path: `${B}/applicant-batches/:id`, handler: h((e, c) => e.renameApplicantBatch(c.params['id'], body<{ name: string }>(c).name)) },
    { method: 'DELETE', path: `${B}/applicant-batches/:id`, handler: h((e, c) => e.deleteApplicantBatch(c.params['id'])) },
    { method: 'POST', path: `${B}/applicant-batches/:id/approve-complete`, handler: h((e, c) => e.approveCompleteInBatch(c.params['id'])) },

    { method: 'GET', path: `${B}/applicants`, handler: h((e, c) => e.getApplicants({ barangay: c.params['barangay'], status: c.params['status'], search: c.params['search'], batchId: c.params['batchId'] })) },
    { method: 'POST', path: `${B}/applicants`, handler: h((e, c) => e.createApplicant(body(c)), 201) },
    { method: 'PUT', path: `${B}/applicants/:id/status`, handler: h((e, c) => e.updateApplicantStatus(c.params['id'], body<{ status: Applicant['status'] }>(c).status)) },
    { method: 'PUT', path: `${B}/applicants/:id`, handler: h((e, c) => e.updateApplicant(c.params['id'], body(c))) },
    { method: 'DELETE', path: `${B}/applicants/:id`, handler: h((e, c) => e.deleteApplicant(c.params['id'])) },

    { method: 'GET', path: `${B}/exams`, handler: h((e) => e.getExamSchedules()) },
    { method: 'POST', path: `${B}/exams`, handler: h((e, c) => e.createExamSchedule(body(c)), 201) },
    { method: 'PUT', path: `${B}/exams/:id`, handler: h((e, c) => e.updateExamSchedule(c.params['id'], body(c))) },
    { method: 'DELETE', path: `${B}/exams/:id`, handler: h((e, c) => e.deleteExamSchedule(c.params['id'])) },
    { method: 'GET', path: `${B}/exams/:id/batches`, handler: h((e, c) => e.getExamBatches(c.params['id'])) },
    { method: 'GET', path: `${B}/exams/:id/eligible`, handler: h((e, c) => e.getEligibleForExam(c.params['id'])) },
    { method: 'POST', path: `${B}/exams/:id/batches`, handler: h((e, c) => { const { assignedApplicantIds, ...payload } = body<ExamBatchBody>(c); return e.createExamBatch(c.params['id'], payload, assignedApplicantIds ?? []); }, 201) },
    { method: 'PUT', path: `${B}/exams/:examId/batches/:batchId`, handler: h((e, c) => e.updateExamBatch(c.params['examId'], c.params['batchId'], body(c))) },
    { method: 'DELETE', path: `${B}/exams/:examId/batches/:batchId`, handler: h((e, c) => e.deleteExamBatch(c.params['examId'], c.params['batchId'])) },
    { method: 'POST', path: `${B}/exam-batches/:id/applicants`, handler: h((e, c) => e.assignApplicantsToExamBatch(c.params['id'], body<{ applicantIds: string[] }>(c).applicantIds)) },
    { method: 'DELETE', path: `${B}/exam-batches/:id/applicants/:applicantId`, handler: h((e, c) => e.unassignApplicantFromExamBatch(c.params['id'], c.params['applicantId'])) },
    { method: 'GET', path: `${B}/exam-batches/:id/attendees`, handler: h((e, c) => e.getExamAttendees(c.params['id'])) },
    { method: 'PUT', path: `${B}/exam-batches/:id/results`, handler: h((e, c) => e.saveExamResults(c.params['id'], body<{ attendees: ExamAttendee[] }>(c).attendees)) },

    { method: 'GET', path: `${B}/scholars`, handler: h((e, c) => e.getScholars({ barangay: c.params['barangay'], status: c.params['status'], search: c.params['search'], batchId: c.params['batchId'] })) },
    { method: 'GET', path: `${B}/scholars/:id`, handler: h((e, c) => e.getScholarDetail(c.params['id'])) },
    { method: 'PUT', path: `${B}/scholars/:id/disqualify`, handler: h((e, c) => e.disqualifyScholar(c.params['id'], body<{ reason: string }>(c).reason)) },
    { method: 'PUT', path: `${B}/scholars/:id/reinstate`, handler: h((e, c) => e.reinstateScholar(c.params['id'])) },

    { method: 'GET', path: `${B}/payouts`, handler: h((e) => e.getPayoutSchedules()) },
    { method: 'POST', path: `${B}/payouts`, handler: h((e, c) => e.createPayoutSchedule(body(c)), 201) },
    { method: 'PUT', path: `${B}/payouts/:id`, handler: h((e, c) => e.updatePayoutSchedule(c.params['id'], body(c))) },
    { method: 'DELETE', path: `${B}/payouts/:id`, handler: h((e, c) => e.deletePayoutSchedule(c.params['id'])) },
    { method: 'GET', path: `${B}/payouts/:id/batches`, handler: h((e, c) => e.getPayoutBatches(c.params['id'])) },
    { method: 'GET', path: `${B}/payouts/:id/eligible`, handler: h((e, c) => e.getEligibleScholarsForPayout(c.params['id'])) },
    { method: 'POST', path: `${B}/payouts/:id/batches`, handler: h((e, c) => { const { assignedScholarIds, ...payload } = body<PayoutBatchBody>(c); return e.createPayoutBatch(c.params['id'], payload, assignedScholarIds ?? []); }, 201) },
    { method: 'PUT', path: `${B}/payouts/:payoutId/batches/:batchId`, handler: h((e, c) => e.updatePayoutBatch(c.params['payoutId'], c.params['batchId'], body(c))) },
    { method: 'DELETE', path: `${B}/payouts/:payoutId/batches/:batchId`, handler: h((e, c) => e.deletePayoutBatch(c.params['payoutId'], c.params['batchId'])) },
    { method: 'POST', path: `${B}/payout-batches/:id/scholars`, handler: h((e, c) => e.assignScholarsToPayoutBatch(c.params['id'], body<{ scholarIds: string[] }>(c).scholarIds)) },
    { method: 'DELETE', path: `${B}/payout-batches/:id/scholars/:scholarId`, handler: h((e, c) => e.unassignScholarFromPayoutBatch(c.params['id'], c.params['scholarId'])) },
    { method: 'GET', path: `${B}/payout-batches/:id/claims`, handler: h((e, c) => e.getPayoutClaims(c.params['id'])) },
    { method: 'PUT', path: `${B}/payout-batches/:id/claims`, handler: h((e, c) => e.savePayoutBatchClaims(c.params['id'], body<{ claims: PayoutClaim[] }>(c).claims)) },

    { method: 'GET', path: `${B}/dashboard`, handler: h((e) => e.getDashboardStats()) }
  ]);
}
