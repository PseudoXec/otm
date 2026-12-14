import { BarangayStat, DashboardStats, Scholar, ScholarTimelineEntry, UpcomingExamItem } from '../models/scholarship.models';
import { dateLabel } from './meap-applicants';

/**
 * Everything that depends on the backend's scholar / dashboard contract lives here
 * (/api/Otm/meap/scholars, /api/Otm/dashboard, /api/Otm/exam-batches). Fix an assumption here, not in the screens.
 */
export const SCHOLARS_PATH = '/api/Otm/meap/scholars';
export const DASHBOARD_PATH = '/api/Otm/dashboard';
export const EXAM_BATCHES_PATH = '/api/Otm/exam-batches';

export interface MeapScholarDto {
  id: number;
  applicationId: number;
  citizenId: number;
  firstName: string;
  middleName: string | null;
  lastName: string;
  suffixName: string | null;
  birthDate: string;
  gender: string;
  school: string;
  course: string;
  yearLevel: string;
  barangay: string;
  dateApplied: string | null;
  status: string;
  contactNumber: string;
  email: string;
  statusRemarks: string | null;
  rejectReason: string | null;
  notes: string | null;
  examResult: number;
  examTotal: number;
}

export interface MeapCashPayoutDto {
  id: number;
  scholarId: number;
  scholarFullName: string | null;
  scholarBarangay: string | null;
  payoutBatchId: number;
  payoutBatchName: string | null;
  createdAt: string;
  cashAmount: number;
}

export interface ExamBatchDto {
  id: number;
  batchName: string;
  dateCreated: string;
  examSchedule: string;
  venue: string;
  status: string;
  totalApplicants: number;
}

export interface StatusCountDto { status: string; count: number }
export interface OtmDashboardDto {
  totalApplicants: number;
  applicantsByStatus: StatusCountDto[];
  totalScholars: number;
  activeScholars: number;
  scholarsByStatus: StatusCountDto[];
  totalExamBatches: number;
  totalPayoutBatches: number;
  totalCashPayouts: number;
  totalCashDisbursed: number;
}

/**
 * ASSUMPTION: the spec only says `status` is a string. The screens use Active / Disqualified / Completed,
 * and "Disqualified" is the only one the backend is asked to set (PATCH .../status).
 */
export const SCHOLAR_STATUS = { active: 'Active', disqualified: 'Disqualified' } as const;

export function scholarStatusFromApi(raw: string): Scholar['status'] {
  switch ((raw ?? '').trim().toLowerCase()) {
    case 'disqualified': return 'Disqualified';
    case 'completed': case 'graduated': return 'Completed';
    default: return 'Active';
  }
}

const peso = (n: number) => `₱${(n ?? 0).toLocaleString('en-PH')}`;

/** One timeline row per cash payout. The API has no semesters, documents or claim status yet. */
export function payoutToTimeline(p: MeapCashPayoutDto): ScholarTimelineEntry {
  return {
    id: `payout-${p.id}`,
    kind: 'semester',
    label: p.payoutBatchName || `Payout #${p.id}`,
    status: 'Passed',
    note: `Received ${peso(p.cashAmount)} on ${dateLabel(p.createdAt)}.`,
    payoutStatus: 'Released'
  };
}

export function toScholar(d: MeapScholarDto, payouts: MeapCashPayoutDto[] = []): Scholar {
  const status = scholarStatusFromApi(d.status);
  return {
    id: String(d.id),
    applicantId: d.applicationId ? String(d.applicationId) : undefined,
    name: [d.firstName, d.middleName, d.lastName, d.suffixName].filter(Boolean).join(' '),
    school: d.school, course: d.course, yearLevel: d.yearLevel, barangay: d.barangay,
    dateStarted: dateLabel(d.dateApplied),
    email: d.email, contactNumber: d.contactNumber,
    status,
    // The API keeps the reason but not the date of a disqualification.
    disqualification: status === 'Disqualified' ? { reason: d.rejectReason ?? '', date: '' } : undefined,
    examScore: d.examResult || undefined,
    examTotal: d.examTotal || undefined,
    timeline: payouts.map(payoutToTimeline)
  };
}

const PALETTE = ['#0f766e', '#14b8a6', '#f59e0b', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#84cc16', '#06b6d4', '#f97316'];
const countOf = (rows: StatusCountDto[] | undefined, status: string) =>
  (rows ?? []).filter((r) => r.status.trim().toLowerCase() === status.toLowerCase()).reduce((n, r) => n + r.count, 0);

export function toDashboardStats(d: OtmDashboardDto, scholars: MeapScholarDto[], batches: ExamBatchDto[], today = new Date()): DashboardStats {
  const active = scholars.filter((s) => scholarStatusFromApi(s.status) === 'Active');
  const byBarangay = new Map<string, number>();
  for (const s of active) byBarangay.set(s.barangay, (byBarangay.get(s.barangay) ?? 0) + 1);
  const barangayDistribution: BarangayStat[] = [...byBarangay.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([barangay, count], i) => ({ barangay, count, percentage: Math.round((count / active.length) * 100), color: PALETTE[i % PALETTE.length] }));

  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const upcomingExams: UpcomingExamItem[] = batches
    .map((b) => ({ b, d: new Date(b.examSchedule) }))
    .filter((x) => !isNaN(x.d.getTime()) && x.d.getTime() >= start)
    .sort((x, y) => x.d.getTime() - y.d.getTime())
    .slice(0, 5)
    .map(({ b, d }) => ({
      id: String(b.id),
      month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
      day: String(d.getDate()).padStart(2, '0'),
      venue: b.venue,
      batch: b.batchName,
      assignedCount: b.totalApplicants
    }));

  return {
    totalApplicants: d.totalApplicants,
    totalActiveScholars: d.activeScholars,
    // Not in the API yet: shown as "N/A" on the screen.
    examPassRates: null,
    needsAction: {
      applicationsAwaitingReview: countOf(d.applicantsByStatus, 'Pending Review'),
      enrollmentDocsPending: null,
      scholarsFlagged: countOf(d.scholarsByStatus, 'Disqualified'),
      payoutsOnHold: null
    },
    barangayDistribution,
    upcomingExams
  };
}
