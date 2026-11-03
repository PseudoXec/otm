import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DateTimeEnhanceDirective } from '../../shared/datetime/datetime-enhance.directive';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { BARANGAYS } from '../../../models/barangays';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SidebarComponent, NavSection } from '../../shared/sidebar/sidebar.component';
import { HeaderComponent } from '../../shared/header/header.component';
import { StatCardComponent } from '../../shared/stat-card/stat-card.component';
import { DonutChartComponent } from '../../shared/donut-chart/donut-chart.component';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { ModalComponent } from '../../shared/modal/modal.component';
import { ExamManagementComponent } from '../exam-management/exam-management.component';
import { PayoutManagementComponent } from '../payout-management/payout-management.component';
import { ScholarsComponent } from '../scholars/scholars.component';
import { AdminDataService } from '../../../services/admin-data.service';
import { AuthService } from '../../../services/auth.service';
import { SectionTransitionService } from '../../../motion/section-transition.service';
import { Applicant, ApplicantBatch, DashboardStats } from '../../../models/scholarship.models';

/** Sidebar order: decides whether a section rises from below or drops from above */
const SECTION_ORDER: readonly NavSection[] = ['dashboard', 'application', 'exam', 'scholars', 'payout'];

@Component({
  selector: 'app-dashboard-staff',
  standalone: true,
  imports: [
    DateTimeEnhanceDirective,
    SelectEnhanceDirective,
    PaginationComponent,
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
  templateUrl: './dashboard-staff.component.html',
  styleUrls: ['./dashboard-staff.component.scss']
})
export class DashboardStaffComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly sections = inject(SectionTransitionService);
  readonly adminDataService = inject(AdminDataService);
  readonly authService = inject(AuthService);

  // Access check state & timeout fallback
  readonly accessState = signal<'checking' | 'authorized' | 'unauthorized' | 'timeout'>('checking');
  readonly errorMessage = signal<string | null>(null);
  private checkTimeoutId?: any;

  // Navigation
  readonly activeSection = signal<NavSection>('dashboard');

  // Dashboard tab data
  readonly stats = signal<DashboardStats | null>(null);

  // Application tab data
  readonly allApplicants = signal<Applicant[]>([]);
  readonly batches = signal<ApplicantBatch[]>([]);
  /** '' = all batches */
  readonly filterBatch = signal<string>('');
  readonly filterSearch = signal<string>('');
  readonly filterBarangay = signal<string>('All Barangay');
  readonly filterStatus = signal<string>('All Status');
  readonly notice = signal<{ text: string; error: boolean } | null>(null);

  readonly selectedBatchInfo = computed(() => this.batches().find((b) => b.id === this.filterBatch()) ?? null);
  /** Applicants of the selected batch (or everyone). */
  readonly scopedApplicants = computed(() =>
    this.filterBatch() ? this.allApplicants().filter((a) => a.batchId === this.filterBatch()) : this.allApplicants()
  );

  readonly filteredApplicants = computed(() => {
    let list = this.scopedApplicants();
    const q = this.filterSearch().trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.refNo.toLowerCase().includes(q) ||
          a.school.toLowerCase().includes(q)
      );
    }
    if (this.filterBarangay() !== 'All Barangay') {
      list = list.filter((a) => a.barangay === this.filterBarangay());
    }
    const st = this.filterStatus();
    if (st === 'Passed' || st === 'Failed') {
      list = list.filter((a) => a.examResult === st);
    } else if (st !== 'All Status') {
      list = list.filter((a) => a.status === st);
    }
    return list;
  });

  // Pagination for Application table
  readonly currentPage = signal<number>(1);
  readonly pageSize = signal<number>(10);

  readonly paginatedApplicants = computed(() => {
    const list = this.filteredApplicants();
    const start = (this.currentPage() - 1) * this.pageSize();
    return list.slice(start, start + this.pageSize());
  });

  readonly totalPages = computed(() => {
    return Math.max(1, Math.ceil(this.filteredApplicants().length / this.pageSize()));
  });

  selectBatch(id: string): void {
    this.filterBatch.set(id);
    this.currentPage.set(1);
  }

  setPage(page: number | string): void {
    if (typeof page === 'number' && page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  // Computed stats for application tab
  readonly totalApplicants = computed(() => this.scopedApplicants().length);
  readonly pendingCount = computed(() => this.scopedApplicants().filter((a) => a.status === 'Pending Review').length);
  readonly eligibleCount = computed(() => this.scopedApplicants().filter((a) => a.status === 'Eligible for Examination').length);
  readonly rejectedCount = computed(() => this.scopedApplicants().filter((a) => a.status === 'Rejected').length);

  // Modal states
  readonly isAddModalOpen = signal<boolean>(false);
  readonly isEditModalOpen = signal<boolean>(false);
  readonly isDeleteConfirmOpen = signal<boolean>(false);
  readonly selectedApplicant = signal<Applicant | null>(null);
  readonly isViewApplicantModalOpen = signal<boolean>(false);
  readonly selectedViewApplicant = signal<Applicant | null>(null);

  // Form for add/edit
  readonly applicantForm = this.fb.group({
    batchId: ['', Validators.required],
    name: ['', Validators.required],
    school: ['', Validators.required],
    course: ['', Validators.required],
    yearLevel: ['1st Year', Validators.required],
    barangay: [BARANGAYS[0], Validators.required],
    contactNumber: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    dateApplied: [this.todayIso(), Validators.required],
    reportOfGrade: [false],
    grade12Id: [false],
    goodMoral: [false],
    indigency: [false]
  });

  readonly barangays = BARANGAYS;
  readonly yearLevels = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

  ngOnInit(): void {
    this.verifyAccess();
  }

  verifyAccess(): void {
    this.accessState.set('checking');
    this.errorMessage.set(null);

    const user = this.authService.currentUser();
    if (!user) {
      this.accessState.set('unauthorized');
      this.errorMessage.set('Active user session not found. Please log in again.');
      return;
    }

    if (user.role === 'staff' || user.role === 'admin') {
      this.accessState.set('authorized');
      this.loadData();
    } else {
      this.accessState.set('unauthorized');
      this.errorMessage.set(
        `Access restricted: User "${user.name}" does not have staff or admin privileges.`
      );
    }
  }

  goToPortal(): void {
    this.router.navigate(['/portal']);
  }

  loadData(): void {
    this.reloadApplicantData();
  }

  /** Re-reads applicants, batches and dashboard numbers so every card stays in sync. */
  private reloadApplicantData(): void {
    this.adminDataService.getApplicants().subscribe((d) => this.allApplicants.set(d));
    this.adminDataService.getApplicantBatches().subscribe((d) => {
      this.batches.set(d);
      if (this.filterBatch() && !d.some((b) => b.id === this.filterBatch())) this.filterBatch.set('');
    });
    this.adminDataService.getDashboardStats().subscribe((d) => this.stats.set(d));
  }

  private todayIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  private isoToLabel(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  }
  private labelToIso(label: string): string {
    const d = new Date((label || '').replace(/Sept\./i, 'Sep').replace(/\./g, ''));
    return isNaN(d.getTime()) ? this.todayIso() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  private flash(text: string, error = false): void {
    this.notice.set({ text, error });
    setTimeout(() => this.notice.set(null), 4500);
  }
  private readonly fail = (e: unknown) => this.flash(e instanceof Error ? e.message : 'Something went wrong.', true);

  onSectionChanged(section: NavSection): void {
    this.sections.switch(SECTION_ORDER, this.activeSection(), section, () => this.activeSection.set(section));
    if (section === 'application' || section === 'dashboard') {
      this.reloadApplicantData();
    }
  }

  // ─── Application batches ─────────────────────────────────────────────────────
  readonly isBatchModalOpen = signal<boolean>(false);
  readonly batchNameInput = signal<string>('');
  private openAddAfterBatch = false;

  openBatchModal(thenAddApplicant = false): void {
    this.openAddAfterBatch = thenAddApplicant;
    this.batchNameInput.set(`Batch ${this.batches().length + 1}`);
    this.isBatchModalOpen.set(true);
  }

  submitBatch(): void {
    this.adminDataService.createApplicantBatch(this.batchNameInput()).subscribe({
      next: (batch) => {
        this.isBatchModalOpen.set(false);
        this.reloadApplicantData();
        this.selectBatch(batch.id);
        this.flash(`${batch.name} created.`);
        if (this.openAddAfterBatch) {
          this.openAddAfterBatch = false;
          setTimeout(() => this.openAddModal(), 400);
        }
      },
      error: this.fail
    });
  }

  deleteSelectedBatch(): void {
    const info = this.selectedBatchInfo();
    if (!info) return;
    this.adminDataService.deleteApplicantBatch(info.id).subscribe({
      next: () => {
        this.flash(`${info.name} deleted.`);
        this.filterBatch.set('');
        this.reloadApplicantData();
      },
      error: this.fail
    });
  }

  /** One click: approve everyone in the selected batch whose documents are complete. */
  approveBatchComplete(): void {
    const id = this.filterBatch();
    if (!id) return;
    this.adminDataService.approveCompleteInBatch(id).subscribe({
      next: (n) => {
        this.flash(n ? `${n} applicant${n > 1 ? 's' : ''} approved for the exam.` : 'No applicants with complete documents were waiting for review.');
        this.reloadApplicantData();
      },
      error: this.fail
    });
  }

  // ─── Add Applicant ───────────────────────────────────────────────────────────
  openAddModal(): void {
    if (!this.batches().length) {
      this.flash('Create a batch first, then add applicants to it.');
      this.openBatchModal(true);
      return;
    }
    this.applicantForm.reset({
      batchId: this.filterBatch() || this.batches()[this.batches().length - 1].id,
      name: '',
      school: '',
      course: '',
      yearLevel: '1st Year',
      barangay: BARANGAYS[0],
      contactNumber: '',
      email: '',
      dateApplied: this.todayIso(),
      reportOfGrade: false,
      grade12Id: false,
      goodMoral: false,
      indigency: false
    });
    this.isAddModalOpen.set(true);
  }

  submitAdd(): void {
    if (this.applicantForm.invalid) return;
    const val = this.applicantForm.getRawValue();
    const docsComplete = val.reportOfGrade && val.grade12Id && val.goodMoral && val.indigency;
    this.adminDataService.createApplicant({
      batchId: val.batchId!,
      name: val.name!,
      school: val.school!,
      course: val.course!,
      yearLevel: val.yearLevel!,
      barangay: val.barangay!,
      contactNumber: val.contactNumber!,
      email: val.email!,
      dateApplied: this.isoToLabel(val.dateApplied!),
      documentsStatus: docsComplete ? 'Complete' : 'Incomplete',
      documents: {
        reportOfGrade: !!val.reportOfGrade,
        grade12Id: !!val.grade12Id,
        goodMoral: !!val.goodMoral,
        indigency: !!val.indigency
      },
      status: 'Pending Review'
    }).subscribe({
      next: () => {
        this.isAddModalOpen.set(false);
        this.reloadApplicantData();
      },
      error: this.fail
    });
  }

  // ─── Edit Applicant ──────────────────────────────────────────────────────────
  openEditModal(applicant: Applicant): void {
    this.selectedApplicant.set(applicant);
    this.applicantForm.patchValue({
      batchId: applicant.batchId,
      name: applicant.name,
      school: applicant.school,
      course: applicant.course,
      yearLevel: applicant.yearLevel,
      barangay: applicant.barangay,
      contactNumber: applicant.contactNumber,
      email: applicant.email,
      dateApplied: this.labelToIso(applicant.dateApplied),
      reportOfGrade: applicant.documents.reportOfGrade,
      grade12Id: applicant.documents.grade12Id,
      goodMoral: applicant.documents.goodMoral,
      indigency: applicant.documents.indigency
    });
    this.isEditModalOpen.set(true);
  }

  submitEdit(): void {
    const target = this.selectedApplicant();
    if (!target || this.applicantForm.invalid) return;
    const val = this.applicantForm.getRawValue();
    const docsComplete = val.reportOfGrade && val.grade12Id && val.goodMoral && val.indigency;
    this.adminDataService.updateApplicant(target.id, {
      batchId: val.batchId!,
      name: val.name!,
      school: val.school!,
      course: val.course!,
      yearLevel: val.yearLevel!,
      barangay: val.barangay!,
      contactNumber: val.contactNumber!,
      email: val.email!,
      dateApplied: this.isoToLabel(val.dateApplied!),
      documentsStatus: docsComplete ? 'Complete' : 'Incomplete',
      documents: {
        reportOfGrade: !!val.reportOfGrade,
        grade12Id: !!val.grade12Id,
        goodMoral: !!val.goodMoral,
        indigency: !!val.indigency
      }
    }).subscribe({
      next: () => {
        this.isEditModalOpen.set(false);
        this.selectedApplicant.set(null);
        this.reloadApplicantData();
      },
      error: this.fail
    });
  }

  // ─── Delete Applicant ────────────────────────────────────────────────────────
  openDeleteConfirm(applicant: Applicant): void {
    this.selectedApplicant.set(applicant);
    this.isDeleteConfirmOpen.set(true);
  }

  confirmDelete(): void {
    const target = this.selectedApplicant();
    if (!target) return;
    this.adminDataService.deleteApplicant(target.id).subscribe({
      next: () => {
        this.isDeleteConfirmOpen.set(false);
        this.selectedApplicant.set(null);
        this.reloadApplicantData();
      },
      error: (e) => {
        this.isDeleteConfirmOpen.set(false);
        this.selectedApplicant.set(null);
        this.fail(e);
      }
    });
  }

  // ─── View & Review Applicant ─────────────────────────────────────────────────
  viewApplicant(applicant: Applicant): void {
    this.selectedViewApplicant.set(applicant);
    this.isViewApplicantModalOpen.set(true);
  }

  closeViewApplicant(): void {
    this.isViewApplicantModalOpen.set(false);
    this.selectedViewApplicant.set(null);
  }

  reviewApplicant(id: string, decision: 'Eligible for Examination' | 'Rejected'): void {
    this.adminDataService.updateApplicantStatus(id, decision).subscribe({
      next: () => {
        this.closeViewApplicant();
        this.reloadApplicantData();
      },
      error: (e) => {
        this.closeViewApplicant();
        this.fail(e);
      }
    });
  }

  get sectionTitle(): string {
    switch (this.activeSection()) {
      case 'dashboard': return 'Dashboard';
      case 'application': return 'Application Management';
      case 'exam': return 'Exam Management';
      case 'scholars': return 'Scholars';
      case 'payout': return 'Payout Management';
      default: return 'Staff Portal';
    }
  }

  get sectionSubtitle(): string {
    switch (this.activeSection()) {
      case 'dashboard': return 'Scholarship overview & recent submissions';
      case 'application': return 'Encode, update and manage applicant submissions';
      case 'exam': return 'Schedule batches, track attendance, and record results';
      case 'scholars': return 'Qualified scholars and their enrollment status';
      case 'payout': return 'Per-semester fund release to verified scholars';
      default: return '';
    }
  }
}
