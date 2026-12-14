/** An intake batch (e.g. "Batch 1"). Applicants are encoded into a batch, and whole batches can be assigned to exams. */
export interface ApplicantBatch {
  id: string;
  name: string;
  createdAt: string;
  applicantCount: number;
  pendingCount: number;
  eligibleCount: number;
  rejectedCount: number;
  /** Pending Review applicants whose documents are complete (can be approved in one click). */
  readyToApproveCount: number;
}

export type ApplicantDocKey = 'reportOfGrade' | 'grade12Id' | 'goodMoral' | 'indigency';

export interface Applicant {
  id: string;
  refNo: string;
  /** Old application-batch link. Only the mock still sets it; the real API has no application batches. */
  batchId?: string;
  batchName?: string;
  name: string;
  /** Name parts, birth date, gender and year level come from the real API (the mock leaves them out). */
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffixName?: string;
  /** yyyy-mm-dd */
  birthDate?: string;
  gender?: string;
  yearLevel?: string;
  /** The exam batch the applicant was put in ('' = none yet). */
  examBatchId?: string;
  school: string;
  course: string;
  barangay: string;
  dateApplied: string;
  contactNumber: string;
  email: string;
  documentsStatus: 'Complete' | 'Incomplete' | 'Pending';
  documents: {
    reportOfGrade: boolean;
    grade12Id: boolean;
    goodMoral: boolean;
    indigency: boolean;
  };
  /** Names of the uploaded files, one per document. A document counts as submitted once it has a file. */
  documentFiles?: Partial<Record<ApplicantDocKey, string>>;
  status: 'Pending Review' | 'Eligible for Examination' | 'Rejected';
  notes?: string;
  /** Set after exam results are saved. */
  examResult?: 'Passed' | 'Failed';
  /** Set when the applicant passed and became a scholar. */
  scholarId?: string;
}

/** What the Add / Edit Applicant form sends. Dates are yyyy-mm-dd. */
export interface ApplicantInput {
  firstName: string;
  middleName: string;
  lastName: string;
  suffixName: string;
  birthDate: string;
  gender: string;
  school: string;
  course: string;
  yearLevel: string;
  barangay: string;
  dateApplied: string;
  contactNumber: string;
  email: string;
  documentFiles: Partial<Record<ApplicantDocKey, string>>;
}

export const GENDERS = ['Male', 'Female'] as const;
export const YEAR_LEVELS = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'] as const;

export interface ExamSchedule {
  id: string;
  examName: string;
  dateScheduled: string;
  venue: string;
  batchesCount: number;
  assignedApplicants: number;
  presentAttendance: number;
  passingScore: number;
  passedCount: number;
  failedCount: number;
  resultsStatus: 'Uploaded' | 'Pending' | 'Completed';
  status: 'Upcoming' | 'In Progress' | 'Completed';
}

export interface ExamBatch {
  id: string;
  examId: string;
  batchName: string;
  dateScheduled: string;
  timeOfExam: string;
  venue: string;
  assignedCount: number;
  presentCount: number;
  status: 'Assigned' | 'Completed';
}

export interface ExamAttendee {
  id: string;
  batchId: string;
  applicantId: string;
  /** Application batch the applicant came from (display only). */
  applicantBatchName?: string;
  applicantName: string;
  school: string;
  barangay: string;
  score?: number;
  status: 'Present' | 'Absent' | 'Pending';
  remarks: 'Passed' | 'Failed' | 'Pending';
}

export interface Scholar {
  id: string;
  applicantId?: string;
  batchId?: string;
  batchName?: string;
  examName?: string;
  name: string;
  school: string;
  course: string;
  yearLevel: string;
  barangay: string;
  dateStarted: string;
  email: string;
  contactNumber: string;
  /** Disqualified is set by hand (see disqualification); Completed and Active are worked out. */
  status: 'Active' | 'Disqualified' | 'Completed';
  /** Present only while the scholar is tagged as disqualified. */
  disqualification?: { reason: string; date: string };
  /** Worked out from the latest payout's report of grade. Missing when the API cannot tell yet. */
  gradeRequirement?: 'Passed' | 'Failed' | 'Under Review';
  /** Exam score that qualified the applicant, and the total it was out of. */
  examScore?: number;
  examTotal?: number;
  /** Worked out from the application and the payouts. Never edited by hand. */
  documentsComplied?: {
    applicationRequirements: boolean;
    reportOfGrade: boolean;
    identificationCard: boolean;
    goodMoral: boolean;
    certificateOfIndigency: boolean;
  };
  /** Application, then one row per semester, all built from the application and payout records. */
  timeline: ScholarTimelineEntry[];
}

/** A payout requirement is either uploaded or not; there is no accept / reject step. */
export type DocStatus = 'Not uploaded' | 'Uploaded';

export interface ScholarTimelineEntry {
  id: string;
  kind: 'application' | 'semester';
  /** "Application" or e.g. "1st Year - 1st Sem" */
  label: string;
  status: 'Passed' | 'Pending' | 'Upcoming';
  note?: string;
  /** Submitted documents, shown with a check. `file` is the uploaded file name (opened from the link). */
  docs?: { label: string; ok: boolean; file?: string }[];
  payoutName?: string;
  payoutStatus?: 'Released' | 'On Hold' | 'Pending';
}

export interface PayoutSchedule {
  id: string;
  payoutName: string;
  dateStarted: string;
  venue: string;
  noOfBatches: number;
  assignedCount: number;
  claimedCount: number;
  onHoldCount: number;
  status: 'Upcoming' | 'In Progress' | 'Completed';
}

export interface PayoutBatch {
  id: string;
  payoutId: string;
  batchName: string;
  dateScheduled: string;
  timeOfPayout: string;
  venue: string;
  assignedCount: number;
  claimedCount: number;
  status: 'Incomplete' | 'Completed';
}

export interface PayoutClaim {
  id: string;
  payoutBatchId: string;
  scholarId: string;
  scholarName: string;
  school: string;
  yearLevel: string;
  barangay: string;
  amount: number;
  /** Uploaded file names. A requirement is met once its file is uploaded. */
  reportOfGradeFile?: string;
  corFile?: string;
  /** Derived: both files uploaded = Eligible, otherwise Pending Review. */
  eligibilityStatus: 'Eligible' | 'Pending Review';
  /** Claimed and On Hold can only be set once both files are uploaded. */
  claimStatus: 'Claimed' | 'Not Claimed' | 'On Hold';
  /** Application batch the scholar came from (display only). */
  scholarBatchName?: string;
}

export interface BarangayStat {
  barangay: string;
  count: number;
  percentage: number;
  color: string;
}

export interface UpcomingExamItem {
  id: string;
  month: string;
  day: string;
  venue: string;
  batch: string;
  assignedCount: number;
}

export interface DashboardStats {
  totalApplicants: number;
  totalActiveScholars: number;
  /** null = the API cannot tell yet (shown as N/A). */
  examPassRates: number | null;
  needsAction: {
    applicationsAwaitingReview: number;
    enrollmentDocsPending: number | null;
    scholarsFlagged: number;
    payoutsOnHold: number | null;
  };
  barangayDistribution: BarangayStat[];
  upcomingExams: UpcomingExamItem[];
}

/** Filters accepted by the applicant and scholar list endpoints. */
export type ApplicantFilters = { barangay?: string; status?: string; search?: string; batchId?: string };
export type ScholarFilters = { barangay?: string; status?: string; search?: string; batchId?: string };
