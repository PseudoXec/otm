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

export interface Applicant {
  id: string;
  refNo: string;
  batchId: string;
  batchName?: string;
  name: string;
  school: string;
  course: string;
  yearLevel: string;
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

export interface ScholarTimelineSemester {
  semester: string;
  enrollmentStatus: 'Enrolled' | 'Pending';
  gwa: number;
  gwaStatus: 'Passed' | 'Failed' | 'Pending';
  payoutStatus: 'Released' | 'Pending' | 'On Hold';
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
  status: 'Active' | 'Disqualified' | 'Completed';
  gradeRequirement: 'Passed' | 'Failed' | 'Under Review';
  currentGwa: number;
  documentsComplied: {
    applicationRequirements: boolean;
    reportOfGrade: boolean;
    identificationCard: boolean;
    goodMoral: boolean;
    certificateOfIndigency: boolean;
  };
  timeline: ScholarTimelineSemester[];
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
  reportOfGradePassed: boolean;
  corVerified: boolean;
  eligibilityStatus: 'Eligible' | 'Not Eligible' | 'Pending Review';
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
