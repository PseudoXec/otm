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
  batchId: string;
  batchName?: string;
  /** The resident record this applicant was linked to, if any. */
  citizenId?: number;
  /** Full name for display; built from the name parts below. */
  name: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffixName?: string;
  gender?: string;
  /** YYYY-MM-DD */
  birthDate?: string;
  course?: string;
  yearLevel?: string;
  school: string;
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

export interface ExamSchedule {
  id: string;
  examName: string;
  dateScheduled: string;
  timeOfExam: string;
  venue: string;
  /** How many different rooms the assigned applicants are spread over. */
  roomsCount: number;
  assignedApplicants: number;
  presentAttendance: number;
  passingScore: number;
  passedCount: number;
  failedCount: number;
  resultsStatus: 'Uploaded' | 'Pending' | 'Completed';
  status: 'Upcoming' | 'In Progress' | 'Completed';
}

export interface ExamAttendee {
  id: string;
  examId: string;
  applicantId: string;
  applicantName: string;
  school: string;
  barangay: string;
  /** Where this person sits the exam, e.g. "Room 101". */
  room: string;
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
  yearLevel: string;
  barangay: string;
  dateStarted: string;
  email: string;
  contactNumber: string;
  /** Disqualified is set by hand (see disqualification); Completed and Active are worked out. */
  status: 'Active' | 'Disqualified' | 'Completed';
  /** Present only while the scholar is tagged as disqualified. */
  disqualification?: { reason: string; date: string };
  /** Worked out from the latest payout's report of grade. */
  gradeRequirement: 'Passed' | 'Failed' | 'Under Review';
  /** Exam score that qualified the applicant. */
  examScore?: number;
  /** Worked out from the application and the payouts. Never edited by hand. */
  documentsComplied: {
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
  timeOfPayout: string;
  venue: string;
  assignedCount: number;
  claimedCount: number;
  onHoldCount: number;
  status: 'Upcoming' | 'In Progress' | 'Completed';
}

export interface PayoutClaim {
  id: string;
  payoutId: string;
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
  name: string;
  assignedCount: number;
}

export interface DashboardStats {
  totalApplicants: number;
  totalActiveScholars: number;
  examPassRates: number;
  needsAction: {
    applicationsAwaitingReview: number;
    enrollmentDocsPending: number;
    scholarsFlagged: number;
    payoutsOnHold: number;
  };
  barangayDistribution: BarangayStat[];
  upcomingExams: UpcomingExamItem[];
}

/** Filters accepted by the applicant and scholar list endpoints. */
export type ApplicantFilters = { barangay?: string; status?: string; search?: string; batchId?: string };
export type ScholarFilters = { barangay?: string; status?: string; search?: string; batchId?: string };

/** Choices for the applicant form (the API takes free text; these keep the data tidy). */
export const GENDERS = ['Male', 'Female'] as const;
export const YEAR_LEVELS = ['Grade 12', '1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'] as const;

/** A resident, trimmed to what the applicant form needs (the API sends much more, including ID hashes). */
export interface ResidentOption {
  id: number;
  name: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffixName: string;
  gender: string;
  birthDate: string;
  barangay: string;
  contactNumber: string;
  email: string;
  school: string;
}
