import { Injectable } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { delay } from 'rxjs/operators';
import {
  Applicant,
  DashboardStats,
  ExamAttendee,
  ExamBatch,
  ExamSchedule,
  PayoutBatch,
  PayoutClaim,
  PayoutSchedule,
  Scholar
} from '../../../shared/models/scholarship.models';
import { environment } from '../../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AdminDataService {
  // In-memory mock data stores simulating a database
  private dashboardStats: DashboardStats = {
    totalApplicants: 1023,
    totalActiveScholars: 1023,
    examPassRates: 98,
    needsAction: {
      applicationsAwaitingReview: 50,
      enrollmentDocsPending: 20,
      scholarsFlagged: 10,
      payoutsOnHold: 2
    },
    barangayDistribution: [
      { barangay: 'Poblacion', count: 307, percentage: 30, color: '#f97316' },
      { barangay: 'San Gavino', count: 256, percentage: 25, color: '#60a5fa' },
      { barangay: 'San Isidro', count: 174, percentage: 17, color: '#c084fc' },
      { barangay: 'Bagong Silang', count: 153, percentage: 15, color: '#4ade80' },
      { barangay: 'Malinis', count: 133, percentage: 13, color: '#f87171' }
    ],
    upcomingExams: [
      { id: 'ue-1', month: 'Sept', day: '07', venue: 'Bulwagan ng Victoria', batch: 'Batch 1', assignedCount: 100 },
      { id: 'ue-2', month: 'Sept', day: '08', venue: 'Bulwagan ng Victoria', batch: 'Batch 2', assignedCount: 100 },
      { id: 'ue-3', month: 'Sept', day: '09', venue: 'Bulwagan ng Victoria', batch: 'Batch 3', assignedCount: 100 }
    ]
  };

  private applicants: Applicant[] = [
    {
      id: 'app-001',
      refNo: 'APP-00126',
      name: 'Juan Dela Cruz',
      school: 'ABC University',
      course: 'BS ComSci',
      yearLevel: '1st Year',
      barangay: 'San Gavino',
      dateApplied: 'Sept. 01, 2026',
      contactNumber: '0912 345 6789',
      email: 'juandelacruz@gmail.com',
      documentsStatus: 'Complete',
      documents: { reportOfGrade: true, grade12Id: true, goodMoral: true, indigency: true },
      status: 'Pending Review'
    },
    {
      id: 'app-002',
      refNo: 'APP-00127',
      name: 'Maria Clara Santos',
      school: 'Tarlac State University',
      course: 'BS Accountancy',
      yearLevel: '2nd Year',
      barangay: 'Poblacion',
      dateApplied: 'Sept. 02, 2026',
      contactNumber: '0922 876 5432',
      email: 'mclara.santos@gmail.com',
      documentsStatus: 'Complete',
      documents: { reportOfGrade: true, grade12Id: true, goodMoral: true, indigency: true },
      status: 'Eligible for Examination'
    },
    {
      id: 'app-003',
      refNo: 'APP-00128',
      name: 'Jose Rizal Mercado',
      school: 'Central Luzon State Univ.',
      course: 'BS Agriculture',
      yearLevel: '3rd Year',
      barangay: 'San Isidro',
      dateApplied: 'Sept. 03, 2026',
      contactNumber: '0933 555 1212',
      email: 'j.mercado@gmail.com',
      documentsStatus: 'Incomplete',
      documents: { reportOfGrade: true, grade12Id: false, goodMoral: true, indigency: true },
      status: 'Pending Review'
    },
    {
      id: 'app-004',
      refNo: 'APP-00129',
      name: 'Gabriela Silang',
      school: 'ABC University',
      course: 'BS Nursing',
      yearLevel: '1st Year',
      barangay: 'Bagong Silang',
      dateApplied: 'Sept. 04, 2026',
      contactNumber: '0945 999 8888',
      email: 'gabriela.silang@gmail.com',
      documentsStatus: 'Complete',
      documents: { reportOfGrade: true, grade12Id: true, goodMoral: true, indigency: true },
      status: 'Eligible for Examination'
    },
    {
      id: 'app-005',
      refNo: 'APP-00130',
      name: 'Andres Bonifacio',
      school: 'Tarlac City National HS',
      course: 'BS Education',
      yearLevel: '1st Year',
      barangay: 'Malinis',
      dateApplied: 'Sept. 05, 2026',
      contactNumber: '0917 111 2233',
      email: 'andres.boni@gmail.com',
      documentsStatus: 'Incomplete',
      documents: { reportOfGrade: false, grade12Id: true, goodMoral: false, indigency: true },
      status: 'Rejected'
    }
  ];

  private examSchedules: ExamSchedule[] = [
    {
      id: 'exam-01',
      examName: 'Exam SY 2026-2027',
      dateScheduled: 'Sept. 01, 2026',
      venue: 'Bulwagan ng Victoria',
      batchesCount: 2,
      assignedApplicants: 200,
      presentAttendance: 150,
      passingScore: 75,
      resultsStatus: 'Uploaded',
      status: 'Completed'
    },
    {
      id: 'exam-02',
      examName: 'Mid-Year Qualifying Exam',
      dateScheduled: 'Sept. 15, 2026',
      venue: 'Victoria National High School',
      batchesCount: 3,
      assignedApplicants: 300,
      presentAttendance: 285,
      passingScore: 75,
      resultsStatus: 'Pending',
      status: 'Upcoming'
    }
  ];

  private examBatches: Record<string, ExamBatch[]> = {
    'exam-01': [
      {
        id: 'batch-01',
        examId: 'exam-01',
        batchName: 'Batch 1',
        dateScheduled: 'Sept. 01, 2026',
        timeOfExam: '8:00 AM',
        venue: 'Bulwagan ng Victoria',
        assignedCount: 100,
        presentCount: 75,
        status: 'Completed'
      },
      {
        id: 'batch-02',
        examId: 'exam-01',
        batchName: 'Batch 2',
        dateScheduled: 'Sept. 01, 2026',
        timeOfExam: '1:00 PM',
        venue: 'Bulwagan ng Victoria',
        assignedCount: 100,
        presentCount: 75,
        status: 'Assigned'
      }
    ]
  };

  private examAttendees: Record<string, ExamAttendee[]> = {
    'batch-01': [
      {
        id: 'att-1',
        applicantId: 'app-001',
        applicantName: 'Juan Dela Cruz',
        school: 'ABC University',
        barangay: 'San Gavino',
        score: 88,
        status: 'Present',
        remarks: 'Passed'
      },
      {
        id: 'att-2',
        applicantId: 'app-002',
        applicantName: 'Maria Clara Santos',
        school: 'Tarlac State University',
        barangay: 'Poblacion',
        score: 92,
        status: 'Present',
        remarks: 'Passed'
      },
      {
        id: 'att-3',
        applicantId: 'app-004',
        applicantName: 'Gabriela Silang',
        school: 'ABC University',
        barangay: 'Bagong Silang',
        score: 72,
        status: 'Present',
        remarks: 'Failed'
      },
      {
        id: 'att-4',
        applicantId: 'app-005',
        applicantName: 'Andres Bonifacio',
        school: 'Tarlac City National HS',
        barangay: 'Malinis',
        status: 'Absent',
        remarks: 'Failed'
      }
    ]
  };

  private scholars: Scholar[] = [
    {
      id: 'sch-001',
      name: 'Juan Dela Cruz',
      school: 'ABC University',
      course: 'BS Computer Science',
      yearLevel: '1st Year',
      barangay: 'Poblacion',
      dateStarted: 'Sept. 01, 2026',
      email: 'juandelacruz@gmail.com',
      contactNumber: '+639123456789',
      status: 'Active',
      gradeRequirement: 'Passed',
      currentGwa: 1.5,
      documentsComplied: {
        applicationRequirements: true,
        reportOfGrade: true,
        identificationCard: true,
        goodMoral: true,
        certificateOfIndigency: true
      },
      timeline: [
        { semester: '1st Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '1st Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.6, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '2nd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.4, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '2nd Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '3rd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '3rd Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.4, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '4th Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '4th Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Pending' }
      ]
    },
    {
      id: 'sch-002',
      name: 'Maria Clara Santos',
      school: 'Tarlac State University',
      course: 'BS Accountancy',
      yearLevel: '2nd Year',
      barangay: 'San Gavino',
      dateStarted: 'Sept. 01, 2026',
      email: 'mclara.santos@gmail.com',
      contactNumber: '+639228765432',
      status: 'Active',
      gradeRequirement: 'Passed',
      currentGwa: 1.3,
      documentsComplied: {
        applicationRequirements: true,
        reportOfGrade: true,
        identificationCard: true,
        goodMoral: true,
        certificateOfIndigency: true
      },
      timeline: [
        { semester: '1st Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.3, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '1st Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.4, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '2nd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.3, gwaStatus: 'Passed', payoutStatus: 'Pending' }
      ]
    },
    {
      id: 'sch-003',
      name: 'Liza Torres',
      school: 'Tarlac City National HS',
      course: 'BS Education',
      yearLevel: '3rd Year',
      barangay: 'Malinis',
      dateStarted: 'Sept. 01, 2026',
      email: 'liza.torres@gmail.com',
      contactNumber: '+639335551212',
      status: 'Active',
      gradeRequirement: 'Passed',
      currentGwa: 1.7,
      documentsComplied: {
        applicationRequirements: true,
        reportOfGrade: true,
        identificationCard: true,
        goodMoral: true,
        certificateOfIndigency: true
      },
      timeline: [
        { semester: '1st Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.8, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '1st Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.7, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '2nd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.6, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '2nd Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.7, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '3rd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.7, gwaStatus: 'Passed', payoutStatus: 'Pending' }
      ]
    },
    {
      id: 'sch-004',
      name: 'Rico Domingo',
      school: 'Central Luzon State Univ.',
      course: 'BS Agriculture',
      yearLevel: '4th Year',
      barangay: 'San Isidro',
      dateStarted: 'Sept. 01, 2026',
      email: 'rico.domingo@gmail.com',
      contactNumber: '+639459998888',
      status: 'Disqualified',
      gradeRequirement: 'Failed',
      currentGwa: 3.2,
      documentsComplied: {
        applicationRequirements: true,
        reportOfGrade: false,
        identificationCard: true,
        goodMoral: true,
        certificateOfIndigency: true
      },
      timeline: [
        { semester: '1st Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 2.1, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '1st Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 3.2, gwaStatus: 'Failed', payoutStatus: 'On Hold' },
        { semester: '2nd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 2.4, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '2nd Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 2.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '3rd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 2.8, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '3rd Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 2.7, gwaStatus: 'Passed', payoutStatus: 'Released' },
        { semester: '4th Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 3.2, gwaStatus: 'Failed', payoutStatus: 'On Hold' },
        { semester: '4th Year - 2nd Sem', enrollmentStatus: 'Pending', gwa: 0, gwaStatus: 'Pending', payoutStatus: 'Pending' }
      ]
    }
  ];

  private payoutSchedules: PayoutSchedule[] = [
    {
      id: 'payout-01',
      payoutName: 'Payout SY 2026-2027',
      dateStarted: 'Sept. 01, 2026',
      venue: 'Bulwagan ng Victoria',
      noOfBatches: 2,
      assignedCount: 200,
      claimedCount: 180,
      status: 'Completed'
    },
    {
      id: 'payout-02',
      payoutName: 'Payout 2nd Semester 2026',
      dateStarted: 'Oct. 15, 2026',
      venue: 'Bulwagan ng Victoria',
      noOfBatches: 3,
      assignedCount: 300,
      claimedCount: 45,
      status: 'Pending'
    }
  ];

  private payoutBatches: Record<string, PayoutBatch[]> = {
    'payout-01': [
      {
        id: 'pbatch-01',
        payoutId: 'payout-01',
        batchName: 'Batch 1',
        dateScheduled: 'Sept. 01, 2026',
        timeOfPayout: '8:00 AM',
        venue: 'Bulwagan ng Victoria',
        assignedCount: 100,
        claimedCount: 95,
        status: 'Completed'
      },
      {
        id: 'pbatch-02',
        payoutId: 'payout-01',
        batchName: 'Batch 2',
        dateScheduled: 'Sept. 01, 2026',
        timeOfPayout: '1:00 PM',
        venue: 'Bulwagan ng Victoria',
        assignedCount: 100,
        claimedCount: 85,
        status: 'Completed'
      }
    ]
  };

  private payoutClaims: Record<string, PayoutClaim[]> = {
    'pbatch-01': [
      {
        id: 'claim-1',
        payoutBatchId: 'pbatch-01',
        scholarId: 'sch-001',
        scholarName: 'Juan Dela Cruz',
        school: 'ABC University',
        yearLevel: '1st Year',
        barangay: 'Poblacion',
        amount: 6000,
        reportOfGradePassed: true,
        corVerified: true,
        eligibilityStatus: 'Eligible',
        claimStatus: 'Claimed'
      },
      {
        id: 'claim-2',
        payoutBatchId: 'pbatch-01',
        scholarId: 'sch-002',
        scholarName: 'Maria Clara Santos',
        school: 'Tarlac State University',
        yearLevel: '2nd Year',
        barangay: 'San Gavino',
        amount: 6000,
        reportOfGradePassed: true,
        corVerified: true,
        eligibilityStatus: 'Eligible',
        claimStatus: 'Claimed'
      },
      {
        id: 'claim-3',
        payoutBatchId: 'pbatch-01',
        scholarId: 'sch-003',
        scholarName: 'Liza Torres',
        school: 'Tarlac City National HS',
        yearLevel: '3rd Year',
        barangay: 'Malinis',
        amount: 6000,
        reportOfGradePassed: true,
        corVerified: true,
        eligibilityStatus: 'Eligible',
        claimStatus: 'Not Claimed'
      },
      {
        id: 'claim-4',
        payoutBatchId: 'pbatch-01',
        scholarId: 'sch-004',
        scholarName: 'Rico Domingo',
        school: 'Central Luzon State Univ.',
        yearLevel: '4th Year',
        barangay: 'San Isidro',
        amount: 6000,
        reportOfGradePassed: false,
        corVerified: true,
        eligibilityStatus: 'Not Eligible',
        claimStatus: 'Not Claimed'
      }
    ]
  };

  constructor() {}

  /**
   * Fetch primary dashboard metrics and aggregations
   */
  // TODO(backend): GET /api/v1/admin/dashboard-stats
  // Request: QueryParams { academicYear?: string, semester?: string }
  // Response: { totalApplicants: number, totalActiveScholars: number, examPassRates: number, needsAction: object, barangayDistribution: array, upcomingExams: array }
  // Validation needed: ensure user role is 'admin', validate date filters
  getDashboardStats(): Observable<DashboardStats> {
    return of(this.dashboardStats).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch applicants list with optional query filters
   */
  // TODO(backend): GET /api/v1/applicants
  // Request: QueryParams { barangay?: string, status?: string, search?: string, page?: number, limit?: number }
  // Response: { data: Applicant[], totalCount: number, page: number, totalPages: number }
  // Validation needed: sanitize search strings, validate enum values for status and barangay
  getApplicants(filters?: { barangay?: string; status?: string; search?: string }): Observable<Applicant[]> {
    let result = [...this.applicants];

    if (filters?.barangay && filters.barangay !== 'All Barangay') {
      result = result.filter((a) => a.barangay.toLowerCase() === filters.barangay?.toLowerCase());
    }

    if (filters?.status && filters.status !== 'All Status') {
      result = result.filter((a) => a.status.toLowerCase() === filters.status?.toLowerCase());
    }

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.refNo.toLowerCase().includes(q) ||
          a.school.toLowerCase().includes(q)
      );
    }

    return of(result).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Submit new applicant application
   */
  // TODO(backend): POST /api/v1/applicants
  // Request: { name: string, school: string, course: string, yearLevel: string, barangay: string, contactNumber: string, email: string, documents: object, status?: string }
  // Response: { id: string, refNo: string, applicant: Applicant }
  // Validation needed: required fields, unique email/phone check, file uploads verification (max 5MB, PDF/JPEG)
  createApplicant(payload: Omit<Applicant, 'id' | 'refNo'>): Observable<Applicant> {
    const newRefNo = `APP-00${this.applicants.length + 126}`;
    const newApplicant: Applicant = {
      ...payload,
      id: `app-gen-${Date.now()}`,
      refNo: newRefNo
    };

    this.applicants.unshift(newApplicant);
    this.dashboardStats.totalApplicants++;
    if (newApplicant.status === 'Pending Review') {
      this.dashboardStats.needsAction.applicationsAwaitingReview++;
    }

    return of(newApplicant).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Update applicant review status (e.g. Eligible for Exam or Rejected)
   */
  // TODO(backend): PATCH /api/v1/applicants/:id/status
  // Request: { status: 'Pending Review' | 'Eligible for Examination' | 'Rejected', notes?: string }
  // Response: { success: boolean, applicant: Applicant }
  // Validation needed: check current status transition rules, trigger automated applicant notification email/SMS
  updateApplicantStatus(id: string, status: Applicant['status']): Observable<Applicant> {
    const item = this.applicants.find((a) => a.id === id);
    if (!item) {
      return throwError(() => new Error(`Applicant ${id} not found`));
    }

    item.status = status;
    return of(item).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete an applicant submission
   */
  // TODO(backend): DELETE /api/v1/applicants/:id
  // Request: Headers { Authorization: 'Bearer <token>' }
  // Response: { success: boolean, message: string }
  // Validation needed: restrict to 'admin' role only, write audit log entry, soft-delete record
  deleteApplicant(id: string): Observable<boolean> {
    const initialLen = this.applicants.length;
    this.applicants = this.applicants.filter((a) => a.id !== id);
    return of(this.applicants.length < initialLen).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Update applicant basic info fields (name, school, course, contacts, docs)
   */
  // TODO(backend): PUT /api/v1/applicants/:id
  // Request: Partial<Applicant> payload (name, school, course, yearLevel, barangay, contactNumber, email, documents)
  // Response: { success: boolean, applicant: Applicant }
  // Validation needed: same as create — unique email/phone, required fields
  updateApplicant(id: string, payload: Partial<Omit<Applicant, 'id' | 'refNo' | 'status'>>): Observable<Applicant> {
    const item = this.applicants.find((a) => a.id === id);
    if (!item) {
      return throwError(() => new Error(`Applicant ${id} not found`));
    }
    Object.assign(item, payload);
    return of(item).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch exam management schedules
   */
  // TODO(backend): GET /api/v1/exams
  // Request: QueryParams { academicYear?: string, status?: string }
  // Response: { data: ExamSchedule[] }
  // Validation needed: check permissions
  getExamSchedules(): Observable<ExamSchedule[]> {
    return of(this.examSchedules).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Schedule a new qualifying exam
   */
  // TODO(backend): POST /api/v1/exams
  // Request: { examName: string, dateScheduled: string, venue: string, passingScore: number }
  // Response: { id: string, exam: ExamSchedule }
  // Validation needed: exam date cannot be in the past, passing score between 50 and 100
  createExamSchedule(payload: { examName: string; dateScheduled: string; venue: string; passingScore: number }): Observable<ExamSchedule> {
    const newExam: ExamSchedule = {
      id: `exam-${Date.now()}`,
      examName: payload.examName,
      dateScheduled: payload.dateScheduled,
      venue: payload.venue,
      passingScore: payload.passingScore,
      batchesCount: 1,
      assignedApplicants: 0,
      presentAttendance: 0,
      resultsStatus: 'Pending',
      status: 'Upcoming'
    };

    this.examSchedules.unshift(newExam);
    return of(newExam).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch batches for a given exam
   */
  // TODO(backend): GET /api/v1/exams/:examId/batches
  // Request: PathParam examId
  // Response: { batches: ExamBatch[] }
  // Validation needed: check exam exists
  getExamBatches(examId: string): Observable<ExamBatch[]> {
    const batches = this.examBatches[examId] || [
      {
        id: `batch-${examId}-1`,
        examId,
        batchName: 'Batch 1',
        dateScheduled: 'Sept. 01, 2026',
        timeOfExam: '8:00 AM',
        venue: 'Bulwagan ng Victoria',
        assignedCount: 100,
        presentCount: 75,
        status: 'Assigned'
      }
    ];
    return of(batches).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch attendance & results list for an exam batch
   */
  // TODO(backend): GET /api/v1/exams/batches/:batchId/attendees
  // Request: PathParam batchId
  // Response: { attendees: ExamAttendee[] }
  // Validation needed: check batch exists
  getExamAttendees(batchId: string): Observable<ExamAttendee[]> {
    const list = this.examAttendees[batchId] || this.examAttendees['batch-01'];
    return of(list).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Record attendance and test results for batch applicants
   */
  // TODO(backend): PUT /api/v1/exams/batches/:batchId/results
  // Request: { attendees: Array<{ applicantId: string, score: number, status: 'Present' | 'Absent', remarks: 'Passed' | 'Failed' }> }
  // Response: { success: boolean, updatedCount: number }
  // Validation needed: validate score range, automatically promote 'Passed' candidates to Scholar status
  saveExamResults(batchId: string, attendees: ExamAttendee[]): Observable<boolean> {
    this.examAttendees[batchId] = attendees;
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Create a new batch under an exam, with optional assigned applicant IDs
   */
  // TODO(backend): POST /api/v1/exams/:examId/batches
  // Request: { batchName: string, dateScheduled: string, timeOfExam: string, venue: string, applicantIds?: string[] }
  // Response: { id: string, batch: ExamBatch }
  // Validation needed: exam must exist and be 'Upcoming', no duplicate batch names
  createExamBatch(
    examId: string,
    payload: { batchName: string; dateScheduled: string; timeOfExam: string; venue: string },
    assignedApplicantIds: string[] = []
  ): Observable<ExamBatch> {
    if (!this.examBatches[examId]) this.examBatches[examId] = [];
    const newBatch: ExamBatch = {
      id: `batch-${examId}-${Date.now()}`,
      examId,
      batchName: payload.batchName,
      dateScheduled: payload.dateScheduled,
      timeOfExam: payload.timeOfExam,
      venue: payload.venue,
      assignedCount: assignedApplicantIds.length,
      presentCount: 0,
      status: 'Assigned'
    };
    this.examBatches[examId].push(newBatch);
    // Update parent exam's batchesCount and assignedApplicants
    const exam = this.examSchedules.find((e) => e.id === examId);
    if (exam) {
      exam.batchesCount = this.examBatches[examId].length;
      exam.assignedApplicants += assignedApplicantIds.length;
    }
    return of(newBatch).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete an exam schedule
   */
  // TODO(backend): DELETE /api/v1/exams/:examId
  // Request: Headers { Authorization: 'Bearer <token>' }
  // Response: { success: boolean }
  // Validation needed: admin only, cascade-delete batches, write audit log
  deleteExamSchedule(examId: string): Observable<boolean> {
    this.examSchedules = this.examSchedules.filter((e) => e.id !== examId);
    delete this.examBatches[examId];
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete a single exam batch
   */
  // TODO(backend): DELETE /api/v1/exams/batches/:batchId
  // Request: Headers { Authorization: 'Bearer <token>' }
  // Response: { success: boolean }
  // Validation needed: cascade-delete attendee records
  deleteExamBatch(examId: string, batchId: string): Observable<boolean> {
    if (this.examBatches[examId]) {
      this.examBatches[examId] = this.examBatches[examId].filter((b) => b.id !== batchId);
    }
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch scholars directory
   */
  // TODO(backend): GET /api/v1/scholars
  // Request: QueryParams { barangay?: string, status?: string, search?: string }
  // Response: { data: Scholar[], totalCount: number }
  // Validation needed: permissions check
  getScholars(filters?: { barangay?: string; status?: string; search?: string }): Observable<Scholar[]> {
    let result = [...this.scholars];

    if (filters?.barangay && filters.barangay !== 'All Barangay') {
      result = result.filter((s) => s.barangay.toLowerCase() === filters.barangay?.toLowerCase());
    }

    if (filters?.status && filters.status !== 'All Status') {
      result = result.filter((s) => s.status.toLowerCase() === filters.status?.toLowerCase());
    }

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      result = result.filter((s) => s.name.toLowerCase().includes(q) || s.school.toLowerCase().includes(q));
    }

    return of(result).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch detailed scholar profile with timeline and compliance history
   */
  // TODO(backend): GET /api/v1/scholars/:id
  // Request: PathParam id
  // Response: { scholar: Scholar }
  // Validation needed: check scholar exists, format complete grade transcripts
  getScholarDetail(id: string): Observable<Scholar> {
    const scholar = this.scholars.find((s) => s.id === id) || this.scholars[0];
    return of(scholar).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch payout cycles
   */
  // TODO(backend): GET /api/v1/payouts
  // Request: QueryParams { status?: string, academicYear?: string }
  // Response: { data: PayoutSchedule[] }
  // Validation needed: admin role
  getPayoutSchedules(): Observable<PayoutSchedule[]> {
    return of(this.payoutSchedules).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Schedule a new semester fund payout release
   */
  // TODO(backend): POST /api/v1/payouts
  // Request: { payoutName: string, dateStarted: string, venue: string }
  // Response: { id: string, payout: PayoutSchedule }
  // Validation needed: verify municipal budget allotment, validate schedule dates
  createPayoutSchedule(payload: { payoutName: string; dateStarted: string; venue: string }): Observable<PayoutSchedule> {
    const newPayout: PayoutSchedule = {
      id: `payout-${Date.now()}`,
      payoutName: payload.payoutName,
      dateStarted: payload.dateStarted,
      venue: payload.venue,
      noOfBatches: 1,
      assignedCount: 0,
      claimedCount: 0,
      status: 'Pending'
    };

    this.payoutSchedules.unshift(newPayout);
    return of(newPayout).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch batches under a payout schedule
   */
  // TODO(backend): GET /api/v1/payouts/:payoutId/batches
  // Request: PathParam payoutId
  // Response: { batches: PayoutBatch[] }
  // Validation needed: check payoutId exists
  getPayoutBatches(payoutId: string): Observable<PayoutBatch[]> {
    const batches = this.payoutBatches[payoutId] || this.payoutBatches['payout-01'];
    return of(batches).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Fetch claims list for a specific payout batch
   */
  // TODO(backend): GET /api/v1/payouts/batches/:batchId/claims
  // Request: PathParam batchId
  // Response: { claims: PayoutClaim[] }
  // Validation needed: check batchId exists
  getPayoutClaims(batchId: string): Observable<PayoutClaim[]> {
    const claims = this.payoutClaims[batchId] || this.payoutClaims['pbatch-01'];
    return of(claims).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Verify scholar eligibility before releasing funds
   */
  // TODO(backend): POST /api/v1/payouts/claims/:claimId/verify-eligibility
  // Request: { reportOfGradePassed: boolean, corVerified: boolean, notes?: string }
  // Response: { claim: PayoutClaim, eligible: boolean }
  // Validation needed: enforce municipal scholarship policy (both grade report >= 85% and active COR required)
  verifyPayoutEligibility(claimId: string, reportOfGradePassed: boolean, corVerified: boolean): Observable<PayoutClaim> {
    const allClaims = Object.values(this.payoutClaims).flat();
    const claim = allClaims.find((c) => c.id === claimId);
    if (!claim) {
      return throwError(() => new Error(`Claim ${claimId} not found`));
    }

    claim.reportOfGradePassed = reportOfGradePassed;
    claim.corVerified = corVerified;
    claim.eligibilityStatus = reportOfGradePassed && corVerified ? 'Eligible' : 'Not Eligible';

    return of(claim).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Mark fund release as Claimed by scholar at venue
   */
  // TODO(backend): POST /api/v1/payouts/claims/:claimId/disburse
  // Request: { verifiedByStaffId: string, claimMethod: 'Cash' | 'GCash' | 'Cheque', signatureProofUrl?: string }
  // Response: { claim: PayoutClaim, receiptNumber: string, disbursedAt: string }
  // Validation needed: claim must be in 'Eligible' status, scholar must present valid government/school ID
  markPayoutClaimed(claimId: string): Observable<PayoutClaim> {
    const allClaims = Object.values(this.payoutClaims).flat();
    const claim = allClaims.find((c) => c.id === claimId);
    if (!claim) {
      return throwError(() => new Error(`Claim ${claimId} not found`));
    }

    claim.claimStatus = 'Claimed';
    return of(claim).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete a payout schedule
   */
  deletePayoutSchedule(payoutId: string): Observable<boolean> {
    this.payoutSchedules = this.payoutSchedules.filter((p) => p.id !== payoutId);
    delete this.payoutBatches[payoutId];
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Create a new batch under a payout
   */
  createPayoutBatch(
    payoutId: string,
    payload: { batchName: string; dateScheduled: string; timeOfPayout: string; venue: string },
    assignedScholarIds: string[] = []
  ): Observable<PayoutBatch> {
    if (!this.payoutBatches[payoutId]) this.payoutBatches[payoutId] = [];
    const newBatch: PayoutBatch = {
      id: `pbatch-${payoutId}-${Date.now()}`,
      payoutId,
      batchName: payload.batchName,
      dateScheduled: payload.dateScheduled,
      timeOfPayout: payload.timeOfPayout,
      venue: payload.venue,
      assignedCount: assignedScholarIds.length || 50,
      claimedCount: 0,
      status: 'Incomplete'
    };
    this.payoutBatches[payoutId].push(newBatch);

    const payout = this.payoutSchedules.find((p) => p.id === payoutId);
    if (payout) {
      payout.noOfBatches = this.payoutBatches[payoutId].length;
      payout.assignedCount += newBatch.assignedCount;
    }
    return of(newBatch).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Delete a batch under a payout
   */
  deletePayoutBatch(payoutId: string, batchId: string): Observable<boolean> {
    if (this.payoutBatches[payoutId]) {
      this.payoutBatches[payoutId] = this.payoutBatches[payoutId].filter((b) => b.id !== batchId);
      const payout = this.payoutSchedules.find((p) => p.id === payoutId);
      if (payout) {
        payout.noOfBatches = this.payoutBatches[payoutId].length;
      }
    }
    delete this.payoutClaims[batchId];
    return of(true).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Save and update claims for a batch
   */
  savePayoutBatchClaims(batchId: string, claims: PayoutClaim[]): Observable<boolean> {
    this.payoutClaims[batchId] = claims;
    return of(true).pipe(delay(environment.mockDelayMs));
  }
}
