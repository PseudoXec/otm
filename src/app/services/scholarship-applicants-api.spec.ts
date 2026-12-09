import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { toApiError } from '../api/api-error';
import { MeapApplicantDto, docFilesOf } from '../api/meap-applicants';
import { ApplicantInput } from '../models/scholarship.models';
import { ScholarshipDataService } from './scholarship-data.service';

const URL = `${environment.apiBaseUrl}/api/Otm/meap/applicants`;

const dto = (over: Partial<MeapApplicantDto> = {}): MeapApplicantDto => ({
  id: 7, citizenId: 0, examBatchId: 0, firstName: 'Juan', middleName: 'Santos', lastName: 'Dela Cruz', suffixName: 'Jr.',
  birthDate: '2006-03-04', gender: 'Male', school: 'TSU', course: 'BSCS', yearLevel: '1st Year', barangay: 'Poblacion',
  dateApplied: '2026-12-09T00:00:00', status: 'Pending Review', contactNumber: '09171234567', email: 'juan@example.com',
  statusRemarks: null, rejectReason: null, notes: null, examResult: 0, examTotal: 0, ...over
});

const input = (over: Partial<ApplicantInput> = {}): ApplicantInput => ({
  firstName: ' Juan ', middleName: '', lastName: 'Dela Cruz', suffixName: '', birthDate: '2006-03-04', gender: 'Male',
  school: 'TSU', course: 'BSCS', yearLevel: '1st Year', barangay: 'Poblacion', dateApplied: '2026-12-09',
  contactNumber: '09171234567', email: 'juan@example.com', documentFiles: {}, ...over
});

describe('ScholarshipDataService - applicants on the real API', () => {
  let svc: ScholarshipDataService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    svc = TestBed.inject(ScholarshipDataService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('walks every page and turns each record into what the screens show', async () => {
    const result = firstValueFrom(svc.getApplicants({ barangay: 'Poblacion', search: ' juan ' }));
    const first = http.expectOne((r) => r.url === URL && r.params.get('PageNumber') === '1');
    expect(first.request.method).toBe('GET');
    expect(first.request.params.get('PageSize')).toBe('100');
    expect(first.request.params.get('Barangay')).toBe('Poblacion');
    expect(first.request.params.get('SearchTerm')).toBe('juan');
    expect(first.request.params.has('Status')).toBe(false);
    first.flush({ items: [dto()], totalCount: 2, pageNumber: 1, totalPages: 2, hasNextPage: true });
    const second = http.expectOne((r) => r.url === URL && r.params.get('PageNumber') === '2');
    second.flush({
      items: [dto({ id: 8, firstName: 'Ana', middleName: null, lastName: 'Reyes', suffixName: null, status: 'Eligible for Examination', examBatchId: 3 })],
      totalCount: 2, pageNumber: 2, totalPages: 2, hasNextPage: false
    });

    const [a, b] = await result;
    expect(a).toMatchObject({
      id: '7', refNo: 'APP-0007', name: 'Juan Santos Dela Cruz Jr.', firstName: 'Juan', birthDate: '2006-03-04',
      dateApplied: 'Dec 09, 2026', status: 'Pending Review', examBatchId: '', documentsStatus: 'Incomplete'
    });
    expect(b).toMatchObject({ name: 'Ana Reyes', status: 'Eligible for Examination', examBatchId: '3' });
  });

  it('reads Passed / Failed as an eligible applicant who sat the exam', async () => {
    const result = firstValueFrom(svc.getApplicants());
    http.expectOne((r) => r.url === URL).flush({
      items: [dto({ status: 'Passed' }), dto({ id: 9, status: 'Failed' })],
      totalCount: 2, pageNumber: 1, totalPages: 1, hasNextPage: false
    });
    const [p, f] = await result;
    expect([p.status, p.examResult, f.status, f.examResult]).toEqual(['Eligible for Examination', 'Passed', 'Eligible for Examination', 'Failed']);
  });

  it('creates an applicant with no batch, as Pending Review, and keeps the picked document names', async () => {
    const result = firstValueFrom(svc.createApplicant(input({ documentFiles: { reportOfGrade: 'grades.pdf' } })));
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({
      firstName: 'Juan', middleName: null, lastName: 'Dela Cruz', suffixName: null, birthDate: '2006-03-04',
      dateApplied: '2026-12-09T00:00:00', status: 'Pending Review', examResult: 0, examTotal: 0
    });
    expect(req.request.body).not.toHaveProperty('batchId');
    expect(req.request.body).not.toHaveProperty('examBatchId');
    expect(req.request.body).not.toHaveProperty('id');
    req.flush(dto());
    const created = await result;
    expect(created.documents.reportOfGrade).toBe(true);
    expect(created.documentsStatus).toBe('Incomplete');
    expect(docFilesOf(7)).toEqual({ reportOfGrade: 'grades.pdf' });
  });

  it('edits by reading the current record first, so the exam batch and status are not wiped', async () => {
    const result = firstValueFrom(svc.updateApplicant('7', input({ school: 'Tarlac State University' })));
    http.expectOne(`${URL}/7`).flush(dto({ examBatchId: 3, status: 'Eligible for Examination', notes: 'keep me', examResult: 80, examTotal: 100 }));
    const put = http.expectOne((r) => r.url === `${URL}/7` && r.method === 'PUT');
    expect(put.request.body).toMatchObject({
      id: 7, school: 'Tarlac State University', examBatchId: 3, status: 'Eligible for Examination',
      notes: 'keep me', examResult: 80, examTotal: 100
    });
    put.flush(dto({ school: 'Tarlac State University', examBatchId: 3 }));
    expect((await result).school).toBe('Tarlac State University');
  });

  it('changes status with PATCH and only sends a reason when rejecting', async () => {
    const eligible = firstValueFrom(svc.updateApplicantStatus('7', 'Eligible for Examination', 'ignored'));
    const r1 = http.expectOne(`${URL}/7/status`);
    expect(r1.request.method).toBe('PATCH');
    expect(r1.request.body).toEqual({ status: 'Eligible for Examination', statusRemarks: null, rejectReason: null });
    r1.flush(dto({ status: 'Eligible for Examination' }));
    expect((await eligible).status).toBe('Eligible for Examination');

    const rejected = firstValueFrom(svc.updateApplicantStatus('7', 'Rejected', 'Missing documents'));
    const r2 = http.expectOne(`${URL}/7/status`);
    expect(r2.request.body).toEqual({ status: 'Rejected', statusRemarks: null, rejectReason: 'Missing documents' });
    r2.flush(dto({ status: 'Rejected' }));
    expect((await rejected).status).toBe('Rejected');
  });

  it('deletes and forgets the stored documents', async () => {
    const created = firstValueFrom(svc.createApplicant(input({ documentFiles: { goodMoral: 'gm.pdf' } })));
    http.expectOne(URL).flush(dto());
    await created;
    const result = firstValueFrom(svc.deleteApplicant('7'));
    const req = http.expectOne(`${URL}/7`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    expect(await result).toBe(true);
    expect(docFilesOf(7)).toEqual({});
  });

  it('puts ASP.NET validation errors on the matching form fields', async () => {
    const result = firstValueFrom(svc.createApplicant(input())).then(() => null, (e: unknown) => e);
    http.expectOne(URL).flush(
      { title: 'One or more validation errors occurred.', status: 400, errors: { FirstName: ['First name is required.'], Email: ['Email is invalid.'] } },
      { status: 400, statusText: 'Bad Request' }
    );
    const err = toApiError(await result);
    expect(err.kind).toBe('validation');
    expect(err.fieldErrors).toEqual({ firstName: ['First name is required.'], email: ['Email is invalid.'] });
  });

  it('shows the server message for a conflict (409)', async () => {
    const result = firstValueFrom(svc.deleteApplicant('7')).then(() => null, (e: unknown) => e);
    http.expectOne(`${URL}/7`).flush({ title: 'Conflict', status: 409, detail: 'Applicant is already a scholar.' }, { status: 409, statusText: 'Conflict' });
    expect(toApiError(await result).message).toBe('Applicant is already a scholar.');
  });
});
