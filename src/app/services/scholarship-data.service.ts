import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of, throwError } from 'rxjs';
import { catchError, defaultIfEmpty, map, shareReplay, switchMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { UploadedFiles } from './uploaded-files.service';
import { ApiClient } from '../api/api-client';
import { ApiRequestError, toApiError } from '../api/api-error';
import { OTM, OtmPaged, isoDay, labelToIso, prettyDate, to12h, to24h } from '../api/otm';
import {
  Applicant, ApplicantBatch, ApplicantFilters, DashboardStats, ExamAttendee, ExamSchedule, PayoutClaim,
  PayoutSchedule, ResidentOption, Scholar, ScholarFilters
} from '../models/scholarship.models';

export type { ApplicantFilters, ScholarFilters } from '../models/scholarship.models';

/* ─── Shapes the real API uses (see v1.json) ─── */
interface ApplicantDto {
  id: number; citizenId?: number; examBatchId: number; firstName: string; middleName?: string | null; lastName: string;
  suffixName?: string | null; birthDate: string; gender: string; school: string; course: string; yearLevel: string;
  barangay: string; dateApplied?: string | null; status?: string; contactNumber: string; email: string;
  statusRemarks?: string | null; rejectReason?: string | null; notes?: string | null; examResult?: number; examTotal?: number;
}
interface ScholarDto extends Omit<ApplicantDto, 'examBatchId'> { applicationId: number }
interface BatchDto {
  id: number; batchName: string; dateCreated: string; venue: string; status: string; totalApplicants?: number;
  examSchedule?: string; payoutSchedule?: string; totalPayouts?: number; totalCashDisbursed?: number;
}
interface CashPayoutDto {
  id: number; scholarId: number; scholarFullName?: string | null; scholarBarangay?: string | null; payoutBatchId: number;
  payoutBatchName?: string | null; createdAt: string; cashAmount: number;
}
interface ResidentDto {
  id: number; firstName: string | null; middleName: string | null; lastName: string | null; suffix: string | null;
  sex: string | null; gender: string | null; birthDate: string | null; barangay: string | null; contactNumber: string | null;
  email: string | null; college: string | null; seniorHighSchool: string | null; highSchool: string | null;
}
interface StatusCount { status: string; count: number }
interface OtmDashboardDto { totalApplicants: number; applicantsByStatus: StatusCount[]; activeScholars: number }

type ExamPayload = { examName: string; dateScheduled: string; timeOfExam: string; venue: string; passingScore: number };
type PayoutPayload = { payoutName: string; dateStarted: string; timeOfPayout: string; venue: string };
type AssignResult = { added: number; skipped: number };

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
/** The API stores the score and the total; Passed / Failed is read from the status or its remarks. */
function resultOf(d: Pick<ApplicantDto, 'status' | 'statusRemarks'>): 'Passed' | 'Failed' | undefined {
  const t = `${d.status ?? ''} ${d.statusRemarks ?? ''}`.toLowerCase();
  if (t.includes('passed')) return 'Passed';
  if (t.includes('failed')) return 'Failed';
  return undefined;
}

/**
 * Every scholarship HTTP call lives here. Components keep calling the same methods; a failed call
 * throws an `ApiRequestError` whose `message` is the server's readable message.
 *
 * Mapping to the real API (/api/Otm): an "applicant batch" and an "exam schedule" are both an
 * exam-batch; an exam attendee is an applicant in that exam-batch; a payout schedule is a
 * payout-batch; a payout claim is a cash payout. See each method for what the API cannot do.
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
  private batches(kind: 'exam-batches' | 'payout-batches'): Observable<BatchDto[]> {
    return this.all<BatchDto>(`/${kind}`);
  }

  /* ── Mappers ── */
  private applicant(d: ApplicantDto, batchNames: Map<number, string>, scholarIds?: Map<number, string>): Applicant {
    return {
      id: String(d.id), refNo: `APP-${String(d.id).padStart(5, '0')}`, batchId: d.examBatchId ? String(d.examBatchId) : '',
      batchName: batchNames.get(d.examBatchId), name: fullName(d),
      firstName: d.firstName, middleName: d.middleName ?? '', lastName: d.lastName, suffixName: d.suffixName ?? '',
      gender: d.gender, birthDate: isoDay(d.birthDate), course: d.course, yearLevel: d.yearLevel, school: d.school, barangay: d.barangay,
      dateApplied: prettyDate(isoDay(d.dateApplied)), citizenId: d.citizenId || undefined, contactNumber: d.contactNumber, email: d.email,
      documentsStatus: 'Pending', // the API has no documents
      documents: { reportOfGrade: false, grade12Id: false, goodMoral: false, indigency: false },
      status: applicantStatus(d.status), notes: d.notes ?? undefined,
      examResult: (d.examTotal ?? 0) > 0 || resultOf(d) ? resultOf(d) : undefined,
      scholarId: scholarIds?.get(d.id)
    };
  }
  private payoutOf(d: BatchDto): PayoutSchedule {
    const iso = isoDay(d.payoutSchedule);
    return {
      id: String(d.id), payoutName: d.batchName, dateStarted: prettyDate(iso), timeOfPayout: timeOf(d.payoutSchedule), venue: d.venue,
      assignedCount: d.totalPayouts ?? 0, claimedCount: d.totalPayouts ?? 0, onHoldCount: 0, status: batchStatus(d.status, iso)
    };
  }
  private examOf(d: BatchDto, people: ApplicantDto[]): ExamSchedule {
    const iso = isoDay(d.examSchedule);
    const mine = people.filter((p) => p.examBatchId === d.id);
    const scored = mine.filter((p) => (p.examTotal ?? 0) > 0);
    const passed = mine.filter((p) => resultOf(p) === 'Passed').length;
    const failed = mine.filter((p) => resultOf(p) === 'Failed').length;
    return {
      id: String(d.id), examName: d.batchName, dateScheduled: prettyDate(iso), timeOfExam: timeOf(d.examSchedule), venue: d.venue,
      roomsCount: 0, assignedApplicants: d.totalApplicants ?? mine.length, presentAttendance: scored.length,
      passingScore: 0, // the API has nowhere to store a passing score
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
      barangay: d.barangay, dateStarted: prettyDate(isoDay(d.dateApplied)), email: d.email, contactNumber: d.contactNumber, status: out,
      disqualification: out === 'Disqualified' ? { reason: d.rejectReason || d.statusRemarks || '', date: '' } : undefined,
      gradeRequirement: 'Under Review', examScore: (d.examTotal ?? 0) > 0 ? d.examResult : undefined,
      documentsComplied: { applicationRequirements: false, reportOfGrade: false, identificationCard: false, goodMoral: false, certificateOfIndigency: false },
      timeline: []
    };
  }
  private claim(d: CashPayoutDto): PayoutClaim {
    return {
      id: String(d.id), payoutId: String(d.payoutBatchId), scholarId: String(d.scholarId), scholarName: d.scholarFullName ?? '',
      school: '', yearLevel: '', barangay: d.scholarBarangay ?? '', amount: d.cashAmount,
      eligibilityStatus: 'Eligible', claimStatus: 'Claimed' // a cash payout record is a payout that was made
    };
  }
  private applicantBody(a: Partial<Applicant>, base?: ApplicantDto): ApplicantDto {
    const set = <K extends keyof ApplicantDto>(k: K, v: ApplicantDto[K] | undefined) => (v !== undefined ? { [k]: v } : {});
    return {
      ...(base ?? ({ id: 0, birthDate: '', gender: '', course: '', yearLevel: '' } as ApplicantDto)),
      examBatchId: a.batchId ? Number(a.batchId) : base?.examBatchId ?? 0,
      ...set('firstName', a.firstName), ...set('lastName', a.lastName),
      ...set('middleName', a.middleName === undefined ? undefined : a.middleName || null),
      ...set('suffixName', a.suffixName === undefined ? undefined : a.suffixName || null),
      ...set('gender', a.gender), ...set('birthDate', a.birthDate), ...set('course', a.course), ...set('yearLevel', a.yearLevel),
      ...set('school', a.school), ...set('barangay', a.barangay), ...set('contactNumber', a.contactNumber), ...set('email', a.email),
      ...set('notes', a.notes), ...set('dateApplied', labelToIso(a.dateApplied) || undefined), ...set('citizenId', a.citizenId), ...set('status', a.status)
    } as ApplicantDto;
  }
  private getApplicantDto(id: string): Observable<ApplicantDto> {
    return this.api.get<ApplicantDto>(`${OTM}/meap/applicants/${encodeURIComponent(id)}`);
  }
  private nameMap(kind: 'exam-batches' | 'payout-batches' = 'exam-batches'): Observable<Map<number, string>> {
    return this.batches(kind).pipe(map((b) => new Map(b.map((x) => [x.id, x.batchName]))), catchError(() => of(new Map<number, string>())));
  }

  /* ── Residents (to link an applicant to a citizen record) ── */
  private residents$?: Observable<ResidentOption[]>;
  /** Loaded once and kept; the list has no search or paging, so the form filters it on screen. */
  getResidents(): Observable<ResidentOption[]> {
    this.residents$ ??= this.call(
      this.api.get<ResidentDto[]>(OTM).pipe(
        map((rows) =>
          rows.map((r): ResidentOption => {
            const sex = (r.sex || r.gender || '').trim().toLowerCase();
            return {
              id: r.id, firstName: r.firstName ?? '', middleName: r.middleName ?? '', lastName: r.lastName ?? '', suffixName: r.suffix ?? '',
              name: [r.firstName, r.middleName, r.lastName, r.suffix].filter(Boolean).join(' '),
              gender: sex.startsWith('m') ? 'Male' : sex.startsWith('f') ? 'Female' : '', birthDate: isoDay(r.birthDate),
              barangay: r.barangay ?? '', contactNumber: r.contactNumber ?? '', email: r.email ?? '',
              school: r.college || r.seniorHighSchool || r.highSchool || ''
            };
          })
        ),
        shareReplay({ bufferSize: 1, refCount: false })
      )
    ).pipe(catchError((e) => { this.residents$ = undefined; return throwError(() => e); }));
    return this.residents$;
  }

  /* ── Application batches (= exam batches) & applicants ── */
  getApplicantBatches(): Observable<ApplicantBatch[]> {
    return this.call(
      forkJoin({ b: this.batches('exam-batches'), p: this.all<ApplicantDto>('/meap/applicants') }).pipe(
        map(({ b, p }) =>
          b.map((x) => {
            const mine = p.filter((a) => a.examBatchId === x.id);
            const st = (a: ApplicantDto) => applicantStatus(a.status);
            return {
              id: String(x.id), name: x.batchName, createdAt: prettyDate(isoDay(x.dateCreated)), applicantCount: x.totalApplicants ?? mine.length,
              pendingCount: mine.filter((a) => st(a) === 'Pending Review').length,
              eligibleCount: mine.filter((a) => st(a) === 'Eligible for Examination').length,
              rejectedCount: mine.filter((a) => st(a) === 'Rejected').length,
              readyToApproveCount: 0 // needs document records, which the API does not have
            };
          })
        )
      )
    );
  }
  createApplicantBatch(name?: string): Observable<ApplicantBatch> {
    const today = new Date().toISOString().slice(0, 10);
    return this.call(
      this.batches('exam-batches').pipe(
        switchMap((existing) => {
          const batchName = name?.trim() || `Batch ${existing.length + 1}`;
          // The API needs a schedule and venue; set a placeholder the staff can edit under Exams.
          return this.api.post<BatchDto | null>(`${OTM}/exam-batches`, { batchName, examSchedule: stamp(today, ''), venue: 'To be announced', status: 'Upcoming' }).pipe(
            map((b) => ({ id: String(b?.id ?? 0), name: batchName, createdAt: prettyDate(today), applicantCount: 0, pendingCount: 0, eligibleCount: 0, rejectedCount: 0, readyToApproveCount: 0 }))
          );
        })
      )
    );
  }
  renameApplicantBatch(id: string, name: string): Observable<ApplicantBatch> {
    return this.call(
      this.api.get<BatchDto>(`${OTM}/exam-batches/${encodeURIComponent(id)}`).pipe(
        switchMap((b) => this.api.put<BatchDto | null>(`${OTM}/exam-batches/${encodeURIComponent(id)}`, { batchName: name, examSchedule: b.examSchedule, venue: b.venue, status: b.status }).pipe(
          map(() => ({ id, name, createdAt: prettyDate(isoDay(b.dateCreated)), applicantCount: b.totalApplicants ?? 0, pendingCount: 0, eligibleCount: 0, rejectedCount: 0, readyToApproveCount: 0 }))
        ))
      )
    );
  }
  deleteApplicantBatch(id: string): Observable<boolean> {
    return this.call(this.api.delete<void>(`${OTM}/exam-batches/${encodeURIComponent(id)}`).pipe(map(() => true)));
  }
  /** Not available: it depends on document records, which the API does not have. */
  approveCompleteInBatch(_batchId: string): Observable<number> {
    return of(0);
  }
  getApplicants(filters?: ApplicantFilters): Observable<Applicant[]> {
    const params = { Barangay: filters?.barangay || undefined, Status: filters?.status || undefined, ExamBatchId: filters?.batchId || undefined, SearchTerm: filters?.search?.trim() || undefined };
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
    const body = this.applicantBody(payload);
    return this.call(this.api.post<ApplicantDto | null>(`${OTM}/meap/applicants`, body).pipe(map((d) => this.applicant(d ?? body, new Map()))));
  }
  updateApplicantStatus(id: string, status: Applicant['status']): Observable<Applicant> {
    return this.call(
      this.api.patch<ApplicantDto>(`${OTM}/meap/applicants/${encodeURIComponent(id)}/status`, { status }).pipe(map((d) => this.applicant(d, new Map())))
    );
  }
  updateApplicant(id: string, payload: Partial<Omit<Applicant, 'id' | 'refNo' | 'status'>>): Observable<Applicant> {
    return this.call(
      this.getApplicantDto(id).pipe(
        switchMap((cur) => {
          const body = this.applicantBody(payload, cur);
          return this.api.put<ApplicantDto | null>(`${OTM}/meap/applicants/${encodeURIComponent(id)}`, body).pipe(map((d) => this.applicant(d ?? body, new Map())));
        })
      )
    );
  }
  deleteApplicant(id: string): Observable<boolean> {
    return this.call(this.api.delete<void>(`${OTM}/meap/applicants/${encodeURIComponent(id)}`).pipe(map(() => true)));
  }

  /* ── Exams (= exam batches) ── */
  getExamSchedules(): Observable<ExamSchedule[]> {
    return this.call(forkJoin({ b: this.batches('exam-batches'), p: this.all<ApplicantDto>('/meap/applicants') }).pipe(map(({ b, p }) => b.map((x) => this.examOf(x, p)))));
  }
  createExamSchedule(payload: ExamPayload): Observable<ExamSchedule> {
    const body = { batchName: payload.examName, examSchedule: stamp(payload.dateScheduled, payload.timeOfExam), venue: payload.venue, status: 'Upcoming' };
    return this.call(this.api.post<BatchDto | null>(`${OTM}/exam-batches`, body).pipe(map((d) => this.examOf({ id: 0, dateCreated: '', ...body, ...(d ?? {}) } as BatchDto, []))));
  }
  updateExamSchedule(examId: string, payload: ExamPayload): Observable<ExamSchedule> {
    const body = { batchName: payload.examName, examSchedule: stamp(payload.dateScheduled, payload.timeOfExam), venue: payload.venue, status: 'Upcoming' };
    return this.call(
      this.api.get<BatchDto>(`${OTM}/exam-batches/${encodeURIComponent(examId)}`).pipe(
        switchMap((cur) => this.api.put<BatchDto | null>(`${OTM}/exam-batches/${encodeURIComponent(examId)}`, { ...body, status: cur.status }).pipe(
          map((d) => this.examOf({ ...cur, ...body, status: cur.status, ...(d ?? {}) }, []))
        ))
      )
    );
  }
  deleteExamSchedule(examId: string): Observable<boolean> {
    return this.call(this.api.delete<void>(`${OTM}/exam-batches/${encodeURIComponent(examId)}`).pipe(map(() => true)));
  }
  getEligibleForExam(examId: string): Observable<Applicant[]> {
    return this.call(
      forkJoin({ rows: this.all<ApplicantDto>('/meap/applicants'), names: this.nameMap() }).pipe(
        map(({ rows, names }) => rows.filter((r) => applicantStatus(r.status) === 'Eligible for Examination' && String(r.examBatchId) !== examId && !resultOf(r)).map((r) => this.applicant(r, names)))
      )
    );
  }
  /** An applicant belongs to one exam batch, so assigning moves them into it. Rooms are not stored by the API. */
  assignApplicantsToExam(examId: string, applicantIds: string[], _room: string): Observable<AssignResult> {
    if (!applicantIds.length) return of({ added: 0, skipped: 0 });
    return this.call(
      forkJoin(
        applicantIds.map((id) =>
          this.getApplicantDto(id).pipe(
            switchMap((cur) => this.api.put(`${OTM}/meap/applicants/${encodeURIComponent(id)}`, { ...cur, examBatchId: Number(examId) })),
            map(() => 1),
            catchError(() => of(0))
          )
        )
      ).pipe(map((r) => { const added = r.reduce<number>((n, v) => n + v, 0); return { added, skipped: r.length - added }; }))
    );
  }
  unassignApplicantFromExam(_examId: string, applicantId: string): Observable<boolean> {
    return this.call(
      this.getApplicantDto(applicantId).pipe(
        switchMap((cur) => this.api.put(`${OTM}/meap/applicants/${encodeURIComponent(applicantId)}`, { ...cur, examBatchId: 0 })),
        map(() => true)
      )
    );
  }
  /** Not available: the API has no exam rooms. */
  assignExamRoom(_examId: string, _attendeeIds: string[], _room: string): Observable<number> {
    return of(0);
  }
  getExamAttendees(examId: string): Observable<ExamAttendee[]> {
    return this.call(
      this.all<ApplicantDto>('/meap/applicants', { ExamBatchId: examId }).pipe(
        map((rows) =>
          rows.map((r): ExamAttendee => {
            const scored = (r.examTotal ?? 0) > 0;
            const absent = (r.statusRemarks ?? '').toLowerCase() === 'absent';
            return {
              id: String(r.id), examId, applicantId: String(r.id), applicantName: fullName(r), school: r.school, barangay: r.barangay, room: '',
              score: scored ? r.examResult : undefined, status: absent ? 'Absent' : scored ? 'Present' : 'Pending', remarks: resultOf(r) ?? 'Pending'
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
        const body = absent
          ? { examResult: 0, examTotal: 0, statusRemarks: 'Absent' }
          : { examResult: Math.round(a.score ?? 0), examTotal: 100, statusRemarks: a.remarks === 'Pending' ? null : a.remarks };
        return this.api.patch(`${OTM}/meap/applicants/${encodeURIComponent(a.applicantId)}/exam-result`, body);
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
              id: `payout-${p.id}`, kind: 'semester' as const, label: p.payoutBatchName ?? 'Payout', status: 'Passed' as const,
              note: `₱${p.cashAmount.toLocaleString('en-PH')}`, payoutName: p.payoutBatchName ?? undefined, payoutStatus: 'Released' as const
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
    return this.files.urlFor(fileName) ?? `${environment.apiBaseUrl}/documents/${encodeURIComponent(fileName)}`;
  }

  /* ── Payouts (= payout batches and cash payouts) ── */
  getPayoutSchedules(): Observable<PayoutSchedule[]> {
    return this.call(this.batches('payout-batches').pipe(map((b) => b.map((x) => this.payoutOf(x)))));
  }
  createPayoutSchedule(payload: PayoutPayload): Observable<PayoutSchedule> {
    const body = { batchName: payload.payoutName, payoutSchedule: stamp(payload.dateStarted, payload.timeOfPayout), venue: payload.venue, status: 'Upcoming' };
    return this.call(this.api.post<BatchDto | null>(`${OTM}/payout-batches`, body).pipe(map((d) => this.payoutOf({ id: 0, dateCreated: '', ...body, ...(d ?? {}) } as BatchDto))));
  }
  updatePayoutSchedule(payoutId: string, payload: PayoutPayload): Observable<PayoutSchedule> {
    const body = { batchName: payload.payoutName, payoutSchedule: stamp(payload.dateStarted, payload.timeOfPayout), venue: payload.venue };
    return this.call(
      this.api.get<BatchDto>(`${OTM}/payout-batches/${encodeURIComponent(payoutId)}`).pipe(
        switchMap((cur) => this.api.put<BatchDto | null>(`${OTM}/payout-batches/${encodeURIComponent(payoutId)}`, { ...body, status: cur.status }).pipe(
          map((d) => this.payoutOf({ ...cur, ...body, ...(d ?? {}) }))
        ))
      )
    );
  }
  deletePayoutSchedule(payoutId: string): Observable<boolean> {
    return this.call(this.api.delete<void>(`${OTM}/payout-batches/${encodeURIComponent(payoutId)}`).pipe(map(() => true)));
  }
  getEligibleScholarsForPayout(payoutId: string): Observable<Scholar[]> {
    return this.call(
      forkJoin({ s: this.all<ScholarDto>('/meap/scholars'), p: this.all<CashPayoutDto>('/meap/cash-payouts', { PayoutBatchId: payoutId }) }).pipe(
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
      this.api.post(`${OTM}/meap/cash-payouts/batch`, { payoutBatchId: Number(payoutId), items: scholarIds.map((id) => ({ scholarId: Number(id), cashAmount: 0 })) }).pipe(
        map(() => ({ added: scholarIds.length, skipped: 0 }))
      )
    );
  }
  unassignScholarFromPayout(payoutId: string, scholarId: string): Observable<boolean> {
    return this.call(
      this.all<CashPayoutDto>('/meap/cash-payouts', { PayoutBatchId: payoutId, ScholarId: scholarId }).pipe(
        switchMap((rows) => (rows.length ? forkJoin(rows.map((r) => this.api.delete(`${OTM}/meap/cash-payouts/${r.id}`))) : of([]))),
        map(() => true)
      )
    );
  }
  getPayoutClaims(payoutId: string): Observable<PayoutClaim[]> {
    return this.call(this.all<CashPayoutDto>('/meap/cash-payouts', { PayoutBatchId: payoutId }).pipe(map((r) => r.map((d) => this.claim(d)))));
  }
  /** Only the amount can be saved. The API has no claim status or requirement files. */
  savePayoutClaims(payoutId: string, incoming: PayoutClaim[]): Observable<boolean> {
    const calls = incoming.map((c) => this.api.put(`${OTM}/meap/cash-payouts/${encodeURIComponent(c.id)}`, { scholarId: Number(c.scholarId), payoutBatchId: Number(payoutId), cashAmount: Math.round(c.amount) }));
    return this.call(forkJoin(calls).pipe(defaultIfEmpty([]), map(() => true)));
  }

  /* ── Dashboard ── */
  getDashboardStats(): Observable<DashboardStats> {
    return this.call(
      forkJoin({
        d: this.api.get<OtmDashboardDto>(`${OTM}/dashboard`),
        people: this.all<ApplicantDto>('/meap/applicants'),
        exams: this.batches('exam-batches')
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
              return { id: String(e.id), month: dt.toLocaleDateString('en-US', { month: 'short' }), day: String(dt.getDate()), venue: e.venue, name: e.batchName, assignedCount: e.totalApplicants ?? 0 };
            })
          };
        })
      )
    );
  }
}
