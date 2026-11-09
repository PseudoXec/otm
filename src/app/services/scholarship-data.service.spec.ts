import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ScholarshipDataService } from './scholarship-data.service';
import { Applicant } from '../models/scholarship.models';

const get = <T>(o: Observable<T>) => firstValueFrom(o);
const failure = async (o: Observable<unknown>): Promise<string> => {
  try { await get(o); return ''; } catch (e) { return (e as Error).message; }
};
const docs = (all: boolean) => ({ reportOfGrade: all, grade12Id: all, goodMoral: all, indigency: all });
const applicant = (name: string, batchId: string, complete: boolean) => ({
  batchId, name, school: 'TSU', course: 'BSCS', yearLevel: '1st Year', barangay: 'San Gavino',
  dateApplied: 'Nov 01, 2026', contactNumber: '0917', email: `${name}@x.com`,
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
    svc = TestBed.inject(ScholarshipDataService);
  });

  it('rejects duplicate batch names and applicants without a batch', async () => {
    await get(svc.createApplicantBatch('Batch 1'));
    expect(await failure(svc.createApplicantBatch('batch 1'))).toMatch(/already exists/);
    expect(await failure(svc.createApplicant(applicant('Nobody', 'missing', true)))).toMatch(/choose a batch/);
  });

  it('assigns a whole application batch to an exam, scores results and promotes passers to scholars', async () => {
    const b1 = await get(svc.createApplicantBatch('Batch 1'));
    const [ana, ben, cara, dan] = [
      await get(svc.createApplicant(applicant('Ana', b1.id, true))),
      await get(svc.createApplicant(applicant('Ben', b1.id, true))),
      await get(svc.createApplicant(applicant('Cara', b1.id, true))),
      await get(svc.createApplicant(applicant('Dan', b1.id, false)))
    ];
    expect(await get(svc.approveCompleteInBatch(b1.id))).toBe(3);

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
    expect(await failure(svc.deleteApplicant(ana.id))).toMatch(/already a scholar/);
    expect(ben.id).toBeTruthy(); expect(dan.id).toBeTruthy(); expect(cara.id).toBeTruthy();
  });

  it('creates payout claims from scholars and only lets verified scholars be marked Claimed', async () => {
    const b1 = await get(svc.createApplicantBatch('Batch 1'));
    const a = await get(svc.createApplicant(applicant('Ana', b1.id, true)));
    await get(svc.approveCompleteInBatch(b1.id));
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
