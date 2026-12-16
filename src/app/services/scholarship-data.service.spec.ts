import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ScholarshipDataService } from './scholarship-data.service';
import { mockApiInterceptor } from '../interceptors/mock-api.interceptor';
import { MockControlService } from '../mock/mock-control.service';
import { registerScholarshipMocks } from '../mock/scholarship.mock';
import { ApiRequestError, toApiError } from '../api/api-error';
import { Applicant } from '../models/scholarship.models';

const get = <T>(o: Observable<T>) => firstValueFrom(o);
const failure = async (o: Observable<unknown>): Promise<string> => {
  try { await get(o); return ''; } catch (e) { return (e as Error).message; }
};
const docs = (all: boolean) => ({ reportOfGrade: all, grade12Id: all, goodMoral: all, indigency: all });
const applicant = (name: string, batchId: string, complete: boolean) => ({
  batchId, name, school: 'TSU', barangay: 'San Gavino',
  dateApplied: 'Nov 01, 2026', contactNumber: '09171234567', email: `${name}@x.com`,
  documentsStatus: (complete ? 'Complete' : 'Incomplete') as Applicant['documentsStatus'],
  documents: docs(complete), status: 'Pending Review' as Applicant['status']
});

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
  });

  it('rejects duplicate batch names and files an applicant with no batch under a default one', async () => {
    await get(svc.createApplicantBatch('Batch 1'));
    expect(await failure(svc.createApplicantBatch('batch 1'))).toMatch(/already exists/);
    const loose = await get(svc.createApplicant(applicant('Nobody', '', true)));
    expect(loose.batchId).toBeTruthy();
  });

  it('assigns applicants to an exam with a room, scores results and promotes passers to scholars', async () => {
    const b1 = await get(svc.createApplicantBatch('Batch 1'));
    const [ana, ben, cara, dan] = [
      await get(svc.createApplicant(applicant('Ana', b1.id, true))),
      await get(svc.createApplicant(applicant('Ben', b1.id, true))),
      await get(svc.createApplicant(applicant('Cara', b1.id, true))),
      await get(svc.createApplicant(applicant('Dan', b1.id, false)))
    ];
    expect(await get(svc.approveCompleteInBatch(b1.id))).toBe(3);

    const exam = await get(svc.createExamSchedule({ examName: 'Exam', dateScheduled: 'Dec 20, 2030', timeOfExam: '8:00 AM', venue: 'Hall', passingScore: 75 }));
    const eligible = await get(svc.getEligibleForExam(exam.id));
    expect(eligible.map((a) => a.name).sort()).toEqual(['Ana', 'Ben', 'Cara']);

    expect(await failure(svc.assignApplicantsToExam(exam.id, eligible.map((a) => a.id), '  '))).toMatch(/room/i);
    expect((await get(svc.assignApplicantsToExam(exam.id, eligible.map((a) => a.id), 'Room 101'))).added).toBe(3);
    expect((await get(svc.getEligibleForExam(exam.id))).length).toBe(0);
    expect((await get(svc.getExamSchedules()))[0].assignedApplicants).toBe(3);

    const att = await get(svc.getExamAttendees(exam.id));
    expect(att.every((x) => x.room === 'Room 101')).toBe(true);
    expect(await get(svc.assignExamRoom(exam.id, [att[0].id], 'Room 102'))).toBe(1);
    expect((await get(svc.getExamSchedules()))[0].roomsCount).toBe(2);
    att[0].room = 'Room 102';
    const set = (name: string, status: 'Present' | 'Absent', score?: number) => {
      const a = att.find((x) => x.applicantName === name)!; a.status = status; a.score = score;
    };
    set('Ana', 'Present', 90); set('Ben', 'Present', 60); set('Cara', 'Present', 75);
    await get(svc.saveExamResults(exam.id, att));

    const scholars = await get(svc.getScholars());
    expect(scholars.map((s) => s.name).sort()).toEqual(['Ana', 'Cara']); // 75 = passing score counts as a pass
    const sched = (await get(svc.getExamSchedules()))[0];
    expect(sched.passedCount).toBe(2);
    expect(sched.failedCount).toBe(1);
    expect(sched.status).toBe('Completed');
    expect(await failure(svc.deleteApplicant(ana.id))).toMatch(/already a scholar/);
    expect(ben.id).toBeTruthy(); expect(dan.id).toBeTruthy(); expect(cara.id).toBeTruthy();
  });

  it('creates payout claims from scholars and only lets verified scholars be marked Claimed', async () => {
    const b1 = await get(svc.createApplicantBatch('Batch 1'));
    const a = await get(svc.createApplicant(applicant('Ana', b1.id, true)));
    await get(svc.approveCompleteInBatch(b1.id));
    const exam = await get(svc.createExamSchedule({ examName: 'Exam', dateScheduled: 'Dec 20, 2030', timeOfExam: '8:00 AM', venue: 'Hall', passingScore: 70 }));
    await get(svc.assignApplicantsToExam(exam.id, [a.id], 'Room 1'));
    const att = await get(svc.getExamAttendees(exam.id)); att[0].status = 'Present'; att[0].score = 95;
    await get(svc.saveExamResults(exam.id, att));

    const payout = await get(svc.createPayoutSchedule({ payoutName: '1st Sem', dateStarted: 'Jan 15, 2031', timeOfPayout: '9:00 AM', venue: 'Hall' }));
    expect(payout.assignedCount).toBe(0);
    const pb = payout;
    const eligible = await get(svc.getEligibleScholarsForPayout(payout.id));
    expect((await get(svc.assignScholarsToPayout(pb.id, eligible.map((s) => s.id)))).added).toBe(1);
    expect((await get(svc.getEligibleScholarsForPayout(payout.id))).length).toBe(0);

    // A misclick can be undone while nothing was uploaded: the scholar goes back to the eligible list
    expect(await get(svc.unassignScholarFromPayout(pb.id, eligible[0].id))).toBe(true);
    expect((await get(svc.getEligibleScholarsForPayout(payout.id))).length).toBe(1);
    expect((await get(svc.assignScholarsToPayout(pb.id, [eligible[0].id]))).added).toBe(1);

    const claims = await get(svc.getPayoutClaims(pb.id));
    claims[0].claimStatus = 'Claimed';
    expect(await failure(svc.savePayoutClaims(pb.id, claims))).toMatch(/can't be marked Claimed/);
    claims[0].claimStatus = 'On Hold';
    expect(await failure(svc.savePayoutClaims(pb.id, claims))).toMatch(/can't be marked On Hold/);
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
    await get(svc.savePayoutClaims(pb.id, claims));
    expect(await failure(svc.unassignScholarFromPayout(pb.id, eligible[0].id))).toMatch(/can't be removed/);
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
  });

  it('seeds 50+ applicants, exams, scholars and a payout through the real rules', async () => {
    const applicants = await get(svc.getApplicants());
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
    const all = await get(svc.getApplicants());
    const brgy = all[0].barangay;
    const inBrgy = await get(svc.getApplicants({ barangay: brgy }));
    expect(inBrgy.length).toBeGreaterThan(0);
    expect(inBrgy.every((a) => a.barangay === brgy)).toBe(true);
    const found = await get(svc.getApplicants({ search: all[3].name }));
    expect(found.some((a) => a.id === all[3].id)).toBe(true);
    const none = await get(svc.getApplicants({ search: 'zzzz-no-match' }));
    expect(none.length).toBe(0);
  });

  it('turns server failures into errors the screens can read (.message) and map (apiError)', async () => {
    const control = TestBed.inject(MockControlService);
    for (const status of [401, 403, 404, 500] as const) {
      control.fail({ status });
      const err = await get(svc.getApplicants()).then(() => null, (e: unknown) => e);
      expect(err).toBeInstanceOf(ApiRequestError);
      expect(toApiError(err).status).toBe(status);
      expect((err as Error).message.length).toBeGreaterThan(0);
    }
    expect(await failure(svc.updateApplicantStatus('nope', 'Rejected'))).toMatch(/not found/i);
  });

  /** Runs a call and returns the field errors the server sent back (empty when it didn't fail). */
  const fieldErrors = (o: ReturnType<ScholarshipDataService['createApplicant']>) =>
    get(o).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);

  it('puts every wrong applicant field on its own field, with plain-words messages', async () => {
    const batch = (await get(svc.getApplicantBatches()))[0];
    const base = { batchId: batch.id, name: 'New Person', school: 'TSU', barangay: 'Poblacion', dateApplied: 'Dec 01, 2026', contactNumber: '09171234567', email: 'new.person@example.com', documentsStatus: 'Incomplete' as const, documents: { reportOfGrade: false, grade12Id: false, goodMoral: false, indigency: false }, status: 'Pending Review' as const };
    const bad = await fieldErrors(svc.createApplicant({ ...base, name: '   ', school: 'x'.repeat(101), contactNumber: '0917', email: 'ana@x' }));
    expect(Object.keys(bad).sort()).toEqual(['contactNumber', 'email', 'name', 'school']);
    expect(bad['contactNumber'][0]).toMatch(/valid mobile number/);
    expect(bad['school'][0]).toMatch(/under 100/);
    const dup = await fieldErrors(svc.createApplicant({ ...base, email: 'APPLICANT1@example.com' }));
    expect(dup['email']?.[0]).toMatch(/already exists/);
  });

  it('refuses a duplicate exam name, a decimal passing score and a missing venue, each on its own field', async () => {
    const exam = (await get(svc.getExamSchedules()))[0];
    const err = await get(svc.createExamSchedule({ examName: exam.examName.toUpperCase(), dateScheduled: '', timeOfExam: '8:00 AM', venue: ' ', passingScore: 75.5 })).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(Object.keys(err).sort()).toEqual(['dateScheduled', 'examName', 'passingScore', 'venue']);
    expect(err['examName'][0]).toMatch(/already exists/);
    expect(err['passingScore'][0]).toMatch(/whole number/);
  });

  it('refuses a duplicate payout name, and an exam assignment without a room', async () => {
    const payout = (await get(svc.getPayoutSchedules()))[0];
    const e3 = await get(svc.createPayoutSchedule({ payoutName: payout.payoutName, dateStarted: 'Dec 01, 2026', timeOfPayout: '9:00 AM', venue: 'Hall' })).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e3['payoutName']?.[0]).toMatch(/already exists/);
    const exam = (await get(svc.getExamSchedules()))[0];
    const e4 = await get(svc.assignApplicantsToExam(exam.id, [], ' ')).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e4['room']?.[0]).toMatch(/room/i);
  });

  it('puts batch-name and disqualify-reason problems on their fields', async () => {
    const e1 = await get(svc.createApplicantBatch('Batch 1')).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e1['name']?.[0]).toMatch(/already exists/);
    const scholar = (await get(svc.getScholars()))[0];
    const e2 = await get(svc.disqualifyScholar(scholar.id, '   ')).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e2['reason']?.[0]).toMatch(/reason/i);
    const e3 = await get(svc.disqualifyScholar(scholar.id, 'x'.repeat(301))).then(() => ({}) as Record<string, string[]>, (e: unknown) => toApiError(e).fieldErrors);
    expect(e3['reason']?.[0]).toMatch(/under 300/);
  });
});
