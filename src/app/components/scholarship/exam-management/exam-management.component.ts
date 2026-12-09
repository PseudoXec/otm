import { IconComponent } from '../../shared/icon/icon.component';
import { DialogDirective } from '../../shared/a11y/dialog.directive';
import { StackTableDirective } from '../../shared/table/stack-table.directive';
import { PageTrailService } from '../../../services/page-trail.service';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed, effect, untracked, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { paginate } from '../../../utils/paginate';
import { BatchMeta } from '../../shared/batch-card/batch-card.component';
import { StatCardComponent } from '../../shared/stat-card/stat-card.component';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { DateTimeEnhanceDirective } from '../../shared/datetime/datetime-enhance.directive';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ScholarshipDataService } from '../../../services/scholarship-data.service';
import { ToastService } from '../../../services/toast.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ExamSchedule, ExamBatch, ExamAttendee, Applicant } from '../../../models/scholarship.models';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { RecordModalComponent, RecordField } from '../../shared/record-modal/record-modal.component';
import { ToggleGroupComponent, ToggleOption } from '../../shared/toggle-group/toggle-group.component';
import { EmptyStateComponent } from '../../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../../shared/feedback/error-state.component';
import { SkeletonComponent } from '../../shared/feedback/skeleton.component';
import { BusyDirective } from '../../shared/feedback/busy.directive';
import { ProgressComponent } from '../../shared/feedback/progress.component';
import { debounced } from '../../../api/debounced';
import { CanWriteDirective } from '../../../guards/role.directives';
import { bindUrlState, readPage, readParam, toPage } from '../../../api/url-state';
import { ActivatedRoute } from '@angular/router';
import { applyServerErrors, notBlank, wholeNumber } from '../../../api/form-errors';
import { FieldErrorComponent } from '../../shared/feedback/field-error.component';
import { SCHOLAR_LIMITS } from '../../../models/validation';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-exam-management',
  standalone: true,
  imports: [FieldErrorComponent, CanWriteDirective, IconComponent, StackTableDirective, DialogDirective, StatCardComponent, DateTimeEnhanceDirective, SelectEnhanceDirective, PaginationComponent, CommonModule, FormsModule, ReactiveFormsModule, BadgeComponent, ToggleGroupComponent, EmptyStateComponent, ErrorStateComponent, SkeletonComponent, BusyDirective, ProgressComponent, RecordModalComponent],
  templateUrl: './exam-management.component.html',
  styleUrls: ['./exam-management.component.scss']
})
export class ExamManagementComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  readonly dataService = inject(ScholarshipDataService);

  readonly attendanceToggleOptions: ToggleOption[] = [
    { label: 'Present', value: 'Present' },
    { label: 'Absent', value: 'Absent', variant: 'danger' }
  ];

  // View Navigation: 'list' (main exams table) or 'detail' (batches view)
  readonly viewMode = signal<'list' | 'detail'>('list');
  readonly selectedExam = signal<ExamSchedule | null>(null);

  // Data Signals
  readonly examSchedules = signal<ExamSchedule[]>([]);
  readonly examBatches = signal<ExamBatch[]>([]);
  readonly selectedBatch = signal<ExamBatch | null>(null);

  // Filters & Search for Main Table
  private readonly route = inject(ActivatedRoute);
  readonly searchQuery = signal<string>(readParam(this.route, 'xq') ?? '');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly searchQueryQ = debounced(this.searchQuery);
  readonly filterExam = signal<string>(readParam(this.route, 'xexam') ?? 'All Exams');
  readonly filterDate = signal<string>(readParam(this.route, 'xdate') ?? '');
  readonly filterStatus = signal<string>(readParam(this.route, 'xstatus') ?? 'All Status');

  // KPI Metrics
  readonly totalExamTakers = computed(() =>
    this.examSchedules().reduce((sum, e) => sum + (e.assignedApplicants || 0), 0)
  );
  readonly totalBatches = computed(() =>
    this.examSchedules().reduce((sum, e) => sum + (e.batchesCount || 0), 0)
  );
  readonly totalPassed = computed(() => this.examSchedules().reduce((sum, e) => sum + (e.passedCount || 0), 0));
  readonly totalFailed = computed(() => this.examSchedules().reduce((sum, e) => sum + (e.failedCount || 0), 0));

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
  private localIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Filtered Exam List
  readonly filteredExams = computed(() => {
    let list = this.examSchedules();
    const q = this.searchQueryQ().trim().toLowerCase();

    if (q) {
      list = list.filter(
        (e) =>
          e.examName.toLowerCase().includes(q) ||
          e.venue.toLowerCase().includes(q) ||
          e.dateScheduled.toLowerCase().includes(q) ||
          (e.resultsStatus && e.resultsStatus.toLowerCase().includes(q))
      );
    }

    if (this.filterDate() && this.filterDate().trim() !== '') {
      const target = this.filterDate().trim();
      list = list.filter((e) => {
        if (!e.dateScheduled) return false;
        if (e.dateScheduled.includes(target)) return true;
        const normalized = e.dateScheduled.replace(/Sept\./i, 'Sep').replace(/\./g, '');
        const parsed = new Date(normalized);
        if (!isNaN(parsed.getTime())) {
          const y = parsed.getFullYear();
          const m = String(parsed.getMonth() + 1).padStart(2, '0');
          const d = String(parsed.getDate()).padStart(2, '0');
          return `${y}-${m}-${d}` === target;
        }
        return false;
      });
    }

    if (this.filterStatus() !== 'All Status') {
      list = list.filter((e) => e.status === this.filterStatus() || e.resultsStatus === this.filterStatus());
    }

    return list;
  });

  // Modals Visibility Signals
  readonly isScheduleModalOpen = signal<boolean>(false);
  readonly isAddBatchModalOpen = signal<boolean>(false);
  /** Set while the batch form is editing an existing batch (null = adding a new one). */
  readonly editingBatch = signal<ExamBatch | null>(null);
  readonly isAssignModalOpen = signal<boolean>(false);
  readonly isResultsModalOpen = signal<boolean>(false);
  /** Set while the schedule form is editing an existing exam (null = scheduling a new one). */
  readonly editingExam = signal<ExamSchedule | null>(null);
  /** Records shown in the "view details" popups. */
  readonly viewExam = signal<ExamSchedule | null>(null);
  readonly viewBatch = signal<ExamBatch | null>(null);
  readonly viewExamFields = computed<RecordField[]>(() => {
    const e = this.viewExam();
    return e ? [
      { label: 'Date', value: e.dateScheduled },
      { label: 'Venue', value: e.venue },
      { label: 'Passing score', value: e.passingScore },
      { label: 'Batches', value: e.batchesCount },
      { label: 'Assigned', value: e.assignedApplicants },
      { label: 'Present', value: e.presentAttendance },
      { label: 'Results', value: e.resultsStatus }
    ] : [];
  });
  readonly viewBatchFields = computed<RecordField[]>(() => {
    const b = this.viewBatch();
    return b ? [
      { label: 'Date', value: b.dateScheduled },
      { label: 'Time', value: b.timeOfExam },
      { label: 'Venue', value: b.venue },
      { label: 'Status', value: b.status },
      { label: 'Assigned', value: b.assignedCount },
      { label: 'Present', value: b.presentCount }
    ] : [];
  });

  // Assign Applicants State
  readonly assignSearchQuery = signal<string>('');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly assignSearchQueryQ = debounced(this.assignSearchQuery);
  readonly eligibleApplicants = signal<Applicant[]>([]);
  /** '' = every application batch */
  readonly assignApplicationBatch = signal<string>('');
  readonly eligibleBatchOptions = computed(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const a of this.eligibleApplicants()) {
      const row = counts.get(a.batchId ?? '') ?? { id: a.batchId ?? '', name: a.batchName || 'Batch', count: 0 };
      row.count++;
      counts.set(a.batchId ?? '', row);
    }
    return [...counts.values()].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
  });
  readonly selectedApplicantIds = signal<Set<string>>(new Set());

  readonly filteredEligibleApplicants = computed(() => {
    const q = this.assignSearchQueryQ().trim().toLowerCase();
    const batchId = this.assignApplicationBatch();
    const applicants = batchId ? this.eligibleApplicants().filter((a) => a.batchId === batchId) : this.eligibleApplicants();
    if (!q) return applicants;
    return applicants.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.school.toLowerCase().includes(q) ||
        a.barangay.toLowerCase().includes(q)
    );
  });

  // Batch Results State
  readonly selectedBatchAttendees = signal<ExamAttendee[]>([]);
  readonly attendeeSearch = signal<string>('');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly attendeeSearchQ = debounced(this.attendeeSearch);
  readonly filteredAttendees = computed(() => {
    const q = this.attendeeSearchQ().trim().toLowerCase();
    const list = this.selectedBatchAttendees();
    return q ? list.filter((a) => a.applicantName.toLowerCase().includes(q) || a.school.toLowerCase().includes(q)) : list;
  });
  /** True while the exam list is being fetched. */
  readonly loadingExams = signal<boolean>(true);
  readonly examsError = signal<string | null>(null);
  readonly loadingBatches = signal<boolean>(false);
  readonly batchesError = signal<string | null>(null);
  /** True while a create / assign / save request is running. */
  readonly saving = signal<boolean>(false);

  readonly resultsSummary = computed(() => {
    const l = this.selectedBatchAttendees();
    return {
      total: l.length,
      present: l.filter((a) => a.status === 'Present').length,
      recorded: l.filter((a) => a.status === 'Present' && a.score !== undefined && a.score !== null).length,
      passed: l.filter((a) => a.remarks === 'Passed').length,
      failed: l.filter((a) => a.remarks === 'Failed').length
    };
  });

  // Reactive Forms
  readonly scheduleExamForm = this.fb.group({
    examName: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.examName)]],
    dateScheduled: ['', [Validators.required]],
    venue: ['Bulwagan ng Victoria', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.venue)]],
    passingScore: [75, [Validators.required, wholeNumber, Validators.min(1), Validators.max(100)]]
  });

  readonly addBatchForm = this.fb.group({
    batchName: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.batchName)]],
    dateScheduled: ['', [Validators.required]],
    timeOfExam: ['08:00', [Validators.required]],
    venue: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.venue)]]
  });

  // Pagination State
  readonly currentPage = signal<number>(readPage(this.route, 'xp'));
  private readonly pageTrail = inject(PageTrailService);
  /** The exam drill-down extends the page header's breadcrumb trail (no second breadcrumb). */
  private readonly publishTrail = effect(() => {
    if (this.viewMode() === 'detail') {
      this.pageTrail.set({
        section: 'exam',
        sectionAction: () => this.backToExamList(),
        items: [{ label: this.selectedExam()?.examName ?? '' }]
      });
    } else {
      this.pageTrail.clear();
    }
  });

  ngOnDestroy(): void {
    this.pageTrail.clear();
  }  readonly pageSize = 10;
  readonly pagedExams = computed(() => paginate(this.filteredExams(), this.currentPage(), this.pageSize));
  readonly pagedBatches = computed(() => paginate(this.examBatches(), this.currentPage(), this.pageSize));
  /** Batch cards: the batch plus its (memoised) detail rows. */
  readonly pagedBatchCards = computed(() =>
    this.pagedBatches().map((batch) => ({
      batch,
      meta: [
        { icon: 'calendar', label: 'Date', value: batch.dateScheduled },
        { icon: 'clock', label: 'Time', value: batch.timeOfExam },
        { icon: 'pin', label: 'Venue', value: batch.venue },
        { icon: 'users', label: 'Assigned', value: `${batch.assignedCount} applicant${batch.assignedCount === 1 ? '' : 's'}` }
      ] as BatchMeta[]
    }))
  );
  readonly trackBatch = (_: number, c: { batch: ExamBatch }) => c.batch.id;

  ngOnInit(): void {
    this.loadExams();
  }

  loadExams(): void {
    this.examsError.set(null);
    this.dataService.getExamSchedules().subscribe({
      next: (schedules) => {
        this.examSchedules.set(schedules);
        this.loadingExams.set(false);
      },
      error: (e) => {
        this.loadingExams.set(false);
        this.examsError.set(this.toast.messageOf(e));
      }
    });
  }

  // ==========================================
  // Schedule Exam Flow (Modal 1)
  // ==========================================
  openScheduleExam(): void {
    this.editingExam.set(null);
    this.scheduleExamForm.reset({
      examName: '',
      dateScheduled: this.localIso(),
      venue: 'Bulwagan ng Victoria',
      passingScore: 75
    });
    this.isScheduleModalOpen.set(true);
  }

  /** The form takes ISO dates; stored exams keep display text like "Sep 20, 2026". */
  private toIsoDate(display: string): string {
    const d = new Date((display ?? '').replace(/Sept\./i, 'Sep').replace(/\./g, ''));
    return isNaN(d.getTime()) ? this.localIso() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  openEditExam(exam: ExamSchedule, event?: Event): void {
    event?.stopPropagation();
    this.editingExam.set(exam);
    this.scheduleExamForm.reset({
      examName: exam.examName,
      dateScheduled: this.toIsoDate(exam.dateScheduled),
      venue: exam.venue,
      passingScore: exam.passingScore
    });
    this.isScheduleModalOpen.set(true);
  }

  closeScheduleExam(): void {
    this.editingExam.set(null);
    this.isScheduleModalOpen.set(false);
  }

  submitScheduleExam(): void {
    if (this.scheduleExamForm.invalid) {
      this.scheduleExamForm.markAllAsTouched();
      return;
    }

    const val = this.scheduleExamForm.getRawValue();
    // Format date for display
    let formattedDate = val.dateScheduled || 'Sept. 20, 2026';
    if (val.dateScheduled && val.dateScheduled.includes('-')) {
      const parts = val.dateScheduled.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        formattedDate = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      }
    }

    if (this.saving()) return;
    this.saving.set(true);
    const editing = this.editingExam();
    const payload = {
      examName: val.examName!,
      dateScheduled: formattedDate,
      venue: val.venue!,
      passingScore: Number(val.passingScore)
    };
    const request$ = editing
      ? this.dataService.updateExamSchedule(editing.id, payload)
      : this.dataService.createExamSchedule(payload);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.isScheduleModalOpen.set(false);
        this.editingExam.set(null);
        if (editing && this.selectedExam()?.id === editing.id) this.selectedExam.set(saved);
        this.flash(editing ? `${val.examName} was updated.` : `${val.examName} was scheduled.`);
        this.loadExams();
      },
      error: (e) => {
        this.saving.set(false);
        this.failForm(e, this.scheduleExamForm);
      }
    });
  }

  // View-details popups (name + eye in the list, everything else in here)
  openExamView(exam: ExamSchedule, event?: Event): void {
    event?.stopPropagation();
    this.viewExam.set(exam);
  }
  closeExamView(): void { this.viewExam.set(null); }
  editViewedExam(): void {
    const e = this.viewExam();
    if (!e) return;
    this.closeExamView();
    this.openEditExam(e);
  }
  async deleteViewedExam(): Promise<void> {
    const e = this.viewExam();
    if (!e) return;
    this.closeExamView();
    await this.deleteExam(e);
  }
  openViewedExamBatches(): void {
    const e = this.viewExam();
    if (!e) return;
    this.closeExamView();
    this.openExamDetail(e);
  }

  openBatchView(batch: ExamBatch, event?: Event): void {
    event?.stopPropagation();
    this.viewBatch.set(batch);
  }
  closeBatchView(): void { this.viewBatch.set(null); }
  editViewedBatch(): void {
    const b = this.viewBatch();
    if (!b) return;
    this.closeBatchView();
    this.openEditBatch(b);
  }
  async deleteViewedBatch(): Promise<void> {
    const b = this.viewBatch();
    if (!b) return;
    this.closeBatchView();
    await this.deleteBatch(b);
  }
  assignViewedBatch(): void {
    const b = this.viewBatch();
    if (!b) return;
    this.closeBatchView();
    this.openAssignApplicants(b);
  }
  resultsViewedBatch(): void {
    const b = this.viewBatch();
    if (!b) return;
    this.closeBatchView();
    this.openBatchResults(b);
  }

  async deleteExam(exam: ExamSchedule, event?: Event): Promise<void> {
    event?.stopPropagation();
    const ok = await this.confirm.danger({
      title: 'Delete exam schedule?',
      message: `Delete "${exam.examName}" and everything scheduled under it?`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete exam',
      action: () => this.dataService.deleteExamSchedule(exam.id)
    });
    if (!ok) return;
    this.flash(`"${exam.examName}" was deleted.`);
    this.loadExams();
  }

  // ==========================================
  // Detail / Batches View Flow
  // ==========================================
  openExamDetail(exam: ExamSchedule): void {
    this.selectedExam.set(exam);
    this.currentPage.set(1);
    this.viewMode.set('detail');
    this.loadBatches(exam.id);
  }

  backToExamList(): void {
    this.currentPage.set(1);
    this.viewMode.set('list');
    this.selectedExam.set(null);
    this.examBatches.set([]);
  }

  loadBatches(examId: string): void {
    this.loadingBatches.set(true);
    this.batchesError.set(null);
    this.dataService.getExamBatches(examId).subscribe({
      next: (batches) => {
        this.examBatches.set(batches);
        this.loadingBatches.set(false);
      },
      error: (e) => {
        this.loadingBatches.set(false);
        this.batchesError.set(this.toast.messageOf(e));
      }
    });
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.filterExam.set('All Exams');
    this.filterDate.set('');
    this.filterStatus.set('All Status');
  }

  /** Re-reads the open exam, its batches and the exam list so every number stays in sync. */
  private refreshDetail(): void {
    this.loadExams();
    const exam = this.selectedExam();
    if (!exam) return;
    this.dataService.getExamSchedules().subscribe({ next: (all) => {
      const fresh = all.find((e) => e.id === exam.id);
      if (fresh) this.selectedExam.set(fresh);
    }, error: (e) => this.fail(e) });
    this.loadBatches(exam.id);
  }

  // ==========================================
  // Add Batch Flow (Modal 2)
  // ==========================================
  openAddBatch(): void {
    this.editingBatch.set(null);
    const exam = this.selectedExam();
    if (!exam) return;

    const currentCount = this.examBatches().length;
    this.addBatchForm.reset({
      batchName: `Batch ${currentCount + 1}`,
      dateScheduled: this.localIso(),
      timeOfExam: '08:00',
      venue: exam.venue
    });
    this.isAddBatchModalOpen.set(true);
  }

  openEditBatch(batch: ExamBatch, event?: Event): void {
    event?.stopPropagation();
    // the form takes 24h "HH:mm" and ISO dates, the stored batch has display text
    const d = new Date(batch.dateScheduled);
    const iso = isNaN(d.getTime()) ? this.localIso() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(batch.timeOfExam ?? '');
    let time = '08:00';
    if (m) {
      let h = parseInt(m[1], 10);
      if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
      time = `${String(h).padStart(2, '0')}:${m[2]}`;
    }
    this.editingBatch.set(batch);
    this.addBatchForm.reset({ batchName: batch.batchName, dateScheduled: iso, timeOfExam: time, venue: batch.venue });
    this.isAddBatchModalOpen.set(true);
  }

  closeAddBatch(): void {
    this.editingBatch.set(null);
    this.isAddBatchModalOpen.set(false);
  }

  submitAddBatch(): void {
    const exam = this.selectedExam();
    if (!exam || this.addBatchForm.invalid) {
      this.addBatchForm.markAllAsTouched();
      return;
    }

    const val = this.addBatchForm.getRawValue();
    let formattedDate = val.dateScheduled || exam.dateScheduled;
    if (val.dateScheduled && val.dateScheduled.includes('-')) {
      const parts = val.dateScheduled.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        formattedDate = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      }
    }

    // Convert 24h time to 12h AM/PM
    let formattedTime = val.timeOfExam || '8:00 AM';
    if (val.timeOfExam && val.timeOfExam.includes(':')) {
      const [hStr, mStr] = val.timeOfExam.split(':');
      const h = parseInt(hStr, 10);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 || 12;
      formattedTime = `${h12}:${mStr} ${ampm}`;
    }

    const editing = this.editingBatch();
    if (this.saving()) return;
    this.saving.set(true);
    const payload = {
          batchName: val.batchName!,
          dateScheduled: formattedDate,
          timeOfExam: formattedTime,
          venue: val.venue!
        };
    const request$ = editing
      ? this.dataService.updateExamBatch(exam.id, editing.id, payload)
      : this.dataService.createExamBatch(exam.id, payload, []);
    request$
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.isAddBatchModalOpen.set(false);
          this.editingBatch.set(null);
          this.flash(editing ? `${val.batchName} was updated.` : `${val.batchName} was added.`);
          this.refreshDetail();
        },
        error: (e) => {
          this.saving.set(false);
          this.failForm(e, this.addBatchForm);
        }
      });
  }

  async deleteBatch(batch: ExamBatch, event?: Event): Promise<void> {
    event?.stopPropagation();
    const exam = this.selectedExam();
    if (!exam) return;
    const ok = await this.confirm.danger({
      title: 'Delete batch?',
      message: `Delete "${batch.batchName}"? Its assigned applicants will go back to the eligible list.`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete batch',
      action: () => this.dataService.deleteExamBatch(exam.id, batch.id)
    });
    if (!ok) return;
    this.flash(`"${batch.batchName}" was deleted.`);
    this.refreshDetail();
  }

  // ==========================================
  // Assign Applicants Flow (Modal 3)
  // ==========================================
  openAssignApplicants(batch: ExamBatch): void {
    const exam = this.selectedExam();
    if (!exam) return;
    this.selectedBatch.set(batch);
    this.assignSearchQuery.set('');
    this.assignApplicationBatch.set('');
    this.selectedApplicantIds.set(new Set());
    this.assignedAttendees.set([]);
    // Only approved (Eligible for Examination) applicants who are not already in this exam.
    this.dataService.getEligibleForExam(exam.id).subscribe({ next: (eligible) => {
      this.eligibleApplicants.set(eligible);
      this.isAssignModalOpen.set(true);
    }, error: (e) => this.fail(e) });
    this.dataService.getExamAttendees(batch.id).subscribe({ next: (a) => this.assignedAttendees.set(a), error: (e) => this.fail(e) });
  }

  /** Who is already in the batch being assigned to, so a misclick can be undone. */
  readonly assignedAttendees = signal<ExamAttendee[]>([]);

  /** Results already saved for this person, so they can't be taken out any more. */
  isAttendeeLocked(a: ExamAttendee): boolean {
    return a.status !== 'Pending' || a.score !== undefined || this.selectedBatch()?.status === 'Completed';
  }

  removeAssigned(a: ExamAttendee): void {
    const batch = this.selectedBatch();
    const exam = this.selectedExam();
    if (!batch || !exam || this.saving()) return;
    this.saving.set(true);
    this.dataService.unassignApplicantFromExamBatch(batch.id, a.applicantId).subscribe({
      next: () => {
        this.saving.set(false);
        this.flash(`${a.applicantName} was removed from ${batch.batchName}.`, false);
        this.dataService.getExamAttendees(batch.id).subscribe({ next: (list) => this.assignedAttendees.set(list), error: (e) => this.fail(e) });
        this.dataService.getEligibleForExam(exam.id).subscribe({ next: (list) => this.eligibleApplicants.set(list), error: (e) => this.fail(e) });
        this.refreshDetail();
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e);
      }
    });
  }

  closeAssignApplicants(): void {
    this.isAssignModalOpen.set(false);
    this.selectedBatch.set(null);
  }

  toggleApplicantSelection(id: string): void {
    this.selectedApplicantIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  isApplicantSelected(id: string): boolean {
    return this.selectedApplicantIds().has(id);
  }

  toggleSelectAllApplicants(): void {
    const all = this.filteredEligibleApplicants();
    const current = this.selectedApplicantIds();
    const next = new Set(current);

    const allSelected = all.every((a) => next.has(a.id));
    if (allSelected) {
      all.forEach((a) => next.delete(a.id));
    } else {
      all.forEach((a) => next.add(a.id));
    }
    this.selectedApplicantIds.set(next);
  }

  submitAssignApplicants(): void {
    const batch = this.selectedBatch();
    if (!batch) return;
    if (this.saving()) return;
    const ids = [...this.selectedApplicantIds()];
    this.saving.set(true);
    this.dataService.assignApplicantsToExamBatch(batch.id, ids).subscribe({
      next: ({ added, skipped }) => {
        this.saving.set(false);
        this.isAssignModalOpen.set(false);
        this.selectedBatch.set(null);
        this.flash(
          `${added} applicant${added === 1 ? '' : 's'} assigned to ${batch.batchName}.` +
            (skipped ? ` ${skipped} skipped (no longer eligible).` : ''),
          false
        );
        this.refreshDetail();
      },
      error: (e) => {
        this.saving.set(false);
        this.isAssignModalOpen.set(false);
        this.selectedBatch.set(null);
        this.fail(e);
      }
    });
  }

  // ==========================================
  // Batch Results Flow (Modal 4)
  // ==========================================
  openBatchResults(batch: ExamBatch): void {
    this.selectedBatch.set(batch);
    this.attendeeSearch.set('');
    this.dataService.getExamAttendees(batch.id).subscribe({ next: (attendees) => {
      this.selectedBatchAttendees.set(attendees);
      this.isResultsModalOpen.set(true);
    }, error: (e) => this.fail(e) });
  }
  closeBatchResults(): void {
    this.isResultsModalOpen.set(false);
    this.selectedBatch.set(null);
    this.selectedBatchAttendees.set([]);
  }

  /** Remarks follow the exam's passing score: no score yet = Pending. */
  private recompute(att: ExamAttendee): void {
    const passing = this.selectedExam()?.passingScore ?? 75;
    if (att.status !== 'Present') {
      att.score = undefined;
      att.remarks = 'Pending';
    } else if (att.score === undefined || att.score === null) {
      att.remarks = 'Pending';
    } else {
      att.remarks = att.score >= passing ? 'Passed' : 'Failed';
    }
  }
  private bump(): void {
    this.selectedBatchAttendees.update((l) => [...l]);
  }
  toggleAttendeeStatus(att: ExamAttendee, status: 'Present' | 'Absent' | string): void {
    att.status = status as 'Present' | 'Absent';
    this.recompute(att);
    this.bump();
  }
  onScoreChange(att: ExamAttendee, value: unknown): void {
    const n = value === '' || value === null || value === undefined ? undefined : Number(value);
    att.score = n !== undefined && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : undefined;
    this.recompute(att);
    this.bump();
  }
  /** Marks everyone currently shown (after search) as present. */
  markAllPresent(): void {
    for (const att of this.filteredAttendees()) {
      if (att.status !== 'Present') {
        att.status = 'Present';
        this.recompute(att);
      }
    }
    this.bump();
  }
  async saveBatchResults(): Promise<void> {
    const batch = this.selectedBatch();
    if (!batch || this.saving()) return;
    const missing = this.resultsSummary().present - this.resultsSummary().recorded;
    if (missing > 0) {
      const ok = await this.confirm.ask({
        title: 'Some scores are missing',
        message: `${missing} present attendee${missing === 1 ? ' has' : 's have'} no score yet and will stay Pending.`,
        detail: 'You can come back and record them later.',
        confirmText: 'Save anyway'
      });
      if (!ok) return;
    }
    this.saving.set(true);
    this.dataService.saveExamResults(batch.id, this.selectedBatchAttendees()).subscribe({
      next: () => {
        const s = this.resultsSummary();
        this.saving.set(false);
        this.closeBatchResults();
        this.flash(`Results saved: ${s.passed} passed, ${s.failed} failed. Passed applicants are now scholars.`);
        this.refreshDetail();
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e);
      }
    });
  }

  /** Any change to search or filters starts again from page 1 (so the pager never points past the results). */
  private readonly resetPageOnFilter = effect(() => {
    this.searchQueryQ(); this.filterExam(); this.filterDate(); this.filterStatus();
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

  /** Exam list search, filters and page live in the address bar (xq, xexam, xdate, xstatus, xp). */
  private readonly url = bindUrlState(
    this.route,
    [
      { key: 'xq', get: () => this.searchQueryQ(), set: (v) => this.searchQuery.set(v ?? ''), default: '' },
      { key: 'xexam', get: () => this.filterExam(), set: (v) => this.filterExam.set(v ?? 'All Exams'), default: 'All Exams' },
      { key: 'xdate', get: () => this.filterDate(), set: (v) => this.filterDate.set(v ?? ''), default: '' },
      { key: 'xstatus', get: () => this.filterStatus(), set: (v) => this.filterStatus.set(v ?? 'All Status'), default: 'All Status' },
      { key: 'xp', get: () => this.currentPage(), set: (v) => this.currentPage.set(toPage(v)), default: 1 },
    ],
    () => this.viewMode() === 'list',
  );

  setPage(page: number): void {
    this.currentPage.set(page);
  }
}
