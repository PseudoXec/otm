import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiRequestError, toApiError } from '../api/api-error';
import { ExamAttendee } from '../models/scholarship.models';
import { failure, paged, take } from '../testing/otm-http.testing';
import { ScholarshipDataService } from './scholarship-data.service';

const P = '/api/Otm';
const applicantDto = (o: object = {}) => ({
  id: 1, citizenId: 55, examBatchId: 10, firstName: 'Ana', middleName: 'Maria', lastName: 'Reyes', suffixName: null,
  birthDate: '2005-03-04T00:00:00', gender: 'Female', school: 'TSU', course: 'BSIT', yearLevel: '1st Year', barangay: 'Poblacion',
  dateApplied: '2026-11-01T00:00:00', status: 'Eligible', contactNumber: '09171234567', email: 'ana@x.com',
  statusRemarks: 'Passed', examResult: 90, examTotal: 100, ...o
});
const scholarDto = (o: object = {}) => ({ ...applicantDto(), id: 3, applicationId: 1, status: 'Active', ...o });
const batchDto = (o: object = {}) => ({
  id: 10, batchName: 'Batch 1', dateCreated: '2026-10-01T00:00:00', venue: 'Hall', status: 'Upcoming', totalApplicants: 3,
  examSchedule: '2026-12-20T08:00:00', ...o
});
const attendee = (o: Partial<ExamAttendee>): ExamAttendee => ({
  id: '1', examId: '10', applicantId: '1', applicantName: 'Ana', school: 'TSU', barangay: 'Poblacion', room: '',
  status: 'Present', remarks: 'Pending', ...o
});
const newApplicant = {
  batchId: '10', citizenId: 55, firstName: 'Ana', middleName: 'Maria', suffixName: '', lastName: 'Reyes', gender: 'Female', birthDate: '2005-03-04',
  course: 'BSIT', yearLevel: '1st Year', name: 'Ana Maria Reyes', school: 'TSU', barangay: 'Poblacion', dateApplied: 'Nov 01, 2026',
  contactNumber: '09171234567', email: 'ana@x.com', documentsStatus: 'Incomplete' as const,
  documents: { reportOfGrade: false, grade12Id: false, goodMoral: false, indigency: false }, status: 'Pending Review' as const
};

describe('ScholarshipDataService (real API shapes)', () => {
  let svc: ScholarshipDataService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(ScholarshipDataService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  describe('applicants', () => {
    it('lists applicants with the filters as API params and joins batch name and scholar id', async () => {
      const result = firstValueFrom(svc.getApplicants({ barangay: 'Poblacion', search: ' ana ' }));
      const list = take(http, 'GET', `${P}/meap/applicants`);
      expect(list.request.params.get('Barangay')).toBe('Poblacion');
      expect(list.request.params.get('SearchTerm')).toBe('ana');
      expect(list.request.params.get('PageSize')).toBe('100');
      list.flush(paged([applicantDto(), applicantDto({ id: 2, status: 'Pending', examTotal: 0, statusRemarks: null, firstName: 'Ben', middleName: null })]));
      take(http, 'GET', `${P}/exam-batches`).flush(paged([batchDto()]));
      take(http, 'GET', `${P}/meap/scholars`).flush(paged([scholarDto()]));

      const [ana, ben] = await result;
      expect(ana).toMatchObject({
        id: '1', refNo: 'APP-00001', name: 'Ana M. Reyes', batchId: '10', batchName: 'Batch 1', status: 'Eligible for Examination',
        examResult: 'Passed', scholarId: '3', dateApplied: 'Nov 1, 2026', citizenId: 55, course: 'BSIT', birthDate: '2005-03-04'
      });
      expect(ben).toMatchObject({ name: 'Ben Reyes', status: 'Pending Review', examResult: undefined, scholarId: undefined });
    });

    it('reads every page of a long list', async () => {
      const result = firstValueFrom(svc.getApplicants());
      const first = take(http, 'GET', `${P}/meap/applicants`);
      first.flush(paged([applicantDto({ id: 1 })], { totalCount: 2, totalPages: 2 }));
      const second = http.expectOne((r) => r.url.endsWith('/meap/applicants') && r.params.get('PageNumber') === '2');
      second.flush(paged([applicantDto({ id: 2 })], { pageNumber: 2, totalCount: 2, totalPages: 2 }));
      take(http, 'GET', `${P}/exam-batches`).flush(paged([]));
      take(http, 'GET', `${P}/meap/scholars`).flush(paged([]));
      expect((await result).map((a) => a.id)).toEqual(['1', '2']);
    });

    it('sends a new applicant with the API names, ISO dates, the citizen id and the exam batch', async () => {
      const result = firstValueFrom(svc.createApplicant(newApplicant));
      const req = take(http, 'POST', `${P}/meap/applicants`);
      expect(req.request.body).toMatchObject({
        examBatchId: 10, citizenId: 55, firstName: 'Ana', middleName: 'Maria', lastName: 'Reyes', suffixName: null, gender: 'Female',
        birthDate: '2005-03-04', course: 'BSIT', yearLevel: '1st Year', school: 'TSU', barangay: 'Poblacion',
        dateApplied: '2026-11-01', status: 'Pending Review'
      });
      expect(req.request.body).not.toHaveProperty('name');
      req.flush(null);
      expect((await result).name).toBe('Ana M. Reyes');
    });

    it('puts a server validation error on the form field it names', async () => {
      const result = failure(firstValueFrom(svc.createApplicant(newApplicant)));
      take(http, 'POST', `${P}/meap/applicants`).flush(
        { title: 'One or more validation errors occurred.', errors: { FirstName: ['The FirstName field is required.'], 'Email': ['Email is already used.'] } },
        { status: 400, statusText: 'Bad Request' }
      );
      const err = await result;
      expect(err).toBeInstanceOf(ApiRequestError);
      const e = toApiError(err);
      expect(e.status).toBe(400);
      expect(e.fieldErrors['firstName'][0]).toMatch(/required/);
      expect(e.fieldErrors['email'][0]).toMatch(/already used/);
    });

    it('edits an applicant by reading it first and sending the whole record back', async () => {
      const result = firstValueFrom(svc.updateApplicant('1', { firstName: 'Anna', batchId: '11' }));
      take(http, 'GET', `${P}/meap/applicants/1`).flush(applicantDto());
      const put = take(http, 'PUT', `${P}/meap/applicants/1`);
      expect(put.request.body).toMatchObject({ id: 1, firstName: 'Anna', lastName: 'Reyes', examBatchId: 11, course: 'BSIT', citizenId: 55 });
      put.flush(null);
      expect((await result).firstName).toBe('Anna');
    });

    it('clears a middle name or suffix when the form empties it', async () => {
      const result = firstValueFrom(svc.updateApplicant('1', { middleName: '', suffixName: '' }));
      take(http, 'GET', `${P}/meap/applicants/1`).flush(applicantDto({ suffixName: 'Jr.' }));
      const put = take(http, 'PUT', `${P}/meap/applicants/1`);
      expect(put.request.body).toMatchObject({ middleName: null, suffixName: null, firstName: 'Ana' });
      put.flush(null);
      await result;
    });

    it('changes an applicant status and deletes an applicant', async () => {
      const s = firstValueFrom(svc.updateApplicantStatus('1', 'Rejected'));
      const patch = take(http, 'PATCH', `${P}/meap/applicants/1/status`);
      expect(patch.request.body).toEqual({ status: 'Rejected' });
      patch.flush(applicantDto({ status: 'Rejected' }));
      expect((await s).status).toBe('Rejected');

      const d = firstValueFrom(svc.deleteApplicant('1'));
      take(http, 'DELETE', `${P}/meap/applicants/1`).flush(null);
      expect(await d).toBe(true);
    });
  });

  describe('batches and exams', () => {
    it('counts each batch by status from its applicants', async () => {
      const result = firstValueFrom(svc.getApplicantBatches());
      take(http, 'GET', `${P}/exam-batches`).flush(paged([batchDto()]));
      take(http, 'GET', `${P}/meap/applicants`).flush(paged([
        applicantDto({ id: 1, status: 'Pending' }), applicantDto({ id: 2, status: 'Eligible' }),
        applicantDto({ id: 3, status: 'Rejected' }), applicantDto({ id: 4, examBatchId: 99 })
      ]));
      expect((await result)[0]).toMatchObject({ id: '10', name: 'Batch 1', createdAt: 'Oct 1, 2026', applicantCount: 3, pendingCount: 1, eligibleCount: 2 - 1, rejectedCount: 1 });
    });

    it('creates a batch on the exam-batches endpoint with a placeholder schedule and venue', async () => {
      const result = firstValueFrom(svc.createApplicantBatch('Batch 2'));
      take(http, 'GET', `${P}/exam-batches`).flush(paged([batchDto()]));
      const post = take(http, 'POST', `${P}/exam-batches`);
      expect(post.request.body).toMatchObject({ batchName: 'Batch 2', venue: 'To be announced', status: 'Upcoming' });
      expect(post.request.body.examSchedule).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00$/);
      post.flush({ id: 11 });
      expect((await result)).toMatchObject({ id: '11', name: 'Batch 2' });
    });

    it('renames a batch by reading it first', async () => {
      const result = firstValueFrom(svc.renameApplicantBatch('10', 'Renamed'));
      take(http, 'GET', `${P}/exam-batches/10`).flush(batchDto());
      const put = take(http, 'PUT', `${P}/exam-batches/10`);
      expect(put.request.body).toEqual({ batchName: 'Renamed', examSchedule: '2026-12-20T08:00:00', venue: 'Hall', status: 'Upcoming' });
      put.flush(null);
      expect((await result).name).toBe('Renamed');
    });

    it('shows exams with date and time as the screens expect, and counts passed and failed', async () => {
      const result = firstValueFrom(svc.getExamSchedules());
      take(http, 'GET', `${P}/exam-batches`).flush(paged([batchDto()]));
      take(http, 'GET', `${P}/meap/applicants`).flush(paged([
        applicantDto({ id: 1 }),
        applicantDto({ id: 2, statusRemarks: 'Failed', examResult: 50 }),
        applicantDto({ id: 3, examTotal: 0, statusRemarks: null, status: 'Pending' })
      ]));
      expect((await result)[0]).toMatchObject({
        id: '10', examName: 'Batch 1', dateScheduled: 'Dec 20, 2026', timeOfExam: '8:00 AM', venue: 'Hall', assignedApplicants: 3,
        presentAttendance: 2, passedCount: 1, failedCount: 1, resultsStatus: 'Uploaded', status: 'Upcoming'
      });
    });

    it('turns the exam form date and 12-hour time into the API timestamp', async () => {
      const result = firstValueFrom(svc.createExamSchedule({ examName: 'Entrance Exam', dateScheduled: 'Sept. 20, 2030', timeOfExam: '1:30 PM', venue: 'Hall', passingScore: 75 }));
      const post = take(http, 'POST', `${P}/exam-batches`);
      expect(post.request.body).toEqual({ batchName: 'Entrance Exam', examSchedule: '2030-09-20T13:30:00', venue: 'Hall', status: 'Upcoming' });
      post.flush(null);
      expect(await result).toMatchObject({ examName: 'Entrance Exam', dateScheduled: 'Sep 20, 2030', timeOfExam: '1:30 PM' });
    });

    it('lists only eligible applicants who are not already in the exam and have no result', async () => {
      const result = firstValueFrom(svc.getEligibleForExam('10'));
      take(http, 'GET', `${P}/meap/applicants`).flush(paged([
        applicantDto({ id: 1, examBatchId: 10, examTotal: 0, statusRemarks: null }),
        applicantDto({ id: 2, examBatchId: 11, examTotal: 0, statusRemarks: null }),
        applicantDto({ id: 3, examBatchId: 11, status: 'Pending', examTotal: 0, statusRemarks: null }),
        applicantDto({ id: 4, examBatchId: 11 })
      ]));
      take(http, 'GET', `${P}/exam-batches`).flush(paged([]));
      expect((await result).map((a) => a.id)).toEqual(['2']);
    });

    it('moves applicants into an exam batch, counting the ones that fail', async () => {
      const result = firstValueFrom(svc.assignApplicantsToExam('10', ['1', '2'], 'Room 1'));
      take(http, 'GET', `${P}/meap/applicants/1`).flush(applicantDto({ id: 1, examBatchId: 11 }));
      take(http, 'GET', `${P}/meap/applicants/2`).flush(applicantDto({ id: 2, examBatchId: 11 }));
      const ok = take(http, 'PUT', `${P}/meap/applicants/1`);
      expect(ok.request.body).toMatchObject({ examBatchId: 10 });
      ok.flush(null);
      take(http, 'PUT', `${P}/meap/applicants/2`).flush({}, { status: 500, statusText: 'Server Error' });
      expect(await result).toEqual({ added: 1, skipped: 1 });
    });

    it('lists the attendees of an exam with scores and absences', async () => {
      const result = firstValueFrom(svc.getExamAttendees('10'));
      const req = take(http, 'GET', `${P}/meap/applicants`);
      expect(req.request.params.get('ExamBatchId')).toBe('10');
      req.flush(paged([applicantDto({ id: 1 }), applicantDto({ id: 2, examTotal: 0, examResult: 0, statusRemarks: 'Absent', status: 'Pending' }), applicantDto({ id: 3, examTotal: 0, examResult: 0, statusRemarks: null, status: 'Pending' })]));
      const [a, b, c] = await result;
      expect(a).toMatchObject({ applicantId: '1', applicantName: 'Ana M. Reyes', score: 90, status: 'Present', remarks: 'Passed' });
      expect(b).toMatchObject({ status: 'Absent', score: undefined });
      expect(c).toMatchObject({ status: 'Pending', remarks: 'Pending' });
    });

    it('saves scores out of 100 and promotes the passers to scholars', async () => {
      const result = firstValueFrom(svc.saveExamResults('10', [
        attendee({ applicantId: '1', score: 90, remarks: 'Passed' }),
        attendee({ applicantId: '2', status: 'Absent' }),
        attendee({ applicantId: '3', score: 50, remarks: 'Failed' }),
        attendee({ applicantId: '4', status: 'Pending' })
      ]));
      const one = take(http, 'PATCH', `${P}/meap/applicants/1/exam-result`);
      expect(one.request.body).toEqual({ examResult: 90, examTotal: 100, statusRemarks: 'Passed' });
      one.flush(null);
      const two = take(http, 'PATCH', `${P}/meap/applicants/2/exam-result`);
      expect(two.request.body).toEqual({ examResult: 0, examTotal: 0, statusRemarks: 'Absent' });
      two.flush(null);
      const three = take(http, 'PATCH', `${P}/meap/applicants/3/exam-result`);
      expect(three.request.body).toEqual({ examResult: 50, examTotal: 100, statusRemarks: 'Failed' });
      three.flush(null);
      take(http, 'POST', `${P}/meap/applicants/1/promote-to-scholar`).flush(null);
      expect(await result).toBe(true);
      http.expectNone((r) => r.url.includes('/meap/applicants/4/'));
      http.expectNone((r) => r.url.includes('/meap/applicants/3/promote'));
    });

    it('still succeeds when the server has already promoted a passer', async () => {
      const result = firstValueFrom(svc.saveExamResults('10', [attendee({ applicantId: '1', score: 80, remarks: 'Passed' })]));
      take(http, 'PATCH', `${P}/meap/applicants/1/exam-result`).flush(null);
      take(http, 'POST', `${P}/meap/applicants/1/promote-to-scholar`).flush({ message: 'Already a scholar.' }, { status: 409, statusText: 'Conflict' });
      expect(await result).toBe(true);
    });
  });

  describe('scholars', () => {
    it('lists scholars with the filters as API params', async () => {
      const result = firstValueFrom(svc.getScholars({ status: 'Active', barangay: 'Poblacion' } as never));
      const req = take(http, 'GET', `${P}/meap/scholars`);
      expect(req.request.params.get('Status')).toBe('Active');
      expect(req.request.params.get('Barangay')).toBe('Poblacion');
      req.flush(paged([scholarDto(), scholarDto({ id: 4, status: 'Disqualified', rejectReason: 'Low grades' })]));
      const [a, b] = await result;
      expect(a).toMatchObject({ id: '3', applicantId: '1', name: 'Ana M. Reyes', status: 'Active', examScore: 90, dateStarted: 'Nov 1, 2026' });
      expect(b).toMatchObject({ status: 'Disqualified', disqualification: { reason: 'Low grades' } });
    });

    it('builds the profile timeline from the application and each payout', async () => {
      const result = firstValueFrom(svc.getScholarDetail('3'));
      take(http, 'GET', `${P}/meap/scholars/3`).flush(scholarDto());
      take(http, 'GET', `${P}/meap/scholars/3/payouts`).flush([{ id: 9, scholarId: 3, payoutBatchId: 2, payoutBatchName: '1st Sem', cashAmount: 5000, createdAt: '2027-01-15T09:00:00' }]);
      const s = await result;
      expect(s.timeline).toHaveLength(2);
      expect(s.timeline[0]).toMatchObject({ label: 'Application', status: 'Passed', note: 'Exam score 90/100' });
      expect(s.timeline[1]).toMatchObject({ label: '1st Sem', payoutStatus: 'Released' });
      expect(s.timeline[1].note).toContain('5,000');
    });

    it('still shows the profile when the payouts cannot be loaded', async () => {
      const result = firstValueFrom(svc.getScholarDetail('3'));
      take(http, 'GET', `${P}/meap/scholars/3`).flush(scholarDto());
      take(http, 'GET', `${P}/meap/scholars/3/payouts`).flush({}, { status: 500, statusText: 'Server Error' });
      expect((await result).timeline).toHaveLength(1);
    });

    it('disqualifies with a reason and reinstates', async () => {
      const dq = firstValueFrom(svc.disqualifyScholar('3', 'Not enough units'));
      const patch = take(http, 'PATCH', `${P}/meap/scholars/3/status`);
      expect(patch.request.body).toEqual({ status: 'Disqualified', rejectReason: 'Not enough units', statusRemarks: 'Not enough units' });
      patch.flush(scholarDto({ status: 'Disqualified', rejectReason: 'Not enough units' }));
      expect(await dq).toMatchObject({ status: 'Disqualified', disqualification: { reason: 'Not enough units' } });

      const back = firstValueFrom(svc.reinstateScholar('3'));
      const reinstate = take(http, 'PATCH', `${P}/meap/scholars/3/status`);
      expect(reinstate.request.body).toEqual({ status: 'Active', rejectReason: null, statusRemarks: null });
      reinstate.flush(scholarDto());
      expect((await back).status).toBe('Active');
    });
  });

  describe('payouts', () => {
    const payoutBatch = { id: 2, batchName: '1st Sem', dateCreated: '2026-12-01T00:00:00', venue: 'Hall', status: 'Upcoming', payoutSchedule: '2031-01-15T09:00:00', totalPayouts: 4 };
    const cash = { id: 9, scholarId: 3, scholarFullName: 'Ana Reyes', scholarBarangay: 'Poblacion', payoutBatchId: 2, payoutBatchName: '1st Sem', createdAt: '2027-01-15T09:00:00', cashAmount: 5000 };

    it('shows payout schedules with date and time as the screens expect', async () => {
      const result = firstValueFrom(svc.getPayoutSchedules());
      take(http, 'GET', `${P}/payout-batches`).flush(paged([payoutBatch]));
      expect((await result)[0]).toMatchObject({ id: '2', payoutName: '1st Sem', dateStarted: 'Jan 15, 2031', timeOfPayout: '9:00 AM', venue: 'Hall', assignedCount: 4, status: 'Upcoming' });
    });

    it('creates a payout schedule from the form date and 12-hour time', async () => {
      const result = firstValueFrom(svc.createPayoutSchedule({ payoutName: '2nd Sem', dateStarted: 'Jul 01, 2031', timeOfPayout: '2:15 PM', venue: 'Gym' }));
      const post = take(http, 'POST', `${P}/payout-batches`);
      expect(post.request.body).toEqual({ batchName: '2nd Sem', payoutSchedule: '2031-07-01T14:15:00', venue: 'Gym', status: 'Upcoming' });
      post.flush(null);
      expect((await result)).toMatchObject({ payoutName: '2nd Sem', dateStarted: 'Jul 1, 2031', timeOfPayout: '2:15 PM' });
    });

    it('offers active scholars who are not already in the payout', async () => {
      const result = firstValueFrom(svc.getEligibleScholarsForPayout('2'));
      take(http, 'GET', `${P}/meap/scholars`).flush(paged([scholarDto({ id: 3 }), scholarDto({ id: 4 }), scholarDto({ id: 5, status: 'Disqualified' })]));
      const taken = take(http, 'GET', `${P}/meap/cash-payouts`);
      expect(taken.request.params.get('PayoutBatchId')).toBe('2');
      taken.flush(paged([{ ...cash, scholarId: 3 }]));
      expect((await result).map((s) => s.id)).toEqual(['4']);
    });

    it('adds scholars to a payout in one batch call, at zero until an amount is saved', async () => {
      const result = firstValueFrom(svc.assignScholarsToPayout('2', ['3', '4']));
      const post = take(http, 'POST', `${P}/meap/cash-payouts/batch`);
      expect(post.request.body).toEqual({ payoutBatchId: 2, items: [{ scholarId: 3, cashAmount: 0 }, { scholarId: 4, cashAmount: 0 }] });
      post.flush(null);
      expect(await result).toEqual({ added: 2, skipped: 0 });
    });

    it('removes a scholar from a payout by deleting their cash payout', async () => {
      const result = firstValueFrom(svc.unassignScholarFromPayout('2', '3'));
      const find = take(http, 'GET', `${P}/meap/cash-payouts`);
      expect(find.request.params.get('PayoutBatchId')).toBe('2');
      expect(find.request.params.get('ScholarId')).toBe('3');
      find.flush(paged([cash]));
      take(http, 'DELETE', `${P}/meap/cash-payouts/9`).flush(null);
      expect(await result).toBe(true);
    });

    it('shows claims and saves only the amount', async () => {
      const claims = firstValueFrom(svc.getPayoutClaims('2'));
      take(http, 'GET', `${P}/meap/cash-payouts`).flush(paged([cash]));
      const [claim] = await claims;
      expect(claim).toMatchObject({ id: '9', payoutId: '2', scholarId: '3', scholarName: 'Ana Reyes', barangay: 'Poblacion', amount: 5000 });

      const save = firstValueFrom(svc.savePayoutClaims('2', [{ ...claim, amount: 6000.4 }]));
      const put = take(http, 'PUT', `${P}/meap/cash-payouts/9`);
      expect(put.request.body).toEqual({ scholarId: 3, payoutBatchId: 2, cashAmount: 6000 });
      put.flush(null);
      expect(await save).toBe(true);
    });

    it('saves nothing and succeeds when there are no claims', async () => {
      expect(await firstValueFrom(svc.savePayoutClaims('2', []))).toBe(true);
    });
  });

  describe('residents', () => {
    it('keeps only what the form needs (never ID or PIN hashes) and loads the list once', async () => {
      const first = firstValueFrom(svc.getResidents());
      take(http, 'GET', P).flush([{
        id: 55, firstName: 'Ana', middleName: null, lastName: 'Reyes', suffix: null, sex: 'Female', gender: null,
        birthDate: '2005-03-04T00:00:00', barangay: 'Poblacion', contactNumber: '0917', email: 'ana@x.com',
        college: 'TSU', seniorHighSchool: 'TNHS', idHash: 'secret-id', pinHash: 'secret-pin'
      }]);
      const list = await first;
      expect(list[0]).toEqual({
        id: 55, name: 'Ana Reyes', firstName: 'Ana', middleName: '', lastName: 'Reyes', suffixName: '', gender: 'Female',
        birthDate: '2005-03-04', barangay: 'Poblacion', contactNumber: '0917', email: 'ana@x.com', school: 'TSU'
      });
      expect(JSON.stringify(list)).not.toContain('secret');

      expect(await firstValueFrom(svc.getResidents())).toEqual(list);
      http.expectNone(() => true);
    });

    it('tries again after a failed load', async () => {
      const bad = failure(firstValueFrom(svc.getResidents()));
      take(http, 'GET', P).flush({}, { status: 500, statusText: 'Server Error' });
      expect(await bad).toBeInstanceOf(ApiRequestError);
      const ok = firstValueFrom(svc.getResidents());
      take(http, 'GET', P).flush([]);
      expect(await ok).toEqual([]);
    });
  });

  describe('dashboard', () => {
    it('combines the API totals with pass rate, barangays and upcoming exams', async () => {
      const result = firstValueFrom(svc.getDashboardStats());
      take(http, 'GET', `${P}/dashboard`).flush({ totalApplicants: 3, activeScholars: 2, applicantsByStatus: [{ status: 'Pending', count: 2 }, { status: 'Eligible', count: 1 }] });
      take(http, 'GET', `${P}/meap/applicants`).flush(paged([
        applicantDto({ id: 1, barangay: 'Poblacion' }),
        applicantDto({ id: 2, barangay: 'Poblacion', statusRemarks: 'Failed', examResult: 40 }),
        applicantDto({ id: 3, barangay: 'San Gavino', examTotal: 0, statusRemarks: null })
      ]));
      take(http, 'GET', `${P}/exam-batches`).flush(paged([batchDto({ id: 1, batchName: 'Old', examSchedule: '2020-01-05T08:00:00' }), batchDto({ id: 2, batchName: 'Future exam', examSchedule: '2099-01-05T08:00:00' })]));
      const s = await result;
      expect(s).toMatchObject({ totalApplicants: 3, totalActiveScholars: 2, examPassRates: 50 });
      expect(s.needsAction.applicationsAwaitingReview).toBe(2);
      expect(s.barangayDistribution[0]).toMatchObject({ barangay: 'Poblacion', count: 2, percentage: 67 });
      expect(s.upcomingExams).toEqual([expect.objectContaining({ id: '2', name: 'Future exam', month: 'Jan', day: '5' })]);
    });
  });

  describe('failures', () => {
    it('turns server errors into errors the screens can read', async () => {
      for (const status of [401, 403, 404, 500]) {
        const p = failure(firstValueFrom(svc.getScholars()));
        take(http, 'GET', `${P}/meap/scholars`).flush({}, { status, statusText: 'Error' });
        const err = await p;
        expect(err).toBeInstanceOf(ApiRequestError);
        expect(toApiError(err).status).toBe(status);
        expect((err as Error).message.length).toBeGreaterThan(0);
      }
    });
  });
});
