import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ScholarshipDataService } from './scholarship-data.service';
import { mockApiInterceptor } from '../interceptors/mock-api.interceptor';
import { MockControlService } from '../mock/mock-control.service';
import { registerScholarshipMocks } from '../mock/scholarship.mock';
import { ApiRequestError, toApiError } from '../api/api-error';
import { ApiClient } from '../api/api-client';
import { Applicant, ApplicantBatch } from '../models/scholarship.models';

const get = <T>(o: Observable<T>) => firstValueFrom(o);
const failure = async (o: Observable<unknown>): Promise<string> => {
  try { await get(o); return ''; } catch (e) { return toApiError(e).message; }
};
const docs = (all: boolean) => ({ reportOfGrade: all, grade12Id: all, goodMoral: all, indigency: all });
const applicant = (name: string, batchId: string, complete: boolean) => ({
  batchId, name, school: 'TSU', course: 'BSCS', barangay: 'San Gavino',
  dateApplied: 'Nov 01, 2026', contactNumber: '09171234567', email: `${name}@x.com`,
  documentsStatus: (complete ? 'Complete' : 'Incomplete') as Applicant['documentsStatus'],
  documents: docs(complete), status: 'Pending Review' as Applicant['status']
});

/* Applicants now talk to the real API. The exam, scholar and payout chain still runs on the mock engine,
 * and the engine needs mock applicants, so these helpers drive the mock directly. */
let api: ApiClient;
const mockBatch = (name: string) => get(api.post<ApplicantBatch>('/scholarship/applicant-batches', { name }));
const mockApplicant = (a: ReturnType<typeof applicant>) => get(api.post<Applicant>('/scholarship/applicants', a));
const mockApprove = (batchId: string) => get(api.post<number>(`/scholarship/applicant-batches/${batchId}/approve-complete`, {}));
const mockApplicants = (params?: Record<string, string>) => get(api.get<Applicant[]>('/scholarship/applicants', params));

describe('ScholarshipDataService - scholarship chain', () => {
  let svc: ScholarshipDataService;
  const originalDelay = environment.mockDelayMs;
  beforeAll(() => { (environment as { mockDelayMs: number }).mockDelayMs = 0; });
  afterAll(() => { (environment as { mockDelayMs: number }).mockDelayMs = originalDelay; });
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([mockApiInterceptor]))] });
    registerScholarshipMocks({ seed: false }); // a fresh, empty backend for every test
    svc = TestBed.inject(ScholarshipDataService);
    api = TestBed.inject(ApiClient);
  });

  it('rejects duplicate batch names and applicants without a batch', async () => {
    await mockBatch('Batch 1');
    expect(await failure(api.post('/scholarship/applicant-batches', { name: 'batch 1' }))).toMatch(/already exists/);
    expect(await failure(api.post('/scholarship/applicants', applicant('Nobody', 'missing', true)))).toMatch(/choose a batch/);
  });

  it('assigns a whole application batch to an exam, scores results and promotes passers to scholars', async () => {
    const b1 = await mockBatch('Batch 1');
    const [ana, ben, cara, dan] = [
      await mockApplicant(applicant('Ana', b1.id, true)),
      await mockApplicant(applicant('Ben', b1.id, true)),
      await mockApplicant(applicant('Cara', b1.id, true)),
      await mockApplicant(applicant('Dan', b1.id, false))
    ];
    expect(await mockApprove(b1.id)).toBe(3);

    const exam = await get(svc.createExamSchedule({ examName: 'Exam', dateScheduled: 'Dec 20, 2030', venue: 'Hall', passingScore: 75 }));
    const eligible = await get(svc.getEligibleForExam(exam.id));
    expect(eligible.map((a) => a.name).sort()).toEqual(['Ana', 'Ben', 'Cara']);

    const batch = await get(svc.createExamBatch(exam.id, { batchName: 'E1', dateScheduled: 'Dec 20, 2030', timeOfExam: '8:00 AM', venue: 'Hall' }, eligible.map((a) => a.id)));
    expect(batch.assignedCount).toBe(3);
    expect((await get(svc.getEligibleForExam(exam.id))).length).toBe(0);

    const att = await get(svc.getExamAttendees(batch.id));
    const set = (name: string, status: 'Present' | 'Absent', score?: number) => {
      const a = att.find((x) => x.applicantName === name)!; a.status = status; a.score = score;
    };
    set('Ana', 'Present', 90); set('Ben', 'Present', 60); set('Cara', 'Present', 75);
    await get(svc.saveExamResults(batch.id, att));

    const scholars = await get(svc.getScholars());
    expect(scholars.map((s) => s.name).sort()).toEqual(['Ana', 'Cara']); // 75 = passing score counts as a pass
    const sched = (await get(svc.getExamSchedules()))[0];
    expect(sched.passedCount).toBe(2);
    expect(sched.failedCount).toBe(1);
    expect(sched.status).toBe('Completed');
    expect(await failure(api.delete(`/scholarship/applicants/${ana.id}`))).toMatch(/already a scholar/);
    expect(ben.id).toBeTruthy(); expect(dan.id).toBeTruthy(); expect(cara.id).toBeTruthy();
  });

  it('creates payout claims from scholars and only lets verified scholars be marked Claimed', async () => {
    const b1 = await mockBatch('Batch 1');
    const a = await mockApplicant(applicant('Ana', b1.id, true));
    await mockApprove(b1.id);
    const exam = await get(svc.createExamSchedule({ examName: 'Exam', dateScheduled: 'Dec 20, 2030', venue: 'Hall', passingScore: 70 }));
    const eb = await get(svc.createExamBatch(exam.id, { batchName: 'E1', dateScheduled: 'Dec 20, 2030', timeOfExam: '8:00 AM', venue: 'Hall' }, [a.id]));
    const att = await get(svc.getExamAttendees(eb.id)); att[0].status = 'Present'; att[0].score = 95;
    await get(svc.saveExamResults(eb.id, att));

    const payout = await get(svc.createPayoutSchedule({ payoutName: '1st Sem', dateStarted: 'Jan 15, 2031', venue: 'Hall' }));
    expect(payout.assignedCount).toBe(0);
    const pb = await get(svc.createPayoutBatch(payout.id, { batchName: 'P1', dateScheduled: 'Jan 15, 2031', timeOfPayout: '9:00 AM', venue: 'Hall' }));
    const eligible = await get(svc.getEligibleScholarsForPayout(payout.id));
    expect((await get(svc.assignScholarsToPayoutBatch(pb.id, eligible.map((s) => s.id)))).added).toBe(1);
    expect((await get(svc.getEligibleScholarsForPayout(payout.id))).length).toBe(0);

    // A misclick can be undone while nothing was uploaded: the scholar goes back to the eligible list
    expect(await get(svc.unassignScholarFromPayoutBatch(pb.id, eligible[0].id))).toBe(true);
    expect((await get(svc.getEligibleScholarsForPayout(payout.id))).length).toBe(1);
    expect((await get(svc.assignScholarsToPayoutBatch(pb.id, [eligible[0].id]))).added).toBe(1);

    const claims = await get(svc.getPayoutClaims(pb.id));
    claims[0].claimStatus = 'Claimed';
    expect(await failure(svc.savePayoutBatchClaims(pb.id, claims))).toMatch(/can't be marked Claimed/);
    claims[0].claimStatus = 'On Hold';
    expect(await failure(svc.savePayoutBatchClaims(pb.id, claims))).toMatch(/can't be marked On Hold/);
    claims[0].claimStatus = 'Claimed';

    // Before anything is uploaded the scholar's timeline is: Application (passed) + 8 upcoming semesters
    const before = (await get(svc.getScholars()))[0];
    expect(before.timeline.length).toBe(9);
    expect(before.timeline[0].label).toBe('Application');
    expect(before.timeline[0].status).toBe('Passed');
    expect(before.timeline[1].status).toBe('Pending'); // payout assigned, files not uploaded yet
    expect(before.timeline[2].status).toBe('Upcoming');
    expect(before.documentsComplied.applicationRequirements).toBe(true);
    claims[0].reportOfGradeFile = 'rog.pdf';
    claims[0].corFile = 'cor.pdf';
    await get(svc.savePayoutBatchClaims(pb.id, claims));
    expect(await failure(svc.unassignScholarFromPayoutBatch(pb.id, eligible[0].id))).toMatch(/can't be removed/);
    expect((await get(svc.getPayoutSchedules()))[0].status).toBe('Completed');

    // Both files uploaded make the semester Passed, automatically (no accept / reject step)
    const after = (await get(svc.getScholars()))[0];
    expect(after.timeline[1].status).toBe('Passed');
    expect(after.timeline[1].docs?.map((d) => d.file)).toEqual(['rog.pdf', 'cor.pdf']);
    expect(after.timeline[1].docs?.every((d) => d.ok)).toBe(true);
    expect(after.timeline[1].payoutStatus).toBe('Released');
    expect(after.gradeRequirement).toBe('Passed');
    expect(after.documentsComplied.reportOfGrade).toBe(true);
    expect(await failure(svc.deletePayoutSchedule(payout.id))).toMatch(/already released/);

    // Disqualification is tagged by hand, needs a reason, and can be undone
    expect(await failure(svc.disqualifyScholar(after.id, '  '))).toMatch(/reason/);
    const dq = await get(svc.disqualifyScholar(after.id, 'Not enough semesters'));
    expect(dq.status).toBe('Disqualified');
    expect(dq.disqualification?.reason).toBe('Not enough semesters');
    expect((await get(svc.reinstateScholar(after.id))).status).toBe('Active');

    const stats = await get(svc.getDashboardStats());
    expect(stats.totalActiveScholars).toBe(1);
    expect(stats.examPassRates).toBe(100);
  });
});

describe('ScholarshipDataService - seeded mock backend', () => {
  let svc: ScholarshipDataService;
  const originalDelay = environment.mockDelayMs;
  beforeAll(() => { (environment as { mockDelayMs: number }).mockDelayMs = 0; });
  afterAll(() => { (environment as { mockDelayMs: number }).mockDelayMs = originalDelay; });
  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([mockApiInterceptor]))] });
    registerScholarshipMocks({ seed: true });
    svc = TestBed.inject(ScholarshipDataService);
    api = TestBed.inject(ApiClient);
  });

  it('seeds 50+ applicants, exams, scholars and a payout through the real rules', async () => {
    const applicants = await mockApplicants();
    expect(applicants.length).toBe(62);
    expect(new Set(applicants.map((a) => a.batchName)).size).toBe(3);
    const scholars = await get(svc.getScholars());
    expect(scholars.length).toBeGreaterThan(5);
    expect((await get(svc.getExamSchedules())).length).toBe(2);
    expect((await get(svc.getPayoutSchedules())).length).toBe(1);
    const stats = await get(svc.getDashboardStats());
    expect(stats.totalApplicants).toBe(62);
  });

  it('filters applicants and scholars on the server', async () => {
    const all = await mockApplicants();
    const brgy = all[0].barangay;
    const inBrgy = await mockApplicants({ barangay: brgy });
    expect(inBrgy.length).toBeGreaterThan(0);
    expect(inBrgy.every((a) => a.barangay === brgy)).toBe(true);
    const found = await mockApplicants({ search: all[3].name });
    expect(found.some((a) => a.id === all[3].id)).toBe(true);
    const none = await mockApplicants({ search: 'zzzz-no-match' });
    expect(none.length).toBe(0);
  });

  it('turns server failures into errors the screens can read (.message) and map (apiError)', async () => {
    const control = TestBed.inject(MockControlService);
    for (const status of [401, 403, 404, 500] as const) {
      control.fail({ status });
      const err = await get(svc.getScholars()).then(() => null, (e: unknown) => e);
      expect(err).toBeInstanceOf(ApiRequestError);
      expect(toApiError(err).status).toBe(status);
      expect((err as Error).message.length).toBeGreaterThan(0);
    }
    expect(await failure(svc.getScholarDetail('nope'))).toMatch(/not found/i);
  });

  /** Runs a call and returns the field errors the server sent back (empty when it didn't fail). */
  const fieldErrors = (o: Observable<unknown>) =>
    get(o).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);

  it('puts every wrong applicant field on its own field, with plain-words messages', async () => {
    const batch = (await get(api.get<ApplicantBatch[]>('/scholarship/applicant-batches')))[0];
    const base = { batchId: batch.id, name: 'New Person', school: 'TSU', course: 'BSCS', barangay: 'Poblacion', dateApplied: 'Dec 01, 2026', contactNumber: '09171234567', email: 'new.person@example.com', documentsStatus: 'Incomplete' as const, documents: { reportOfGrade: false, grade12Id: false, goodMoral: false, indigency: false }, status: 'Pending Review' as const };
    const bad = await fieldErrors(api.post('/scholarship/applicants', { ...base, batchId: 'nope', name: '   ', school: 'x'.repeat(101), contactNumber: '0917', email: 'ana@x' }));
    expect(Object.keys(bad).sort()).toEqual(['batchId', 'contactNumber', 'email', 'name', 'school']);
    expect(bad['contactNumber'][0]).toMatch(/valid mobile number/);
    expect(bad['school'][0]).toMatch(/under 100/);
    const dup = await fieldErrors(api.post('/scholarship/applicants', { ...base, email: 'APPLICANT1@example.com' }));
    expect(dup['email']?.[0]).toMatch(/already exists/);
  });

  it('refuses a duplicate exam name, a decimal passing score and a missing venue, each on its own field', async () => {
    const exam = (await get(svc.getExamSchedules()))[0];
    const err = await get(svc.createExamSchedule({ examName: exam.examName.toUpperCase(), dateScheduled: '', venue: ' ', passingScore: 75.5 })).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(Object.keys(err).sort()).toEqual(['dateScheduled', 'examName', 'passingScore', 'venue']);
    expect(err['examName'][0]).toMatch(/already exists/);
    expect(err['passingScore'][0]).toMatch(/whole number/);
  });

  it('refuses a duplicate batch name inside the same exam and the same payout', async () => {
    const exam = (await get(svc.getExamSchedules()))[0];
    const eb = (await get(svc.getExamBatches(exam.id)))[0];
    const e1 = await get(svc.createExamBatch(exam.id, { batchName: eb.batchName.toLowerCase(), dateScheduled: 'Dec 01, 2026', timeOfExam: '08:00', venue: 'Hall' })).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e1['batchName']?.[0]).toMatch(/already exists/);
    const payout = (await get(svc.getPayoutSchedules()))[0];
    const pb = (await get(svc.getPayoutBatches(payout.id)))[0];
    const e2 = await get(svc.createPayoutBatch(payout.id, { batchName: pb.batchName, dateScheduled: 'Dec 01, 2026', timeOfPayout: '08:00', venue: 'Hall' })).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e2['batchName']?.[0]).toMatch(/already exists/);
    const e3 = await get(svc.createPayoutSchedule({ payoutName: payout.payoutName, dateStarted: 'Dec 01, 2026', venue: 'Hall' })).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e3['payoutName']?.[0]).toMatch(/already exists/);
  });

  it('puts batch-name and disqualify-reason problems on their fields', async () => {
    const e1 = await mockBatch('Batch 1').then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e1['name']?.[0]).toMatch(/already exists/);
    const scholar = (await get(svc.getScholars()))[0];
    const e2 = await get(svc.disqualifyScholar(scholar.id, '   ')).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e2['reason']?.[0]).toMatch(/reason/i);
    const e3 = await get(svc.disqualifyScholar(scholar.id, 'x'.repeat(301))).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e3['reason']?.[0]).toMatch(/under 300/);
  });
});
