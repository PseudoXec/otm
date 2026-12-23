import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of, throwError } from 'rxjs';
import { catchError, defaultIfEmpty, map, shareReplay, switchMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { UploadedFiles } from './uploaded-files.service';
import { ApiClient } from '../api/api-client';
import { ApiRequestError, toApiError } from '../api/api-error';
import { OTM, OtmPaged, isoDay, labelToIso, prettyDate, to12h, to24h } from '../api/otm';
import {
  Applicant, ApplicantBatch, ApplicantDocKey, ApplicantFilters, DashboardStats, ExamAttendee, ExamSchedule, PayoutClaim,
  PayoutSchedule, Scholar, ScholarFilters
} from '../models/scholarship.models';

export type { ApplicantFilters, ScholarFilters } from '../models/scholarship.models';

/* ─── Shapes the real API uses (see v1.json) ─── */
interface ApplicantDto {
  id: number; citizenId?: number; examId?: number | null; room?: string | null; attendance?: string | null; passed?: boolean | null;
  documents?: Partial<Record<ApplicantDocKey, string | null>> | null; firstName: string; middleName?: string | null; lastName: string;
  suffixName?: string | null; birthDate: string; gender: string; school: string; course: string; yearLevel: string;
  barangay: string; dateApplied?: string | null; status?: string; contactNumber: string; email: string;
  statusRemarks?: string | null; rejectReason?: string | null; notes?: string | null; examResult?: number; examTotal?: number;
}
interface ScholarDto extends Omit<ApplicantDto, 'documents'> { applicationId: number; startDate?: string | null }
interface BatchDto {
  id: number; examName?: string; payoutName?: string; passingScore?: number; rooms?: string[] | null; claimedCount?: number; onHoldCount?: number; dateCreated: string; venue: string; status: string; totalApplicants?: number;
  examSchedule?: string; payoutSchedule?: string; totalPayouts?: number; totalCashDisbursed?: number;
}
interface CashPayoutDto {
  id: number; scholarId: number; scholarFullName?: string | null; scholarBarangay?: string | null; payoutId: number; scholarSchool?: string | null; scholarYearLevel?: string | null;
  payoutName?: string | null; createdAt: string; cashAmount: number; claimStatus?: string | null; holdReason?: string | null;
  reportOfGradeFile?: string | null; corFile?: string | null;
}
interface StatusCount { status: string; count: number }
interface OtmDashboardDto { totalApplicants: number; applicantsByStatus: StatusCount[]; activeScholars: number }

type ExamPayload = { examName: string; dateScheduled: string; timeOfExam: string; venue: string; passingScore: number };
type PayoutPayload = { payoutName: string; dateStarted: string; timeOfPayout: string; venue: string };
type AssignResult = { added: number; skipped: number };

const DOC_KEYS: ApplicantDocKey[] = ['reportOfGrade', 'grade12Id', 'goodMoral', 'indigency'];
const claimStatusOf = (s?: string | null): PayoutClaim['claimStatus'] => {
  const v = (s ?? '').toLowerCase();
  return v.includes('hold') ? 'On Hold' : v === 'claimed' ? 'Claimed' : 'Not Claimed';
};
const PALETTE = ['#4777C5', '#38845B', '#B64B79', '#8062BC', '#C98A2B', '#2F8F9D', '#718096', '#C0574B'];
const fullName = (d: { firstName: string; middleName?: string | null; lastName: string; suffixName?: string | null }) =>
  [d.firstName, d.middleName ? `${d.middleName.charAt(0).toUpperCase()}.` : '', d.lastName, d.suffixName].filter(Boolean).join(' ');
/** "2026-12-20T08:00:00" -> "8:00 AM" (the screens show 12-hour times). */
const timeOf = (dt?: string | null) => (dt && dt.length >= 16 ? to12h(dt.slice(11, 16)) : '');
/** The forms send "Sept. 20, 2026" and "8:00 AM"; the API wants "2026-09-20T08:00:00". */
const stamp = (date: string, time: string) => `${labelToIso(date)}T${to24h(time) || '00:00'}:00`;

function batchStatus(s: string | undefined, iso: string): 'Upcoming' | 'In Progress' | 'Completed' {
  const v = (s ?? '').toLowerCase();
  if (v.includes('progress') || v.includes('ongoing')) return 'In Progress';
  if (v.includes('complete') || v.includes('done') || v.includes('closed')) return 'Completed';
  if (v.includes('upcoming') || v.includes('schedul') || v.includes('pending') || v.includes('open')) return 'Upcoming';
  const today = new Date().toISOString().slice(0, 10);
  return iso && iso < today ? 'Completed' : 'Upcoming';
}
function applicantStatus(s?: string): Applicant['status'] {
  const v = (s ?? '').toLowerCase();
  if (v.includes('reject')) return 'Rejected';
  if (v.includes('eligible') || v.includes('approve') || v.includes('passed') || v.includes('failed') || v.includes('exam')) return 'Eligible for Examination';
  return 'Pending Review';
}
/** Uses the saved result; older records only have it in the status text. */
function resultOf(d: Pick<ApplicantDto, 'status' | 'statusRemarks' | 'passed' | 'examTotal' | 'attendance'>): 'Passed' | 'Failed' | undefined {
  if (d.attendance === 'Absent') return undefined;
  if ((d.examTotal ?? 0) > 0 && typeof d.passed === 'boolean') return d.passed ? 'Passed' : 'Failed';
  const t = `${d.status ?? ''} ${d.statusRemarks ?? ''}`.toLowerCase();
  if (t.includes('passed')) return 'Passed';
  if (t.includes('failed')) return 'Failed';
  return undefined;
}

/**
 * Every scholarship HTTP call lives here (/api/Otm). Exam and payout schedules are /exams and /payouts.
 * A failed call throws an `ApiRequestError` with the server's readable message.
 */
@Injectable({ providedIn: 'root' })
export class ScholarshipDataService {
  private readonly api = inject(ApiClient);
  private readonly files = inject(UploadedFiles);

  private call<T>(o: Observable<T>): Observable<T> {
    return o.pipe(catchError((e) => throwError(() => new ApiRequestError(toApiError(e)))));
  }
  /** Reads every page of a list (100 per page, at most 10 pages). */
  private all<D>(path: string, params: Record<string, string | number | boolean | undefined> = {}): Observable<D[]> {
    const page = (n: number) => this.api.get<OtmPaged<D>>(`${OTM}${path}`, { ...params, PageNumber: n, PageSize: 100 });
    return page(1).pipe(
      switchMap((first) => {
        const last = Math.min(first.totalPages ?? 1, 10);
        const rest = Array.from({ length: Math.max(0, last - 1) }, (_, i) => page(i + 2));
        return rest.length ? forkJoin(rest).pipe(map((r) => [first, ...r])) : of([first]);
      }),
      map((pages) => pages.flatMap((p) => p.items ?? []))
    );
  }
  private batches(kind: 'exams' | 'payouts'): Observable<BatchDto[]> {
    return this.all<BatchDto>(`/${kind}`);
  }

  /* ── Mappers ── */
  private applicant(d: ApplicantDto, batchNames: Map<number, string>, scholarIds?: Map<number, string>): Applicant {
    const docs = d.documents ?? {};
    const documentFiles = Object.fromEntries(DOC_KEYS.filter((k) => docs[k]).map((k) => [k, this.files.nameOf(docs[k]!)]));
    const count = Object.keys(documentFiles).length;
    return {
      id: String(d.id), refNo: `APP-${String(d.id).padStart(5, '0')}`, batchId: d.examId ? String(d.examId) : '',
      batchName: batchNames.get(d.examId ?? 0), name: fullName(d),
      firstName: d.firstName, middleName: d.middleName ?? '', lastName: d.lastName, suffixName: d.suffixName ?? '',
      gender: d.gender, birthDate: isoDay(d.birthDate), course: d.course, yearLevel: d.yearLevel, school: d.school, barangay: d.barangay,
      dateApplied: prettyDate(isoDay(d.dateApplied)), citizenId: d.citizenId || undefined, contactNumber: d.contactNumber, email: d.email,
      documentsStatus: count === DOC_KEYS.length ? 'Complete' : count ? 'Incomplete' : 'Pending',
      documents: { reportOfGrade: !!docs.reportOfGrade, grade12Id: !!docs.grade12Id, goodMoral: !!docs.goodMoral, indigency: !!docs.indigency },
      documentFiles,
      status: applicantStatus(d.status), notes: d.notes ?? undefined,
      examResult: (d.examTotal ?? 0) > 0 || resultOf(d) ? resultOf(d) : undefined,
      scholarId: scholarIds?.get(d.id)
    };
  }
  private payoutOf(d: BatchDto): PayoutSchedule {
    const iso = isoDay(d.payoutSchedule);
    return {
      id: String(d.id), payoutName: d.payoutName ?? '', dateStarted: prettyDate(iso), timeOfPayout: timeOf(d.payoutSchedule), venue: d.venue,
      assignedCount: d.totalPayouts ?? 0, claimedCount: d.claimedCount ?? 0, onHoldCount: d.onHoldCount ?? 0, status: batchStatus(d.status, iso)
    };
  }
  private examOf(d: BatchDto, people: ApplicantDto[]): ExamSchedule {
    const iso = isoDay(d.examSchedule);
    const mine = people.filter((p) => p.examId === d.id);
    const scored = mine.filter((p) => (p.examTotal ?? 0) > 0);
    const passed = mine.filter((p) => resultOf(p) === 'Passed').length;
    const failed = mine.filter((p) => resultOf(p) === 'Failed').length;
    return {
      id: String(d.id), examName: d.examName ?? '', dateScheduled: prettyDate(iso), timeOfExam: timeOf(d.examSchedule), venue: d.venue,
      roomsCount: new Set(mine.map((p) => p.room).filter(Boolean)).size, assignedApplicants: d.totalApplicants ?? mine.length, presentAttendance: mine.filter((p) => p.attendance === 'Present').length,
      passingScore: d.passingScore ?? 75,
      passedCount: passed, failedCount: failed,
      resultsStatus: scored.length === 0 ? 'Pending' : scored.length < mine.length ? 'Uploaded' : 'Completed',
      status: batchStatus(d.status, iso)
    };
  }
  private scholar(d: ScholarDto): Scholar {
    const status = (d.status ?? '').toLowerCase();
    const out: Scholar['status'] = status.includes('disqual') ? 'Disqualified' : status.includes('complete') ? 'Completed' : 'Active';
    return {
      id: String(d.id), applicantId: String(d.applicationId), name: fullName(d), school: d.school, yearLevel: d.yearLevel,
      barangay: d.barangay, dateStarted: prettyDate(isoDay(d.startDate ?? d.dateApplied)), batchId: d.examId ? String(d.examId) : undefined, email: d.email, contactNumber: d.contactNumber, status: out,
      disqualification: out === 'Disqualified' ? { reason: d.rejectReason || d.statusRemarks || '', date: '' } : undefined,
      gradeRequirement: 'Under Review', examScore: (d.examTotal ?? 0) > 0 ? d.examResult : undefined,
      documentsComplied: { applicationRequirements: false, reportOfGrade: false, identificationCard: false, goodMoral: false, certificateOfIndigency: false },
      timeline: []
    };
  }
  private claim(d: CashPayoutDto): PayoutClaim {
    return {
      id: String(d.id), payoutId: String(d.payoutId), scholarId: String(d.scholarId), scholarName: d.scholarFullName ?? '',
      school: d.scholarSchool ?? '', yearLevel: d.scholarYearLevel ?? '', barangay: d.scholarBarangay ?? '', amount: d.cashAmount,
      reportOfGradeFile: d.reportOfGradeFile ? this.files.nameOf(d.reportOfGradeFile) : undefined,
      corFile: d.corFile ? this.files.nameOf(d.corFile) : undefined,
      eligibilityStatus: d.reportOfGradeFile && d.corFile ? 'Eligible' : 'Pending Review',
      claimStatus: claimStatusOf(d.claimStatus)
    };
  }
  private applicantBody(a: Partial<Applicant>, base?: ApplicantDto): ApplicantDto {
    const set = <K extends keyof ApplicantDto>(k: K, v: ApplicantDto[K] | undefined) => (v !== undefined ? { [k]: v } : {});
    return {
      ...(base ?? ({ id: 0, birthDate: '', gender: '', course: '', yearLevel: '' } as ApplicantDto)),
      examId: a.batchId ? Number(a.batchId) : base?.examId ?? null,
      ...set('firstName', a.firstName), ...set('lastName', a.lastName),
      ...set('middleName', a.middleName === undefined ? undefined : a.middleName || null),
      ...set('suffixName', a.suffixName === undefined ? undefined : a.suffixName || null),
      ...set('gender', a.gender), ...set('birthDate', a.birthDate), ...set('course', a.course), ...set('yearLevel', a.yearLevel),
      ...set('school', a.school), ...set('barangay', a.barangay), ...set('contactNumber', a.contactNumber), ...set('email', a.email),
      ...set('notes', a.notes), ...set('dateApplied', labelToIso(a.dateApplied) || undefined), ...set('citizenId', a.citizenId), ...set('status', a.status)
    } as ApplicantDto;
  }
  /** Uploads any newly picked documents, then returns the body with their stored references. */
  private withDocuments(body: ApplicantDto, files?: Applicant['documentFiles']): Observable<ApplicantDto> {
    if (files === undefined) return of(body);
    return forkJoin(DOC_KEYS.map((k) => this.files.store(files[k]))).pipe(
      map((refs) => ({ ...body, documents: Object.fromEntries(DOC_KEYS.map((k, i) => [k, refs[i]])) }))
    );
  }
  private getApplicantDto(id: string): Observable<ApplicantDto> {
    return this.api.get<ApplicantDto>(`${OTM}/meap/applicants/${encodeURIComponent(id)}`);
  }
  private nameMap(): Observable<Map<number, string>> {
    return this.batches('exams').pipe(map((b) => new Map(b.map((x) => [x.id, x.examName ?? '']))), catchError(() => of(new Map<number, string>())));
  }


  /* ── Applicants ── */
  /** Exam schedules as filter choices, with their applicant counts. */
  getApplicantBatches(): Observable<ApplicantBatch[]> {
    return this.call(
      forkJoin({ b: this.batches('exams'), p: this.all<ApplicantDto>('/meap/applicants') }).pipe(
        map(({ b, p }) =>
          b.map((x) => {
            const mine = p.filter((a) => a.examId === x.id);
            const st = (a: ApplicantDto) => applicantStatus(a.status);
            return {
              id: String(x.id), name: x.examName ?? '', createdAt: prettyDate(isoDay(x.dateCreated)), applicantCount: x.totalApplicants ?? mine.length,
              pendingCount: mine.filter((a) => st(a) === 'Pending Review').length,
              eligibleCount: mine.filter((a) => st(a) === 'Eligible for Examination').length,
              rejectedCount: mine.filter((a) => st(a) === 'Rejected').length,
              readyToApproveCount: mine.filter((a) => st(a) === 'Pending Review' && DOC_KEYS.every((k) => a.documents?.[k])).length
            };
          })
        )
      )
    );
  }
  getApplicants(filters?: ApplicantFilters): Observable<Applicant[]> {
    const params = { Barangay: filters?.barangay || undefined, Status: filters?.status || undefined, ExamId: filters?.batchId || undefined, SearchTerm: filters?.search?.trim() || undefined };
    return this.call(
      forkJoin({ rows: this.all<ApplicantDto>('/meap/applicants', params), names: this.nameMap(), scholars: this.all<ScholarDto>('/meap/scholars').pipe(catchError(() => of([] as ScholarDto[]))) }).pipe(
        map(({ rows, names, scholars }) => {
          const sch = new Map(scholars.map((s) => [s.applicationId, String(s.id)]));
          return rows.map((r) => this.applicant(r, names, sch));
        })
      )
    );
  }
  createApplicant(payload: Omit<Applicant, 'id' | 'refNo' | 'batchName' | 'examResult' | 'scholarId'>): Observable<Applicant> {
    return this.call(
      this.withDocuments(this.applicantBody(payload), payload.documentFiles).pipe(
        switchMap((body) => this.api.post<ApplicantDto | null>(`${OTM}/meap/applicants`, body).pipe(map((d) => this.applicant(d ?? body, new Map()))))
      )
    );
  }
  updateApplicantStatus(id: string, status: Applicant['status']): Observable<Applicant> {
    return this.call(
      this.api.patch<ApplicantDto>(`${OTM}/meap/applicants/${encodeURIComponent(id)}/status`, { status }).pipe(map((d) => this.applicant(d, new Map())))
    );
  }
  updateApplicant(id: string, payload: Partial<Omit<Applicant, 'id' | 'refNo' | 'status'>>): Observable<Applicant> {
    return this.call(
      this.getApplicantDto(id).pipe(
        switchMap((cur) => this.withDocuments(this.applicantBody(payload, cur), payload.documentFiles)),
        switchMap((body) => this.api.put<ApplicantDto | null>(`${OTM}/meap/applicants/${encodeURIComponent(id)}`, body).pipe(map((d) => this.applicant(d ?? body, new Map()))))
      )
    );
  }
  deleteApplicant(id: string): Observable<boolean> {
    return this.call(this.api.delete<void>(`${OTM}/meap/applicants/${encodeURIComponent(id)}`).pipe(map(() => true)));
  }

  /* ── Exams ── */
  getExamSchedules(): Observable<ExamSchedule[]> {
    return this.call(forkJoin({ b: this.batches('exams'), p: this.all<ApplicantDto>('/meap/applicants') }).pipe(map(({ b, p }) => b.map((x) => this.examOf(x, p)))));
  }
  createExamSchedule(payload: ExamPayload): Observable<ExamSchedule> {
    const body = { examName: payload.examName, examSchedule: stamp(payload.dateScheduled, payload.timeOfExam), venue: payload.venue, passingScore: payload.passingScore, status: 'Upcoming' };
    return this.call(this.api.post<BatchDto | null>(`${OTM}/exams`, body).pipe(map((d) => this.examOf({ id: 0, dateCreated: '', ...body, ...(d ?? {}) } as BatchDto, []))));
  }
  updateExamSchedule(examId: string, payload: ExamPayload): Observable<ExamSchedule> {
    const body = { examName: payload.examName, examSchedule: stamp(payload.dateScheduled, payload.timeOfExam), venue: payload.venue, passingScore: payload.passingScore, status: 'Upcoming' };
    return this.call(
      this.api.get<BatchDto>(`${OTM}/exams/${encodeURIComponent(examId)}`).pipe(
        switchMap((cur) => this.api.put<BatchDto | null>(`${OTM}/exams/${encodeURIComponent(examId)}`, { ...body, status: cur.status, rooms: cur.rooms ?? [] }).pipe(
          map((d) => this.examOf({ ...cur, ...body, status: cur.status, ...(d ?? {}) }, []))
        ))
      )
    );
  }
  deleteExamSchedule(examId: string): Observable<boolean> {
    return this.call(this.api.delete<void>(`${OTM}/exams/${encodeURIComponent(examId)}`).pipe(map(() => true)));
  }
  getEligibleForExam(examId: string): Observable<Applicant[]> {
    return this.call(
      forkJoin({ rows: this.all<ApplicantDto>('/meap/applicants'), names: this.nameMap() }).pipe(
        map(({ rows, names }) => rows.filter((r) => applicantStatus(r.status) === 'Eligible for Examination' && String(r.examId) !== examId && !resultOf(r)).map((r) => this.applicant(r, names)))
      )
    );
  }
  /** Adds a newly typed room name to the exam schedule's room list. */
  private addRoom(examId: string, room: string): Observable<unknown> {
    const url = `${OTM}/exams/${encodeURIComponent(examId)}`;
    return this.api.get<BatchDto>(url).pipe(
      switchMap((e) => (!room || e.rooms?.includes(room) ? of(null) : this.api.put(url, {
        examName: e.examName, examSchedule: e.examSchedule, venue: e.venue, status: e.status, passingScore: e.passingScore, rooms: [...(e.rooms ?? []), room]
      })))
    );
  }
  private countOk(calls: Observable<unknown>[]): Observable<number> {
    return forkJoin(calls.map((c) => c.pipe(map(() => 1), catchError(() => of(0))))).pipe(map((r) => r.reduce<number>((n, v) => n + v, 0)));
  }
  assignApplicantsToExam(examId: string, applicantIds: string[], room: string): Observable<AssignResult> {
    if (!applicantIds.length) return of({ added: 0, skipped: 0 });
    const calls = applicantIds.map((id) =>
      this.getApplicantDto(id).pipe(
        switchMap((cur) => this.api.put(`${OTM}/meap/applicants/${encodeURIComponent(id)}`, { ...cur, examId: Number(examId), room, attendance: 'Pending' }))
      )
    );
    return this.call(this.addRoom(examId, room).pipe(switchMap(() => this.countOk(calls)), map((added) => ({ added, skipped: calls.length - added }))));
  }
  unassignApplicantFromExam(_examId: string, applicantId: string): Observable<boolean> {
    return this.call(
      this.getApplicantDto(applicantId).pipe(
        switchMap((cur) => this.api.put(`${OTM}/meap/applicants/${encodeURIComponent(applicantId)}`, { ...cur, examId: null, room: null, attendance: null })),
        map(() => true)
      )
    );
  }
  assignExamRoom(examId: string, attendeeIds: string[], room: string): Observable<number> {
    if (!attendeeIds.length) return of(0);
    const calls = attendeeIds.map((id) =>
      this.getApplicantDto(id).pipe(
        switchMap((cur) => this.api.patch(`${OTM}/meap/applicants/${encodeURIComponent(id)}/attendance`, { attendance: cur.attendance ?? 'Pending', room }))
      )
    );
    return this.call(this.addRoom(examId, room).pipe(switchMap(() => this.countOk(calls))));
  }
  getExamAttendees(examId: string): Observable<ExamAttendee[]> {
    return this.call(
      this.all<ApplicantDto>('/meap/applicants', { ExamId: examId }).pipe(
        map((rows) =>
          rows.map((r): ExamAttendee => {
            const scored = (r.examTotal ?? 0) > 0;
            const absent = r.attendance === 'Absent';
            return {
              id: String(r.id), examId, applicantId: String(r.id), applicantName: fullName(r), school: r.school, barangay: r.barangay, room: r.room ?? '',
              score: scored && !absent ? r.examResult : undefined, status: absent ? 'Absent' : r.attendance === 'Present' || scored ? 'Present' : 'Pending',
              remarks: resultOf(r) ?? 'Pending'
            };
          })
        )
      )
    );
  }
  /** Scores go out of 100. Passed / Failed is written into the status remarks. */
  saveExamResults(_examId: string, incoming: ExamAttendee[]): Observable<boolean> {
    const calls = incoming
      .filter((a) => a.status !== 'Pending' || a.score !== undefined)
      .map((a) => {
        const absent = a.status === 'Absent';
        const url = `${OTM}/meap/applicants/${encodeURIComponent(a.applicantId)}`;
        const body = {
          examResult: absent ? 0 : Math.round(a.score ?? 0), examTotal: absent || a.score === undefined ? 0 : 100,
          passed: !absent && a.remarks === 'Passed', statusRemarks: absent ? 'Absent' : a.remarks === 'Pending' ? null : a.remarks
        };
        return this.api.patch(`${url}/exam-result`, body).pipe(switchMap(() => this.api.patch(`${url}/attendance`, { attendance: a.status, room: a.room || null })));
      });
    // A passer becomes a scholar through the API's promote endpoint (an applicant already promoted is skipped).
    const promote = incoming
      .filter((a) => a.remarks === 'Passed' && a.status !== 'Absent')
      .map((a) => this.api.post(`${OTM}/meap/applicants/${encodeURIComponent(a.applicantId)}/promote-to-scholar`, {}).pipe(catchError(() => of(null))));
    return this.call(
      forkJoin(calls).pipe(
        defaultIfEmpty([]),
        switchMap(() => (promote.length ? forkJoin(promote) : of([]))),
        map(() => true)
      )
    );
  }

  /* ── Scholars ── */
  getScholars(filters?: ScholarFilters): Observable<Scholar[]> {
    const params = { Barangay: filters?.barangay || undefined, Status: filters?.status || undefined, SearchTerm: filters?.search?.trim() || undefined };
    return this.call(this.all<ScholarDto>('/meap/scholars', params).pipe(map((r) => r.map((d) => this.scholar(d)))));
  }
  getScholarDetail(id: string): Observable<Scholar> {
    return this.call(
      forkJoin({
        s: this.api.get<ScholarDto>(`${OTM}/meap/scholars/${encodeURIComponent(id)}`),
        pay: this.api.get<CashPayoutDto[]>(`${OTM}/meap/scholars/${encodeURIComponent(id)}/payouts`).pipe(catchError(() => of([] as CashPayoutDto[])))
      }).pipe(
        map(({ s, pay }) => {
          const base = this.scholar(s);
          base.timeline = [
            { id: 'application', kind: 'application', label: 'Application', status: 'Passed', note: (s.examTotal ?? 0) > 0 ? `Exam score ${s.examResult}/${s.examTotal}` : undefined },
            ...pay.map((p) => ({
              id: `payout-${p.id}`, kind: 'semester' as const, label: p.payoutName ?? 'Payout', status: claimStatusOf(p.claimStatus) === 'Claimed' ? ('Passed' as const) : ('Pending' as const),
              note: `₱${p.cashAmount.toLocaleString('en-PH')}`, payoutName: p.payoutName ?? undefined,
              payoutStatus: claimStatusOf(p.claimStatus) === 'Claimed' ? ('Released' as const) : claimStatusOf(p.claimStatus) === 'On Hold' ? ('On Hold' as const) : ('Pending' as const),
              docs: [['Report of grade', p.reportOfGradeFile], ['COR', p.corFile]].map(([label, ref]) => ({ label: label as string, ok: !!ref, file: ref ? this.files.nameOf(ref) : undefined }))
            }))
          ];
          return base;
        })
      )
    );
  }
  disqualifyScholar(id: string, reason: string): Observable<Scholar> {
    return this.call(this.api.patch<ScholarDto>(`${OTM}/meap/scholars/${encodeURIComponent(id)}/status`, { status: 'Disqualified', rejectReason: reason, statusRemarks: reason }).pipe(map((d) => this.scholar(d))));
  }
  reinstateScholar(id: string): Observable<Scholar> {
    return this.call(this.api.patch<ScholarDto>(`${OTM}/meap/scholars/${encodeURIComponent(id)}/status`, { status: 'Active', rejectReason: null, statusRemarks: null }).pipe(map((d) => this.scholar(d))));
  }

  /**
   * Where a stored document opens from. Today the screens only keep file names, so this builds a link
   * from the name; swap it for the real file link once uploads exist. Every document link uses it.
   */
  documentUrl(fileName: string): string {
    return this.files.urlFor(fileName) ?? `${environment.apiBaseUrl}${OTM}/files/`;
  }

  /* ── Payouts ── */
  getPayoutSchedules(): Observable<PayoutSchedule[]> {
    return this.call(this.batches('payouts').pipe(map((b) => b.map((x) => this.payoutOf(x)))));
  }
  createPayoutSchedule(payload: PayoutPayload): Observable<PayoutSchedule> {
    const body = { payoutName: payload.payoutName, payoutSchedule: stamp(payload.dateStarted, payload.timeOfPayout), venue: payload.venue, status: 'Upcoming' };
    return this.call(this.api.post<BatchDto | null>(`${OTM}/payouts`, body).pipe(map((d) => this.payoutOf({ id: 0, dateCreated: '', ...body, ...(d ?? {}) } as BatchDto))));
  }
  updatePayoutSchedule(payoutId: string, payload: PayoutPayload): Observable<PayoutSchedule> {
    const body = { payoutName: payload.payoutName, payoutSchedule: stamp(payload.dateStarted, payload.timeOfPayout), venue: payload.venue };
    return this.call(
      this.api.get<BatchDto>(`${OTM}/payouts/${encodeURIComponent(payoutId)}`).pipe(
        switchMap((cur) => this.api.put<BatchDto | null>(`${OTM}/payouts/${encodeURIComponent(payoutId)}`, { ...body, status: cur.status }).pipe(
          map((d) => this.payoutOf({ ...cur, ...body, ...(d ?? {}) }))
        ))
      )
    );
  }
  deletePayoutSchedule(payoutId: string): Observable<boolean> {
    return this.call(this.api.delete<void>(`${OTM}/payouts/${encodeURIComponent(payoutId)}`).pipe(map(() => true)));
  }
  getEligibleScholarsForPayout(payoutId: string): Observable<Scholar[]> {
    return this.call(
      forkJoin({ s: this.all<ScholarDto>('/meap/scholars'), p: this.all<CashPayoutDto>('/meap/cash-payouts', { PayoutId: payoutId }) }).pipe(
        map(({ s, p }) => {
          const taken = new Set(p.map((x) => x.scholarId));
          return s.map((d) => this.scholar(d)).filter((x) => x.status === 'Active' && !taken.has(Number(x.id)));
        })
      )
    );
  }
  /** The API needs an amount for every payout. It is created at 0 here and set when the claims are saved. */
  assignScholarsToPayout(payoutId: string, scholarIds: string[]): Observable<AssignResult> {
    if (!scholarIds.length) return of({ added: 0, skipped: 0 });
    return this.call(
      this.api.post<{ createdCount?: number } | null>(`${OTM}/payouts/${encodeURIComponent(payoutId)}/assign-scholars`, { items: scholarIds.map((id) => ({ scholarId: Number(id), cashAmount: 0 })) }).pipe(
        map((r) => { const added = r?.createdCount ?? scholarIds.length; return { added, skipped: scholarIds.length - added }; })
      )
    );
  }
  unassignScholarFromPayout(payoutId: string, scholarId: string): Observable<boolean> {
    return this.call(
      this.all<CashPayoutDto>('/meap/cash-payouts', { PayoutId: payoutId, ScholarId: scholarId }).pipe(
        switchMap((rows) => (rows.length ? forkJoin(rows.map((r) => this.api.delete(`${OTM}/meap/cash-payouts/${r.id}`))) : of([]))),
        map(() => true)
      )
    );
  }
  getPayoutClaims(payoutId: string): Observable<PayoutClaim[]> {
    return this.call(this.all<CashPayoutDto>('/meap/cash-payouts', { PayoutId: payoutId }).pipe(map((r) => r.map((d) => this.claim(d)))));
  }
  savePayoutClaims(payoutId: string, incoming: PayoutClaim[]): Observable<boolean> {
    const calls = incoming.map((c) =>
      forkJoin([this.files.store(c.reportOfGradeFile), this.files.store(c.corFile)]).pipe(
        switchMap(([reportOfGradeFile, corFile]) => this.api.put(`${OTM}/meap/cash-payouts/${encodeURIComponent(c.id)}`, {
          scholarId: Number(c.scholarId), payoutId: Number(payoutId), cashAmount: Math.round(c.amount), claimStatus: c.claimStatus, reportOfGradeFile, corFile
        }))
      )
    );
    return this.call(forkJoin(calls).pipe(defaultIfEmpty([]), map(() => true)));
  }

  /* ── Dashboard ── */
  getDashboardStats(): Observable<DashboardStats> {
    return this.call(
      forkJoin({
        d: this.api.get<OtmDashboardDto>(`${OTM}/dashboard`),
        people: this.all<ApplicantDto>('/meap/applicants'),
        exams: this.batches('exams')
      }).pipe(
        map(({ d, people, exams }) => {
          const by = new Map<string, number>();
          people.forEach((p) => by.set(p.barangay, (by.get(p.barangay) ?? 0) + 1));
          const done = people.filter((p) => resultOf(p));
          const passed = done.filter((p) => resultOf(p) === 'Passed').length;
          const today = new Date().toISOString().slice(0, 10);
          const pending = d.applicantsByStatus?.filter((s) => applicantStatus(s.status) === 'Pending Review').reduce((n, s) => n + Number(s.count), 0) ?? 0;
          return {
            totalApplicants: Number(d.totalApplicants), totalActiveScholars: Number(d.activeScholars),
            examPassRates: done.length ? Math.round((passed / done.length) * 100) : 0,
            needsAction: { applicationsAwaitingReview: pending, enrollmentDocsPending: 0, scholarsFlagged: 0, payoutsOnHold: 0 },
            barangayDistribution: [...by.entries()].sort((a, b) => b[1] - a[1]).map(([barangay, count], i) => ({ barangay, count, percentage: Math.round((count / Math.max(1, people.length)) * 100), color: PALETTE[i % PALETTE.length] })),
            upcomingExams: exams.filter((e) => isoDay(e.examSchedule) >= today).sort((a, b) => (a.examSchedule ?? '').localeCompare(b.examSchedule ?? '')).slice(0, 3).map((e) => {
              const dt = new Date(`${isoDay(e.examSchedule)}T00:00:00`);
              return { id: String(e.id), month: dt.toLocaleDateString('en-US', { month: 'short' }), day: String(dt.getDate()), venue: e.venue, name: e.examName ?? '', assignedCount: e.totalApplicants ?? 0 };
            })
          };
        })
      )
    );
  }
}
