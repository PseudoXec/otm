import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SidebarComponent, NavSection } from '../../../shared/components/sidebar/sidebar.component';
import { HeaderComponent } from '../../../shared/components/header/header.component';
import { StatCardComponent } from '../../../shared/components/stat-card/stat-card.component';
import { BadgeComponent } from '../../../shared/components/badge/badge.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ExamManagementComponent } from '../modules/exam-management/exam-management.component';
import { PayoutManagementComponent } from '../modules/payout-management/payout-management.component';
import { ScholarsComponent } from '../modules/scholars/scholars.component';
import { StaffDataService, StaffDailyShift, IntakeTask } from '../services/staff-data.service';
import { AdminDataService } from '../services/admin-data.service';
import { SuperAdminService } from '../../../core/delegation/super-admin.service';
import { AuthService } from '../../../core/auth/auth.service';
import { Applicant } from '../../../shared/models/scholarship.models';

@Component({
  selector: 'app-dashboard-staff',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    SidebarComponent,
    HeaderComponent,
    StatCardComponent,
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
  readonly staffDataService = inject(StaffDataService);
  readonly adminDataService = inject(AdminDataService);
  readonly superAdminService = inject(SuperAdminService);
  readonly authService = inject(AuthService);

  // Access check state & timeout fallback
  readonly accessState = signal<'checking' | 'authorized' | 'unauthorized' | 'timeout'>('checking');
  readonly errorMessage = signal<string | null>(null);
  private checkTimeoutId?: any;

  // Navigation
  readonly activeSection = signal<NavSection>('dashboard');

  // Dashboard tab data
  readonly shift = signal<StaffDailyShift | null>(null);
  readonly tasks = signal<IntakeTask[]>([]);

  // Application tab data
  readonly allApplicants = signal<Applicant[]>([]);
  readonly filterSearch = signal<string>('');
  readonly filterBarangay = signal<string>('All Barangay');
  readonly filterStatus = signal<string>('All Status');

  readonly filteredApplicants = computed(() => {
    let list = this.allApplicants();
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
    if (this.filterStatus() !== 'All Status') {
      list = list.filter((a) => a.status === this.filterStatus());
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

  readonly pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    const pages: (number | string)[] = [];
    if (total <= 5) {
      for (let i = 1; i <= total; i++) pages.push(i);
    } else {
      pages.push(1);
      if (current > 3) pages.push('...');
      const start = Math.max(2, current - 1);
      const end = Math.min(total - 1, current + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (current < total - 2) pages.push('...');
      pages.push(total);
    }
    return pages;
  });

  setPage(page: number | string): void {
    if (typeof page === 'number' && page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  // Computed stats for application tab
  readonly totalApplicants = computed(() => this.allApplicants().length);
  readonly pendingCount = computed(() => this.allApplicants().filter((a) => a.status === 'Pending Review').length);
  readonly eligibleCount = computed(() => this.allApplicants().filter((a) => a.status === 'Eligible for Examination').length);
  readonly rejectedCount = computed(() => this.allApplicants().filter((a) => a.status === 'Rejected').length);

  // Modal states
  readonly isAddModalOpen = signal<boolean>(false);
  readonly isEditModalOpen = signal<boolean>(false);
  readonly isDeleteConfirmOpen = signal<boolean>(false);
  readonly selectedApplicant = signal<Applicant | null>(null);

  // Form for add/edit
  readonly applicantForm = this.fb.group({
    name: ['', Validators.required],
    school: ['', Validators.required],
    course: ['', Validators.required],
    yearLevel: ['1st Year', Validators.required],
    barangay: ['Poblacion', Validators.required],
    contactNumber: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    dateApplied: ['Sept. 10, 2026', Validators.required],
    reportOfGrade: [false],
    grade12Id: [false],
    goodMoral: [false],
    indigency: [false]
  });

  readonly barangays = ['Poblacion', 'San Gavino', 'San Isidro', 'Bagong Silang', 'Malinis'];
  readonly yearLevels = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

  ngOnInit(): void {
    this.verifyAccess();
  }

  verifyAccess(): void {
    this.accessState.set('checking');
    this.errorMessage.set(null);

    // Timeout safeguard: if permission verification hangs > 4s, show timeout state
    if (this.checkTimeoutId) {
      clearTimeout(this.checkTimeoutId);
    }
    this.checkTimeoutId = setTimeout(() => {
      if (this.accessState() === 'checking') {
        this.accessState.set('timeout');
        this.errorMessage.set(
          'Verification timed out: The dashboard authorization check did not respond in time.'
        );
      }
    }, 4000);

    const user = this.authService.currentUser();
    if (!user) {
      clearTimeout(this.checkTimeoutId);
      this.accessState.set('unauthorized');
      this.errorMessage.set('Active user session not found. Please log in again.');
      return;
    }

    // Verify against user_dashboard_access table in SuperAdminService
    this.superAdminService.verifyDashboardAccess(user.id, 'scholarship').subscribe({
      next: (hasAccess: boolean) => {
        clearTimeout(this.checkTimeoutId);
        if (hasAccess) {
          this.accessState.set('authorized');
          this.loadData();
        } else {
          this.accessState.set('unauthorized');
          this.errorMessage.set(
            `Access restricted: User "${user.name}" has not been granted access to the Scholarship Dashboard in the delegation system.`
          );
        }
      },
      error: (err: any) => {
        clearTimeout(this.checkTimeoutId);
        this.accessState.set('timeout');
        this.errorMessage.set(err?.message || 'Error checking user_dashboard_access.');
      }
    });
  }

  goToPortal(): void {
    this.router.navigate(['/portal']);
  }

  loadData(): void {
    this.staffDataService.getDailyShift().subscribe((d) => this.shift.set(d));
    this.staffDataService.getDailyTasks().subscribe((d) => this.tasks.set(d));
    this.adminDataService.getApplicants().subscribe((d) => this.allApplicants.set(d));
  }

  onSectionChanged(section: NavSection): void {
    this.activeSection.set(section);
    if (section === 'application') {
      this.adminDataService.getApplicants().subscribe((d) => this.allApplicants.set(d));
    }
  }

  toggleTask(task: IntakeTask): void {
    this.staffDataService.toggleTask(task.id).subscribe((updated) => {
      task.status = updated.status;
    });
  }

  // ─── Add Applicant ───────────────────────────────────────────────────────────
  openAddModal(): void {
    this.applicantForm.reset({
      name: '',
      school: '',
      course: '',
      yearLevel: '1st Year',
      barangay: 'Poblacion',
      contactNumber: '',
      email: '',
      dateApplied: 'Sept. 10, 2026',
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
      name: val.name!,
      school: val.school!,
      course: val.course!,
      yearLevel: val.yearLevel!,
      barangay: val.barangay!,
      contactNumber: val.contactNumber!,
      email: val.email!,
      dateApplied: val.dateApplied!,
      documentsStatus: docsComplete ? 'Complete' : 'Incomplete',
      documents: {
        reportOfGrade: !!val.reportOfGrade,
        grade12Id: !!val.grade12Id,
        goodMoral: !!val.goodMoral,
        indigency: !!val.indigency
      },
      status: 'Pending Review'
    }).subscribe((created) => {
      this.allApplicants.update((list) => [created, ...list]);
      this.isAddModalOpen.set(false);
    });
  }

  // ─── Edit Applicant ──────────────────────────────────────────────────────────
  openEditModal(applicant: Applicant): void {
    this.selectedApplicant.set(applicant);
    this.applicantForm.patchValue({
      name: applicant.name,
      school: applicant.school,
      course: applicant.course,
      yearLevel: applicant.yearLevel,
      barangay: applicant.barangay,
      contactNumber: applicant.contactNumber,
      email: applicant.email,
      dateApplied: applicant.dateApplied,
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
      name: val.name!,
      school: val.school!,
      course: val.course!,
      yearLevel: val.yearLevel!,
      barangay: val.barangay!,
      contactNumber: val.contactNumber!,
      email: val.email!,
      dateApplied: val.dateApplied!,
      documentsStatus: docsComplete ? 'Complete' : 'Incomplete',
      documents: {
        reportOfGrade: !!val.reportOfGrade,
        grade12Id: !!val.grade12Id,
        goodMoral: !!val.goodMoral,
        indigency: !!val.indigency
      }
    }).subscribe((updated) => {
      this.allApplicants.update((list) =>
        list.map((a) => (a.id === updated.id ? updated : a))
      );
      this.isEditModalOpen.set(false);
      this.selectedApplicant.set(null);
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
    this.adminDataService.deleteApplicant(target.id).subscribe(() => {
      this.allApplicants.update((list) => list.filter((a) => a.id !== target.id));
      this.isDeleteConfirmOpen.set(false);
      this.selectedApplicant.set(null);
    });
  }

  get sectionTitle(): string {
    switch (this.activeSection()) {
      case 'dashboard': return 'Staff Operations Desk';
      case 'application': return 'Application Management';
      case 'exam': return 'Exam Management';
      case 'scholars': return 'Scholars';
      case 'payout': return 'Payout Management';
      default: return 'Staff Portal';
    }
  }

  get sectionSubtitle(): string {
    switch (this.activeSection()) {
      case 'dashboard': return 'Daily shift overview & recent submissions';
      case 'application': return 'Encode, update and manage applicant submissions';
      case 'exam': return 'Schedule batches, track attendance, and record results';
      case 'scholars': return 'Qualified scholars and their enrollment status';
      case 'payout': return 'Per-semester fund release to verified scholars';
      default: return '';
    }
  }
}
