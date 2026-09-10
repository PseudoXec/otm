import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SidebarComponent, NavSection } from '../../../shared/components/sidebar/sidebar.component';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { DonutChartComponent } from '../../../shared/components/donut-chart/donut-chart.component';
import { BadgeComponent } from '../../../shared/components/badge/badge.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ExamManagementComponent } from '../modules/exam-management/exam-management.component';
import { PayoutManagementComponent } from '../modules/payout-management/payout-management.component';
import { ScholarsComponent } from '../modules/scholars/scholars.component';
import { AdminDataService } from '../services/admin-data.service';
import { SuperAdminService } from '../../../core/delegation/super-admin.service';
import { AuthService } from '../../../core/auth/auth.service';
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

@Component({
  selector: 'app-dashboard-admin',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    SidebarComponent,
    HeaderComponent,
    StatCardComponent,
    DonutChartComponent,
    BadgeComponent,
    ModalComponent,
    ExamManagementComponent,
    PayoutManagementComponent,
    ScholarsComponent
  ],
  templateUrl: './dashboard-admin.component.html',
  styleUrls: ['./dashboard-admin.component.scss']
})
export class DashboardAdminComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  readonly adminDataService = inject(AdminDataService);
  readonly superAdminService = inject(SuperAdminService);
  readonly authService = inject(AuthService);

  // Access verification state with timeout protection
  readonly accessState = signal<'checking' | 'authorized' | 'unauthorized' | 'timeout'>('checking');
  readonly errorMessage = signal<string | null>(null);
  private checkTimeoutId?: any;

  // Active navigation section
  readonly activeSection = signal<NavSection>('dashboard');

  // Datasets
  readonly stats = signal<DashboardStats | null>(null);
  readonly applicants = signal<Applicant[]>([]);
  readonly examSchedules = signal<ExamSchedule[]>([]);
  readonly scholars = signal<Scholar[]>([]);
  readonly payoutSchedules = signal<PayoutSchedule[]>([]);

  // Filters
  readonly applicantFilterBarangay = signal<string>('All Barangay');
  readonly applicantFilterStatus = signal<string>('All Status');
  readonly applicantSearch = signal<string>('');

  readonly scholarFilterBarangay = signal<string>('All Barangay');
  readonly scholarFilterStatus = signal<string>('All Status');
  readonly scholarSearch = signal<string>('');

  // Modals state
  readonly isAddApplicantModalOpen = signal<boolean>(false);
  readonly isViewApplicantModalOpen = signal<boolean>(false);
  readonly isScheduleExamModalOpen = signal<boolean>(false);
  readonly isScholarProfileModalOpen = signal<boolean>(false);
  readonly isSchedulePayoutModalOpen = signal<boolean>(false);
  readonly isPayoutBatchModalOpen = signal<boolean>(false);
  readonly isEligibilityModalOpen = signal<boolean>(false);

  // Active selection for modals
  readonly selectedScholar = signal<Scholar | null>(null);
  readonly selectedViewApplicant = signal<Applicant | null>(null);
  readonly selectedPayout = signal<PayoutSchedule | null>(null);
  readonly selectedPayoutBatches = signal<PayoutBatch[]>([]);
  readonly selectedPayoutClaims = signal<PayoutClaim[]>([]);
  readonly selectedClaim = signal<PayoutClaim | null>(null);

  // ─── Exam Management drill-down state ───────────────────────────────────────
  /** null = list view; ExamSchedule = detail view */
  readonly examDetailView = signal<ExamSchedule | null>(null);
  readonly examBatches = signal<ExamBatch[]>([]);

  // Batch results drill-down (batch attendees table)
  readonly examResultsBatch = signal<ExamBatch | null>(null);
  readonly selectedBatchAttendees = signal<ExamAttendee[]>([]);

  // Add-Batch modal
  readonly isAddBatchModalOpen = signal<boolean>(false);
  // Assign applicants panel (shown alongside Add Batch)
  readonly assignSearchQuery = signal<string>('');
  readonly eligibleApplicants = signal<Applicant[]>([]);
  readonly selectedApplicantIds = signal<Set<string>>(new Set());

  readonly filteredEligibleApplicants = computed(() => {
    const q = this.assignSearchQuery().toLowerCase();
    return q
      ? this.eligibleApplicants().filter((a) =>
          a.name.toLowerCase().includes(q) ||
          a.school.toLowerCase().includes(q) ||
          a.barangay.toLowerCase().includes(q)
        )
      : this.eligibleApplicants();
  });

  // Forms
  readonly applicantForm = this.fb.group({
    name: ['', Validators.required],
    school: ['', Validators.required],
    course: ['', Validators.required],
    yearLevel: ['1st Year', Validators.required],
    barangay: ['Poblacion', Validators.required],
    contactNumber: ['0912 345 6789', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    dateApplied: ['Sept. 10, 2026', Validators.required],
    reportOfGrade: [true],
    grade12Id: [true],
    goodMoral: [true],
    indigency: [true]
  });

  readonly examForm = this.fb.group({
    examName: ['', Validators.required],
    dateScheduled: ['2026-09-20', Validators.required],
    venue: ['Bulwagan ng Victoria', Validators.required],
    passingScore: [75, [Validators.required, Validators.min(50), Validators.max(100)]]
  });

  readonly batchForm = this.fb.group({
    batchName: ['', Validators.required],
    dateScheduled: ['2026-09-20', Validators.required],
    timeOfExam: ['08:00', Validators.required],
    venue: ['Bulwagan ng Victoria', Validators.required]
  });

  readonly payoutForm = this.fb.group({
    payoutName: ['', Validators.required],
    dateStarted: ['2026-10-01', Validators.required],
    venue: ['Bulwagan ng Victoria', Validators.required]
  });

  ngOnInit(): void {
    this.verifyAccess();
  }

  verifyAccess(): void {
    this.accessState.set('checking');
    this.errorMessage.set(null);

    // Timeout fallback: if access verification or network hangs for > 4 seconds, do not spin forever
    if (this.checkTimeoutId) {
      clearTimeout(this.checkTimeoutId);
    }
    this.checkTimeoutId = setTimeout(() => {
      if (this.accessState() === 'checking') {
        this.accessState.set('timeout');
        this.errorMessage.set('Permission check timed out. The server did not respond in time.');
      }
    }, 4000);

    const user = this.authService.currentUser();
    if (!user) {
      clearTimeout(this.checkTimeoutId);
      this.accessState.set('unauthorized');
      this.errorMessage.set('User session not found. Please log in.');
      return;
    }

    // Verify against user_dashboard_access table in SuperAdminService
    this.superAdminService.verifyDashboardAccess(user.id, 'scholarship').subscribe({
      next: (hasAccess: boolean) => {
        clearTimeout(this.checkTimeoutId);
        if (hasAccess && (user.role === 'admin' || user.role === 'super_admin')) {
          this.accessState.set('authorized');
          this.loadAllData();
        } else if (hasAccess) {
          // Delegated user who is not an administrator -> safely redirect to the staff view
          this.router.navigate(['/dashboard-staff']);
        } else {
          this.accessState.set('unauthorized');
          this.errorMessage.set(
            `Access restricted: User "${user.name}" has not been granted delegation access to the Scholarship Dashboard in user_dashboard_access.`
          );
        }
      },
      error: (err: any) => {
        clearTimeout(this.checkTimeoutId);
        this.accessState.set('timeout');
        this.errorMessage.set(err?.message || 'Error verifying dashboard access.');
      }
    });
  }

  goToPortal(): void {
    this.router.navigate(['/portal']);
  }

  loadAllData(): void {
    this.adminDataService.getDashboardStats().subscribe((data) => this.stats.set(data));
    this.refreshApplicants();
    this.adminDataService.getExamSchedules().subscribe((data) => this.examSchedules.set(data));
    this.refreshScholars();
    this.adminDataService.getPayoutSchedules().subscribe((data) => this.payoutSchedules.set(data));
  }

  // Section Switcher
  onSectionChanged(section: NavSection): void {
    this.activeSection.set(section);
  }

  get sectionTitle(): string {
    switch (this.activeSection()) {
      case 'dashboard':
        return 'Dashboard';
      case 'application':
        return 'Application';
      case 'exam':
        return 'Exam Management';
      case 'scholars':
        return 'Scholars';
      case 'payout':
        return 'Payout Management';
    }
  }

  get sectionSubtitle(): string {
    switch (this.activeSection()) {
      case 'dashboard':
        return 'Scholarship Program Monitoring Dashboard';
      case 'application':
        return 'Review and verify applicant submissions';
      case 'exam':
        return 'Schedule batches, track attendance, and record results';
      case 'scholars':
        return 'Qualified scholars and their enrollment status';
      case 'payout':
        return 'Per-semester fund release to verified scholars';
    }
  }

  // ==================== APPLICANTS ====================
  refreshApplicants(): void {
    this.adminDataService
      .getApplicants({
        barangay: this.applicantFilterBarangay(),
        status: this.applicantFilterStatus(),
        search: this.applicantSearch()
      })
      .subscribe((data) => this.applicants.set(data));
  }

  openAddApplicantModal(): void {
    this.applicantForm.reset({
      name: '',
      school: '',
      course: '',
      yearLevel: '1st Year',
      barangay: 'Poblacion',
      contactNumber: '',
      email: '',
      dateApplied: '',
      reportOfGrade: false,
      grade12Id: false,
      goodMoral: false,
      indigency: false
    });
    this.isAddApplicantModalOpen.set(true);
  }

  viewApplicant(applicant: Applicant): void {
    this.selectedViewApplicant.set(applicant);
    this.isViewApplicantModalOpen.set(true);
  }

  saveNewApplicant(): void {
    if (this.applicantForm.invalid) {
      alert('Please fill out all required applicant fields.');
      return;
    }

    const val = this.applicantForm.getRawValue();
    this.adminDataService
      .createApplicant({
        name: val.name || '',
        school: val.school || '',
        course: val.course || '',
        yearLevel: val.yearLevel || '1st Year',
        barangay: val.barangay || 'Poblacion',
        contactNumber: val.contactNumber || '',
        email: val.email || '',
        dateApplied: val.dateApplied || 'Sept. 10, 2026',
        documentsStatus: val.reportOfGrade && val.grade12Id && val.goodMoral && val.indigency ? 'Complete' : 'Incomplete',
        documents: {
          reportOfGrade: !!val.reportOfGrade,
          grade12Id: !!val.grade12Id,
          goodMoral: !!val.goodMoral,
          indigency: !!val.indigency
        },
        status: 'Pending Review'
      })
      .subscribe(() => {
        this.isAddApplicantModalOpen.set(false);
        this.refreshApplicants();
      });
  }

  reviewApplicant(id: string, decision: 'Eligible for Examination' | 'Rejected'): void {
    this.adminDataService.updateApplicantStatus(id, decision).subscribe(() => {
      this.isViewApplicantModalOpen.set(false);
      this.selectedViewApplicant.set(null);
      this.refreshApplicants();
    });
  }

  deleteApplicant(id: string): void {
    if (confirm('Are you sure you want to remove this applicant submission?')) {
      this.adminDataService.deleteApplicant(id).subscribe(() => this.refreshApplicants());
    }
  }

  // ==================== EXAMS ====================
  openScheduleExamModal(): void {
    this.examForm.reset({
      examName: `Exam SY 2026-${new Date().getFullYear() + 1}`,
      dateScheduled: '2026-09-25',
      venue: 'Bulwagan ng Victoria',
      passingScore: 75
    });
    this.isScheduleExamModalOpen.set(true);
  }

  submitExam(): void {
    if (this.examForm.invalid) return;
    const val = this.examForm.getRawValue();
    this.adminDataService
      .createExamSchedule({
        examName: val.examName!,
        dateScheduled: val.dateScheduled!,
        venue: val.venue!,
        passingScore: val.passingScore!
      })
      .subscribe((created) => {
        this.isScheduleExamModalOpen.set(false);
        this.examSchedules.update((list) => [created, ...list]);
      });
  }

  deleteExam(exam: ExamSchedule): void {
    if (!confirm(`Delete "${exam.examName}"? All associated batches will be removed.`)) return;
    this.adminDataService.deleteExamSchedule(exam.id).subscribe(() => {
      this.examSchedules.update((list) => list.filter((e) => e.id !== exam.id));
    });
  }

  // ─── Exam Detail (drill-down) ───────────────────────────────────────────────
  openExamDetail(exam: ExamSchedule): void {
    this.examDetailView.set(exam);
    this.examResultsBatch.set(null);
    this.selectedBatchAttendees.set([]);
    this.adminDataService.getExamBatches(exam.id).subscribe((batches) => {
      this.examBatches.set(batches);
    });
  }

  backToExamList(): void {
    this.examDetailView.set(null);
    this.examBatches.set([]);
    this.examResultsBatch.set(null);
    this.selectedBatchAttendees.set([]);
  }

  deleteBatch(batch: ExamBatch): void {
    const exam = this.examDetailView();
    if (!exam) return;
    if (!confirm(`Delete "${batch.batchName}"?`)) return;
    this.adminDataService.deleteExamBatch(exam.id, batch.id).subscribe(() => {
      this.examBatches.update((list) => list.filter((b) => b.id !== batch.id));
    });
  }

  // ─── Add Batch & Assign Applicants ─────────────────────────────────────────
  openAddBatchModal(): void {
    const exam = this.examDetailView();
    if (!exam) return;
    this.batchForm.reset({
      batchName: `Batch ${(this.examBatches().length + 1)}`,
      dateScheduled: exam.dateScheduled,
      timeOfExam: '08:00',
      venue: exam.venue
    });
    this.selectedApplicantIds.set(new Set());
    this.assignSearchQuery.set('');
    this.adminDataService
      .getApplicants({ status: 'Eligible for Examination' })
      .subscribe((list) => this.eligibleApplicants.set(list));
    this.isAddBatchModalOpen.set(true);
  }

  toggleAssignApplicant(id: string): void {
    this.selectedApplicantIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  submitAddBatch(): void {
    const exam = this.examDetailView();
    if (!exam || this.batchForm.invalid) return;
    const val = this.batchForm.getRawValue();
    const ids = [...this.selectedApplicantIds()];
    this.adminDataService
      .createExamBatch(
        exam.id,
        {
          batchName: val.batchName!,
          dateScheduled: val.dateScheduled!,
          timeOfExam: val.timeOfExam!,
          venue: val.venue!
        },
        ids
      )
      .subscribe((batch) => {
        this.examBatches.update((list) => [...list, batch]);
        this.examDetailView.update((e) => e ? { ...e, batchesCount: e.batchesCount + 1, assignedApplicants: e.assignedApplicants + ids.length } : e);
        this.isAddBatchModalOpen.set(false);
      });
  }

  // ─── Batch Results ──────────────────────────────────────────────────────────
  openBatchResults(batch: ExamBatch): void {
    this.examResultsBatch.set(batch);
    this.adminDataService.getExamAttendees(batch.id).subscribe((attendees) => {
      this.selectedBatchAttendees.set(attendees);
    });
  }

  closeResults(): void {
    this.examResultsBatch.set(null);
    this.selectedBatchAttendees.set([]);
  }

  toggleAttendeeStatus(att: ExamAttendee, status: 'Present' | 'Absent'): void {
    att.status = status;
    att.remarks = status === 'Present' ? 'Passed' : 'Failed';
  }

  saveBatchResults(): void {
    const batch = this.examResultsBatch();
    if (!batch) return;
    this.adminDataService
      .saveExamResults(batch.id, this.selectedBatchAttendees())
      .subscribe(() => {
        alert('Results saved successfully!');
        this.closeResults();
      });
  }

  // ==================== SCHOLARS ====================
  refreshScholars(): void {
    this.adminDataService
      .getScholars({
        barangay: this.scholarFilterBarangay(),
        status: this.scholarFilterStatus(),
        search: this.scholarSearch()
      })
      .subscribe((data) => this.scholars.set(data));
  }

  viewScholarProfile(scholar: Scholar): void {
    this.selectedScholar.set(scholar);
    this.isScholarProfileModalOpen.set(true);
  }

  // ==================== PAYOUTS ====================
  openSchedulePayoutModal(): void {
    this.payoutForm.reset({
      payoutName: `Payout SY 2026-${new Date().getFullYear() + 1}`,
      dateStarted: '2026-10-15',
      venue: 'Bulwagan ng Victoria'
    });
    this.isSchedulePayoutModalOpen.set(true);
  }

  submitPayout(): void {
    if (this.payoutForm.invalid) return;
    const val = this.payoutForm.getRawValue();
    this.adminDataService
      .createPayoutSchedule({
        payoutName: val.payoutName!,
        dateStarted: val.dateStarted!,
        venue: val.venue!
      })
      .subscribe(() => {
        this.isSchedulePayoutModalOpen.set(false);
        this.adminDataService.getPayoutSchedules().subscribe((d) => this.payoutSchedules.set(d));
      });
  }

  openPayoutBatch(payout: PayoutSchedule): void {
    this.selectedPayout.set(payout);
    this.adminDataService.getPayoutBatches(payout.id).subscribe((batches) => {
      this.selectedPayoutBatches.set(batches);
      if (batches.length > 0) {
        this.adminDataService.getPayoutClaims(batches[0].id).subscribe((claims) => {
          this.selectedPayoutClaims.set(claims);
        });
      }
    });
    this.isPayoutBatchModalOpen.set(true);
  }

  openEligibilityReview(claim: PayoutClaim): void {
    this.selectedClaim.set(claim);
    this.isEligibilityModalOpen.set(true);
  }

  confirmEligibility(isEligible: boolean): void {
    const claim = this.selectedClaim();
    if (!claim) return;
    this.adminDataService
      .verifyPayoutEligibility(claim.id, isEligible, isEligible)
      .subscribe((updated) => {
        claim.eligibilityStatus = updated.eligibilityStatus;
        claim.reportOfGradePassed = updated.reportOfGradePassed;
        this.isEligibilityModalOpen.set(false);
      });
  }

  markClaimAsReleased(claim: PayoutClaim): void {
    this.adminDataService.markPayoutClaimed(claim.id).subscribe((updated) => {
      claim.claimStatus = updated.claimStatus;
    });
  }
}
