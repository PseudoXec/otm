import { UploadedFiles } from '../../../services/uploaded-files.service';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed, effect, untracked } from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { StackTableDirective } from '../../shared/table/stack-table.directive';

import { DateTimeEnhanceDirective } from '../../shared/datetime/datetime-enhance.directive';
import {
  RecordModalComponent,
} from '../../shared/record-modal/record-modal.component';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { BARANGAYS } from '../../../models/barangays';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SectionUrlService } from '../../../services/section-url.service';
import { PageTrailService } from '../../../services/page-trail.service';
import { Crumb } from '../../shared/breadcrumbs/breadcrumbs.component';
import { SidebarComponent, NavSection } from '../../shared/sidebar/sidebar.component';
import { HeaderComponent } from '../../shared/header/header.component';
import { StatCardComponent } from '../../shared/stat-card/stat-card.component';
import { DonutChartComponent } from '../../shared/donut-chart/donut-chart.component';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { ModalComponent } from '../../shared/modal/modal.component';
import { EmptyStateComponent } from '../../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../../shared/feedback/error-state.component';
import { SkeletonComponent } from '../../shared/feedback/skeleton.component';
import { BusyDirective } from '../../shared/feedback/busy.directive';
import { ExamManagementComponent } from '../exam-management/exam-management.component';
import { PayoutManagementComponent } from '../payout-management/payout-management.component';
import { ScholarsComponent } from '../scholars/scholars.component';
import { ScholarshipDataService } from '../../../services/scholarship-data.service';
import { ToastService } from '../../../services/toast.service';
import { ConfirmService } from '../../../services/confirm.service';
import { AuthService } from '../../../services/auth.service';
import { SectionTransitionService } from '../../../motion/section-transition.service';
import {
  Applicant,
  ApplicantDocKey,
  DashboardStats,
  GENDERS,
  YEAR_LEVELS,
  ApplicantBatch,
  ResidentOption,
} from '../../../models/scholarship.models';
import { debounced } from '../../../api/debounced';
import { CanWriteDirective } from '../../../guards/role.directives';
import { bindUrlState, readPage, readParam, toPage } from '../../../api/url-state';
import { applyServerErrors, emailFormat, notBlank, phoneValidator, wholeNumber } from '../../../api/form-errors';
import { FieldErrorComponent } from '../../shared/feedback/field-error.component';
import { SCHOLAR_LIMITS } from '../../../models/validation';

/** Sidebar order: decides whether a section rises from below or drops from above */
const SECTION_ORDER: readonly NavSection[] = [
  'dashboard',
  'application',
  'exam',
  'scholars',
  'payout',
];

import { RecordHistoryComponent } from '../../shared/record-history/record-history.component';
import { AUDIT_ENTITY, HistoryTarget } from '../../../services/audit-log-api.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scholarship-dashboard',
  standalone: true,
  imports: [RecordHistoryComponent, FieldErrorComponent, CanWriteDirective, 
    IconComponent,
    StackTableDirective,
    RecordModalComponent,
    DateTimeEnhanceDirective,
    SelectEnhanceDirective,
    PaginationComponent,
    FormsModule,
    ReactiveFormsModule,
    SidebarComponent,
    HeaderComponent,
    StatCardComponent,
    DonutChartComponent,
    BadgeComponent,
    ModalComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonComponent,
    BusyDirective,
    ExamManagementComponent,
    PayoutManagementComponent,
    ScholarsComponent,
  ],
  templateUrl: './scholarship-dashboard.component.html',
  styleUrls: ['./scholarship-dashboard.component.scss'],
})
export class ScholarshipDashboardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly sections = inject(SectionTransitionService);
  private readonly route = inject(ActivatedRoute);
  private readonly sectionUrl = inject(SectionUrlService);
  private readonly pageTrail = inject(PageTrailService);
  readonly dataService = inject(ScholarshipDataService);
  readonly authService = inject(AuthService);

  // Access check state & timeout fallback
  readonly accessState = signal<'checking' | 'authorized' | 'unauthorized' | 'timeout'>('checking');
  readonly errorMessage = signal<string | null>(null);

  // Navigation
  readonly activeSection = signal<NavSection>('dashboard');

  // Dashboard tab data
  readonly stats = signal<DashboardStats | null>(null);
  /** True until the dashboard numbers (KPIs, chart, needs-action, exams) have arrived. */
  readonly loadingStats = signal<boolean>(true);

  // Application tab data
  readonly allApplicants = signal<Applicant[]>([]);
  /** True while applicants are being fetched (drives the table spinner). */
  readonly loadingApplicants = signal<boolean>(true);
  /** Message of the last failed applicant load; null when it loaded fine. */
  readonly loadError = signal<string | null>(null);
  /** True while a create / save / delete / review request is running (disables + spins the buttons). */
  readonly saving = signal<boolean>(false);
  readonly filterSearch = signal<string>(readParam(this.route, 'q') ?? '');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly filterSearchQ = debounced(this.filterSearch);
  readonly filterBarangay = signal<string>(readParam(this.route, 'brgy') ?? 'All Barangay');
  readonly filterStatus = signal<string>(readParam(this.route, 'status') ?? 'All Status');

  readonly filteredApplicants = computed(() => {
    let list = this.allApplicants();
    const q = this.filterSearchQ().trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.refNo.toLowerCase().includes(q) ||
          a.school.toLowerCase().includes(q),
      );
    }
    if (this.filterBarangay() !== 'All Barangay') {
      list = list.filter((a) => a.barangay === this.filterBarangay());
    }
    const st = this.filterStatus();
    if (st !== 'All Status') {
      list = list.filter((a) => a.status === st);
    }
    return list;
  });

  // Pagination for Application table
  readonly currentPage = signal<number>(readPage(this.route, 'page'));
  readonly pageSize = signal<number>(10);

  readonly paginatedApplicants = computed(() => {
    const list = this.filteredApplicants();
    const start = (this.currentPage() - 1) * this.pageSize();
    return list.slice(start, start + this.pageSize());
  });

  readonly totalPages = computed(() => {
    return Math.max(1, Math.ceil(this.filteredApplicants().length / this.pageSize()));
  });

  /** Any change to search or filters starts again from page 1 (so the pager never points past the results). */
  private readonly resetPageOnFilter = effect(() => {
    this.filterSearchQ();
    this.filterBarangay();
    this.filterStatus();
    untracked(() => {
      if (this.firstFilterRun) {
        this.firstFilterRun = false;
        return;
      }
      if (this.url.restoring) return;
      this.currentPage.set(1);
    });
  });
  private firstFilterRun = true;

  /** Search, filters and page of the Application table live in the address bar (q, brgy, status, page). */
  private readonly url = bindUrlState(
    this.route,
    [
      { key: 'q', get: () => this.filterSearchQ(), set: (v) => this.filterSearch.set(v ?? ''), default: '' },
      { key: 'brgy', get: () => this.filterBarangay(), set: (v) => this.filterBarangay.set(v ?? 'All Barangay'), default: 'All Barangay' },
      { key: 'status', get: () => this.filterStatus(), set: (v) => this.filterStatus.set(v ?? 'All Status'), default: 'All Status' },
      { key: 'page', get: () => this.currentPage(), set: (v) => this.currentPage.set(toPage(v)), default: 1 },
    ],
    () => this.activeSection() === 'application',
  );

  setPage(page: number | string): void {
    if (typeof page === 'number' && page >= 1 && page <= this.totalPages()) {
      this.currentPage.set(page);
    }
  }

  // Computed stats for application tab
  readonly totalApplicants = computed(() => this.allApplicants().length);
  readonly pendingCount = computed(
    () => this.allApplicants().filter((a) => a.status === 'Pending Review').length,
  );
  readonly eligibleCount = computed(
    () => this.allApplicants().filter((a) => a.status === 'Eligible for Examination').length,
  );
  readonly rejectedCount = computed(
    () => this.allApplicants().filter((a) => a.status === 'Rejected').length,
  );

  // Modal states
  readonly isAddModalOpen = signal<boolean>(false);
  readonly isEditModalOpen = signal<boolean>(false);
  readonly selectedApplicant = signal<Applicant | null>(null);
  readonly isViewApplicantModalOpen = signal<boolean>(false);
  readonly selectedViewApplicant = signal<Applicant | null>(null);

  // Form for add/edit
  readonly applicantForm = this.fb.group({
    citizenId: [null as number | null],
    batchId: [''], // set by assigning from an exam batch
    firstName: ['', [Validators.required, notBlank, Validators.maxLength(100)]],
    middleName: ['', [Validators.maxLength(100)]],
    lastName: ['', [Validators.required, notBlank, Validators.maxLength(100)]],
    suffixName: ['', [Validators.maxLength(32)]],
    gender: ['', Validators.required],
    birthDate: ['', Validators.required],
    course: ['', [Validators.required, notBlank, Validators.maxLength(200)]],
    yearLevel: ['', Validators.required],
    school: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.school)]],
    barangay: [BARANGAYS[0], Validators.required],
    contactNumber: ['', [Validators.required, phoneValidator, Validators.maxLength(SCHOLAR_LIMITS.phone)]],
    email: ['', [Validators.required, emailFormat, Validators.maxLength(SCHOLAR_LIMITS.email)]],
    dateApplied: [this.todayIso(), Validators.required],
    reportOfGrade: [false],
    grade12Id: [false],
    goodMoral: [false],
    indigency: [false],
  });

  /** The four required documents. Each one is uploaded, and counts as submitted once it has a file. */
  readonly docSlots: { key: ApplicantDocKey; name: string; hint: string; icon: string }[] = [
    { key: 'reportOfGrade', name: 'Report of Grade', hint: 'Upload a file', icon: '📄' },
    { key: 'grade12Id', name: 'Grade 12 I.D.', hint: 'Upload a file', icon: '🪪' },
    { key: 'goodMoral', name: 'Good Moral Cert.', hint: 'Upload a file', icon: '📋' },
    { key: 'indigency', name: 'Indigency Cert.', hint: 'Upload a file', icon: '📜' },
  ];
  /** Uploaded file names for the applicant being added or edited (real storage needs the backend). */
  readonly docFiles = signal<Partial<Record<ApplicantDocKey, string>>>({});
  readonly docError = signal<string>('');

  private readonly uploaded = inject(UploadedFiles);
  readonly barangays = BARANGAYS;
  readonly genders = GENDERS;
  readonly yearLevels = YEAR_LEVELS;

  ngOnInit(): void {
    this.verifyAccess();
  }

  /** Picking a file is what marks the document as submitted (the checkmark follows the upload). */
  onDocPicked(key: ApplicantDocKey, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      this.docError.set(`${file.name} is larger than 5MB.`);
      return;
    }
    this.docError.set('');
    this.uploaded.remember(file);
    this.docFiles.update((f) => ({ ...f, [key]: file.name }));
    this.applicantForm.get(key)?.setValue(true);
  }

  /** Link target for an uploaded file (opens in a new tab). Wired to the backend in ScholarshipDataService.documentUrl. */
  documentUrl(fileName: string): string {
    return this.dataService.documentUrl(fileName);
  }

  /** Only keeps file names of documents that are still marked as submitted. */
  private submittedFiles(val: { [K in ApplicantDocKey]?: boolean | null }): Partial<
    Record<ApplicantDocKey, string>
  > {
    const out: Partial<Record<ApplicantDocKey, string>> = {};
    for (const slot of this.docSlots) {
      const f = this.docFiles()[slot.key];
      if (val[slot.key] && f) out[slot.key] = f;
    }
    return out;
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

    this.accessState.set('authorized');
    this.loadData();
  }

  goToPortal(): void {
    this.router.navigate(['/portal']);
  }

  loadData(): void {
    this.reloadApplicantData();
  }

  /** Re-reads applicants and dashboard numbers so every card stays in sync. */
  retryLoad(): void {
    this.reloadApplicantData();
  }

  clearFilters(): void {
    this.filterSearch.set('');
    this.filterBarangay.set('All Barangay');
    this.filterStatus.set('All Status');
    this.currentPage.set(1);
  }

  private reloadApplicantData(): void {
    this.loadingApplicants.set(true);
    this.loadError.set(null);
    this.dataService.getApplicants().subscribe({
      next: (d) => {
        this.allApplicants.set(d);
        this.loadingApplicants.set(false);
      },
      error: (e) => {
        this.loadingApplicants.set(false);
        this.loadError.set(this.toast.messageOf(e));
      },
    });
    this.loadingStats.set(true);
    this.dataService.getDashboardStats().subscribe({
      next: (d) => {
        this.stats.set(d);
        this.loadingStats.set(false);
      },
      error: (e) => {
        this.loadingStats.set(false);
        this.fail(e);
      },
    });
  }

  private todayIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  private isoToLabel(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
  }
  private labelToIso(label: string): string {
    const d = new Date((label || '').replace(/Sept\./i, 'Sep').replace(/\./g, ''));
    return isNaN(d.getTime())
      ? this.todayIso()
      : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private flash(text: string, error = false): void {
    if (error) this.toast.error(text);
    else this.toast.success(text);
  }
  private readonly fail = (e: unknown) => this.toast.error(e);
  /** A form submit failed: field errors go under their inputs, anything else becomes a toast. */
  private failForm(e: unknown, form: FormGroup): void {
    if (!applyServerErrors(form, e)) this.fail(e);
  }

  /** Sidebar click: the section goes into the URL (?section=exam); the URL change then switches the view. */
  onSectionChanged(section: string): void {
    this.sectionUrl.go(this.route, section, 'dashboard');
  }

  private firstSection = true;
  /** Follows ?section= so refresh, Back / Forward and shared links all open the right section. */
  private readonly followUrl = this.sectionUrl
    .watch(this.route, SECTION_ORDER, 'dashboard')
    .pipe(takeUntilDestroyed())
    .subscribe({ next: (s) => {
      const section = s as NavSection;
      if (this.firstSection) {
        this.firstSection = false;
        this.activeSection.set(section);
        return;
      }
      if (section === this.activeSection()) return;
      this.sections.switch(SECTION_ORDER, this.activeSection(), section, () =>
        this.activeSection.set(section),
      );
      if (section === 'application' || section === 'dashboard') {
        this.reloadApplicantData();
      }
    }, error: (e) => this.fail(e) });

  /** Trail shown above the page title: Dashboards / MEAP / current section. */
  readonly crumbs = computed<Crumb[]>(() => {
    const trail: Crumb[] = [{ label: 'Dashboards', route: '/portal' }];
    if (this.activeSection() === 'dashboard') return [...trail, { label: 'MEAP' }];
    const mid: Crumb = { label: 'MEAP', action: () => this.onSectionChanged('dashboard') };
    // A drill-down (one exam's applicants, one payout's claims...) extends this same trail.
    const drill = this.pageTrail.drill();
    if (drill && drill.section === this.activeSection()) {
      return [
        ...trail,
        mid,
        { label: this.sectionTitle, action: drill.sectionAction },
        ...drill.items,
      ];
    }
    return [...trail, mid, { label: this.sectionTitle }];
  });

  // ─── Resident picker, exam batches, history ──────────────────────────────────
  readonly historyTarget = signal<HistoryTarget | null>(null);
  readonly AUDIT = AUDIT_ENTITY;
  readonly examBatches = signal<ApplicantBatch[]>([]);
  readonly residentQuery = signal('');
  readonly residentsState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  readonly linkedResident = signal<ResidentOption | null>(null);
  private readonly residents = signal<ResidentOption[]>([]);
  /** Up to six residents whose name contains what was typed (two letters or more). */
  readonly residentMatches = computed(() => {
    const q = this.residentQuery().trim().toLowerCase();
    if (q.length < 2) return [];
    return this.residents().filter((r) => r.name.toLowerCase().includes(q)).slice(0, 6);
  });

  private loadExamBatches(): void {
    this.dataService.getApplicantBatches().subscribe({ next: (b) => this.examBatches.set(b), error: () => this.examBatches.set([]) });
  }
  private loadResidents(): void {
    if (this.residentsState() === 'loading' || this.residentsState() === 'ready') return;
    this.residentsState.set('loading');
    this.dataService.getResidents().subscribe({
      next: (r) => { this.residents.set(r); this.residentsState.set('ready'); },
      error: () => this.residentsState.set('error'),
    });
  }
  pickResident(r: ResidentOption): void {
    const barangay = BARANGAYS.find((b) => b.toLowerCase() === r.barangay.trim().toLowerCase());
    this.applicantForm.patchValue({
      citizenId: r.id,
      firstName: r.firstName, middleName: r.middleName, lastName: r.lastName, suffixName: r.suffixName,
      gender: r.gender, birthDate: r.birthDate, school: r.school || this.applicantForm.value.school || '',
      contactNumber: r.contactNumber, email: r.email,
      ...(barangay ? { barangay } : {}),
    });
    this.linkedResident.set(r);
    this.residentQuery.set('');
  }
  unlinkResident(): void {
    this.applicantForm.patchValue({ citizenId: null });
    this.linkedResident.set(null);
  }

  // ─── Add Applicant ───────────────────────────────────────────────────────────
  openAddModal(): void {
    this.applicantForm.reset({
      firstName: '', middleName: '', lastName: '', suffixName: '', gender: '', birthDate: '', course: '', yearLevel: '',
      citizenId: null, batchId: '',
      school: '',
      barangay: BARANGAYS[0],
      contactNumber: '',
      email: '',
      dateApplied: this.todayIso(),
      reportOfGrade: false,
      grade12Id: false,
      goodMoral: false,
      indigency: false,
    });
    this.linkedResident.set(null);
    this.residentQuery.set('');
    this.loadResidents();
    this.loadExamBatches();
    this.docFiles.set({});
    this.docError.set('');
    this.isAddModalOpen.set(true);
  }

  submitAdd(): void {
    if (this.applicantForm.invalid || this.saving()) return;
    const val = this.applicantForm.getRawValue();
    const docsComplete = val.reportOfGrade && val.grade12Id && val.goodMoral && val.indigency;
    this.saving.set(true);
    this.dataService
      .createApplicant({
        batchId: val.batchId!,
        citizenId: val.citizenId ?? undefined,
        firstName: val.firstName!.trim(),
        middleName: val.middleName?.trim() ?? '', // '' clears it on the server
        lastName: val.lastName!.trim(),
        suffixName: val.suffixName?.trim() ?? '',
        gender: val.gender!,
        birthDate: val.birthDate!,
        course: val.course!.trim(),
        yearLevel: val.yearLevel!,
        name: [val.firstName, val.middleName, val.lastName, val.suffixName].map((x) => x?.trim()).filter(Boolean).join(' '),
        school: val.school!,
        barangay: val.barangay!,
        contactNumber: val.contactNumber!,
        email: val.email!,
        dateApplied: this.isoToLabel(val.dateApplied!),
        documentsStatus: docsComplete ? 'Complete' : 'Incomplete',
        documents: {
          reportOfGrade: !!val.reportOfGrade,
          grade12Id: !!val.grade12Id,
          goodMoral: !!val.goodMoral,
          indigency: !!val.indigency,
        },
        documentFiles: this.submittedFiles(val),
        status: 'Pending Review',
      })
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.isAddModalOpen.set(false);
          this.flash(`${created.name} was added to the applicants.`);
          this.reloadApplicantData();
        },
        error: (e) => {
          this.saving.set(false);
          this.failForm(e, this.applicantForm);
        },
      });
  }

  // ─── Edit Applicant ──────────────────────────────────────────────────────────
  openEditModal(applicant: Applicant): void {
    this.selectedApplicant.set(applicant);
    this.loadExamBatches();
    this.applicantForm.patchValue({
      citizenId: applicant.citizenId ?? null,
      batchId: applicant.batchId,
      firstName: applicant.firstName ?? applicant.name.split(' ')[0] ?? '',
      middleName: applicant.middleName ?? '',
      lastName: applicant.lastName ?? '',
      suffixName: applicant.suffixName ?? '',
      gender: applicant.gender ?? '',
      birthDate: applicant.birthDate ?? '',
      course: applicant.course ?? '',
      yearLevel: applicant.yearLevel ?? '',
      school: applicant.school,
      barangay: applicant.barangay,
      contactNumber: applicant.contactNumber,
      email: applicant.email,
      dateApplied: this.labelToIso(applicant.dateApplied),
      reportOfGrade: applicant.documents.reportOfGrade,
      grade12Id: applicant.documents.grade12Id,
      goodMoral: applicant.documents.goodMoral,
      indigency: applicant.documents.indigency,
    });
    this.docFiles.set({ ...(applicant.documentFiles ?? {}) });
    this.docError.set('');
    this.isEditModalOpen.set(true);
  }

  submitEdit(): void {
    const target = this.selectedApplicant();
    if (!target || this.applicantForm.invalid || this.saving()) return;
    const val = this.applicantForm.getRawValue();
    const docsComplete = val.reportOfGrade && val.grade12Id && val.goodMoral && val.indigency;
    this.saving.set(true);
    this.dataService
      .updateApplicant(target.id, {
        batchId: val.batchId!,
        firstName: val.firstName!.trim(),
        middleName: val.middleName?.trim() ?? '', // '' clears it on the server
        lastName: val.lastName!.trim(),
        suffixName: val.suffixName?.trim() ?? '',
        gender: val.gender!,
        birthDate: val.birthDate!,
        course: val.course!.trim(),
        yearLevel: val.yearLevel!,
        name: [val.firstName, val.middleName, val.lastName, val.suffixName].map((x) => x?.trim()).filter(Boolean).join(' '),
        school: val.school!,
        barangay: val.barangay!,
        contactNumber: val.contactNumber!,
        email: val.email!,
        dateApplied: this.isoToLabel(val.dateApplied!),
        documentsStatus: docsComplete ? 'Complete' : 'Incomplete',
        documents: {
          reportOfGrade: !!val.reportOfGrade,
          grade12Id: !!val.grade12Id,
          goodMoral: !!val.goodMoral,
          indigency: !!val.indigency,
        },
        documentFiles: this.submittedFiles(val),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.isEditModalOpen.set(false);
          this.selectedApplicant.set(null);
          this.flash(`${target.name}'s details were updated.`);
          this.reloadApplicantData();
        },
        error: (e) => {
          this.saving.set(false);
          this.failForm(e, this.applicantForm);
        },
      });
  }

  // ─── Delete Applicant ────────────────────────────────────────────────────────
  async openDeleteConfirm(applicant: Applicant): Promise<void> {
    const ok = await this.confirm.danger({
      title: 'Delete applicant?',
      message: `Permanently delete the record for ${applicant.name} (${applicant.refNo})?`,
      detail: 'All associated information will be removed from the system. This cannot be undone.',
      confirmText: 'Yes, delete record',
      action: () => this.dataService.deleteApplicant(applicant.id),
    });
    if (!ok) return;
    this.flash(`${applicant.name} was deleted.`);
    this.reloadApplicantData();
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

  async reviewApplicant(
    id: string,
    decision: 'Eligible for Examination' | 'Rejected',
  ): Promise<void> {
    if (this.saving()) return;
    const target = this.selectedViewApplicant();
    const name = target?.name ?? 'The applicant';
    if (decision === 'Rejected') {
      const ok = await this.confirm.danger({
        title: 'Reject this applicant?',
        message: `${name} will be marked as Rejected and will not be able to sit the exam.`,
        confirmText: 'Reject applicant',
      });
      if (!ok) return;
    }
    this.saving.set(true);
    this.dataService.updateApplicantStatus(id, decision).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeViewApplicant();
        if (decision === 'Rejected') this.toast.warning(`${name} was rejected.`);
        else this.flash(`${name} is now eligible for the exam.`);
        this.reloadApplicantData();
      },
      error: (e) => {
        this.saving.set(false);
        this.closeViewApplicant();
        this.fail(e);
      },
    });
  }

  get sectionTitle(): string {
    switch (this.activeSection()) {
      case 'dashboard':
        return 'Dashboard';
      case 'application':
        return 'Application Management';
      case 'exam':
        return 'Exam Management';
      case 'scholars':
        return 'Scholars';
      case 'payout':
        return 'Payout Management';
      default:
        return 'Scholarship';
    }
  }

  get sectionSubtitle(): string {
    switch (this.activeSection()) {
      case 'dashboard':
        return 'Scholarship overview & recent submissions';
      case 'application':
        return 'Encode, update and manage applicant submissions';
      case 'exam':
        return 'Schedule exams, assign applicants and rooms, and record results';
      case 'scholars':
        return 'Qualified scholars and their enrollment status';
      case 'payout':
        return 'Per-semester fund release to verified scholars';
      default:
        return '';
    }
  }
}
