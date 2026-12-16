import { IconComponent } from '../../shared/icon/icon.component';
import { DialogDirective } from '../../shared/a11y/dialog.directive';
import { StackTableDirective } from '../../shared/table/stack-table.directive';
import { PageTrailService } from '../../../services/page-trail.service';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed, effect, untracked, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { paginate } from '../../../utils/paginate';
import { StatCardComponent } from '../../shared/stat-card/stat-card.component';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { DateTimeEnhanceDirective } from '../../shared/datetime/datetime-enhance.directive';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ScholarshipDataService } from '../../../services/scholarship-data.service';
import { ToastService } from '../../../services/toast.service';
import { ConfirmService } from '../../../services/confirm.service';
import { ExamSchedule, ExamAttendee, Applicant } from '../../../models/scholarship.models';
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

  // View Navigation: 'list' (main exams table) or 'detail' (one exam: who is assigned, and to which room)
  readonly viewMode = signal<'list' | 'detail'>('list');
  readonly selectedExam = signal<ExamSchedule | null>(null);

  // Data Signals
  readonly examSchedules = signal<ExamSchedule[]>([]);
  /** Everyone assigned to the open exam. */
  readonly attendees = signal<ExamAttendee[]>([]);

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
  readonly totalExams = computed(() => this.examSchedules().length);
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
  readonly isRoomModalOpen = signal<boolean>(false);
  readonly isAssignModalOpen = signal<boolean>(false);
  readonly isResultsModalOpen = signal<boolean>(false);
  /** Set while the schedule form is editing an existing exam (null = scheduling a new one). */
  readonly editingExam = signal<ExamSchedule | null>(null);
  /** Records shown in the "view details" popups. */
  readonly viewExam = signal<ExamSchedule | null>(null);
  readonly viewExamFields = computed<RecordField[]>(() => {
    const e = this.viewExam();
    return e ? [
      { label: 'Date', value: e.dateScheduled },
      { label: 'Time', value: e.timeOfExam },
      { label: 'Venue', value: e.venue },
      { label: 'Passing score', value: e.passingScore },
      { label: 'Rooms', value: e.roomsCount },
      { label: 'Assigned', value: e.assignedApplicants },
      { label: 'Present', value: e.presentAttendance },
      { label: 'Results', value: e.resultsStatus }
    ] : [];
  });
  // Assign Applicants State
  readonly assignSearchQuery = signal<string>('');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly assignSearchQueryQ = debounced(this.assignSearchQuery);
  readonly eligibleApplicants = signal<Applicant[]>([]);
  readonly selectedApplicantIds = signal<Set<string>>(new Set());

  readonly filteredEligibleApplicants = computed(() => {
    const q = this.assignSearchQueryQ().trim().toLowerCase();
    const applicants = this.eligibleApplicants();
    if (!q) return applicants;
    return applicants.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.school.toLowerCase().includes(q) ||
        a.barangay.toLowerCase().includes(q)
    );
  });

  // Results State: a working copy of the attendees, edited in the results popup and saved in one go
  readonly resultAttendees = signal<ExamAttendee[]>([]);
  readonly resultSearch = signal<string>('');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly resultSearchQ = debounced(this.resultSearch);
  readonly filteredResultAttendees = computed(() => {
    const q = this.resultSearchQ().trim().toLowerCase();
    const list = this.resultAttendees();
    return q ? list.filter((a) => a.applicantName.toLowerCase().includes(q) || a.school.toLowerCase().includes(q) || a.room.toLowerCase().includes(q)) : list;
  });

  // Open exam: who is assigned, searchable and filterable by room, with a checkbox column for "Assign room"
  readonly attendeeSearch = signal<string>('');
  private readonly attendeeSearchQ = debounced(this.attendeeSearch);
  /** '' = every room */
  readonly roomFilter = signal<string>('');
  readonly roomOptions = computed(() => {
    const counts = new Map<string, number>();
    for (const a of this.attendees()) counts.set(a.room, (counts.get(a.room) ?? 0) + 1);
    return [...counts.entries()]
      .sort((x, y) => x[0].localeCompare(y[0], undefined, { numeric: true }))
      .map(([room, count]) => ({ room, count }));
  });
  readonly filteredAttendees = computed(() => {
    const q = this.attendeeSearchQ().trim().toLowerCase();
    const room = this.roomFilter();
    return this.attendees().filter(
      (a) => (!room || a.room === room) && (!q || a.applicantName.toLowerCase().includes(q) || a.school.toLowerCase().includes(q))
    );
  });
  readonly selectedAttendeeIds = signal<Set<string>>(new Set());
  readonly allShownSelected = computed(() => {
    const shown = this.pagedAttendees();
    return shown.length > 0 && shown.every((a) => this.selectedAttendeeIds().has(a.id));
  });
  /** True while the exam list is being fetched. */
  readonly loadingExams = signal<boolean>(true);
  readonly examsError = signal<string | null>(null);
  readonly loadingAttendees = signal<boolean>(false);
  readonly attendeesError = signal<string | null>(null);
  /** True while a create / assign / save request is running. */
  readonly saving = signal<boolean>(false);

  readonly resultsSummary = computed(() => {
    const l = this.resultAttendees();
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
    timeOfExam: ['08:00', [Validators.required]],
    venue: ['Bulwagan ng Victoria', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.venue)]],
    passingScore: [75, [Validators.required, wholeNumber, Validators.min(1), Validators.max(100)]]
  });

  /** The room name typed in the "Assign applicants" and "Assign room" popups. */
  readonly roomForm = this.fb.group({
    room: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.room)]]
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
  readonly pagedAttendees = computed(() => paginate(this.filteredAttendees(), this.currentPage(), this.pageSize));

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
  // Schedule Exam Flow
  // ==========================================
  openScheduleExam(): void {
    this.editingExam.set(null);
    this.scheduleExamForm.reset({
      examName: '',
      dateScheduled: this.localIso(),
      timeOfExam: '08:00',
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
  /** The form takes 24h "HH:mm"; stored exams keep "8:00 AM". */
  private to24h(display: string): string {
    const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(display ?? '');
    if (!m) return '08:00';
    let h = parseInt(m[1], 10);
    if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
    return `${String(h).padStart(2, '0')}:${m[2]}`;
  }
  private to12h(time: string): string {
    if (!time || !time.includes(':')) return time || '8:00 AM';
    const [hStr, mStr] = time.split(':');
    const h = parseInt(hStr, 10);
    return `${h % 12 || 12}:${mStr} ${h >= 12 ? 'PM' : 'AM'}`;
  }

  openEditExam(exam: ExamSchedule, event?: Event): void {
    event?.stopPropagation();
    this.editingExam.set(exam);
    this.scheduleExamForm.reset({
      examName: exam.examName,
      dateScheduled: this.toIsoDate(exam.dateScheduled),
      timeOfExam: this.to24h(exam.timeOfExam),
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
      timeOfExam: this.to12h(val.timeOfExam!),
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

  // View-details popup (name + eye in the list, everything else in here)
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
  openViewedExamDetail(): void {
    const e = this.viewExam();
    if (!e) return;
    this.closeExamView();
    this.openExamDetail(e);
  }

  async deleteExam(exam: ExamSchedule, event?: Event): Promise<void> {
    event?.stopPropagation();
    const ok = await this.confirm.danger({
      title: 'Delete exam schedule?',
      message: `Delete "${exam.examName}" and everyone assigned to it?`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete exam',
      action: () => this.dataService.deleteExamSchedule(exam.id)
    });
    if (!ok) return;
    this.flash(`"${exam.examName}" was deleted.`);
    this.loadExams();
  }

  // ==========================================
  // Exam detail: who is assigned, and to which room
  // ==========================================
  openExamDetail(exam: ExamSchedule): void {
    this.selectedExam.set(exam);
    this.currentPage.set(1);
    this.attendeeSearch.set('');
    this.roomFilter.set('');
    this.selectedAttendeeIds.set(new Set());
    this.viewMode.set('detail');
    this.loadAttendees(exam.id);
  }

  backToExamList(): void {
    this.currentPage.set(1);
    this.viewMode.set('list');
    this.selectedExam.set(null);
    this.attendees.set([]);
    this.selectedAttendeeIds.set(new Set());
  }

  loadAttendees(examId: string): void {
    this.loadingAttendees.set(true);
    this.attendeesError.set(null);
    this.dataService.getExamAttendees(examId).subscribe({
      next: (list) => {
        this.attendees.set(list);
        // keep only selections that still exist
        const ids = new Set(list.map((a) => a.id));
        this.selectedAttendeeIds.update((sel) => new Set([...sel].filter((id) => ids.has(id))));
        this.loadingAttendees.set(false);
      },
      error: (e) => {
        this.loadingAttendees.set(false);
        this.attendeesError.set(this.toast.messageOf(e));
      }
    });
  }

  clearSearch(): void {
    this.searchQuery.set('');
    this.filterExam.set('All Exams');
    this.filterDate.set('');
    this.filterStatus.set('All Status');
  }

  /** Re-reads the open exam, its attendees and the exam list so every number stays in sync. */
  private refreshDetail(): void {
    this.loadExams();
    const exam = this.selectedExam();
    if (!exam) return;
    this.dataService.getExamSchedules().subscribe({ next: (all) => {
      const fresh = all.find((e) => e.id === exam.id);
      if (fresh) this.selectedExam.set(fresh);
    }, error: (e) => this.fail(e) });
    this.loadAttendees(exam.id);
  }

  /** Results already saved for this person, so they can't be taken out any more. */
  isAttendeeLocked(a: ExamAttendee): boolean {
    return a.status !== 'Pending' || a.score !== undefined;
  }

  removeAttendee(a: ExamAttendee): void {
    const exam = this.selectedExam();
    if (!exam || this.saving()) return;
    this.saving.set(true);
    this.dataService.unassignApplicantFromExam(exam.id, a.applicantId).subscribe({
      next: () => {
        this.saving.set(false);
        this.flash(`${a.applicantName} was removed from ${exam.examName}.`);
        this.refreshDetail();
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e);
      }
    });
  }

  // Row selection (for "Assign room")
  isAttendeeSelected(id: string): boolean {
    return this.selectedAttendeeIds().has(id);
  }
  toggleAttendeeSelection(id: string): void {
    this.selectedAttendeeIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  toggleSelectAllAttendees(): void {
    const shown = this.pagedAttendees();
    const all = this.allShownSelected();
    this.selectedAttendeeIds.update((set) => {
      const next = new Set(set);
      shown.forEach((a) => (all ? next.delete(a.id) : next.add(a.id)));
      return next;
    });
  }

  // ==========================================
  // Assign Applicants Flow (applicants + a room)
  // ==========================================
  openAssignApplicants(): void {
    const exam = this.selectedExam();
    if (!exam) return;
    this.assignSearchQuery.set('');
    this.selectedApplicantIds.set(new Set());
    this.roomForm.reset({ room: this.roomOptions().at(-1)?.room ?? '' });
    // Only approved (Eligible for Examination) applicants who are not already in an exam.
    this.dataService.getEligibleForExam(exam.id).subscribe({ next: (eligible) => {
      this.eligibleApplicants.set(eligible);
      this.isAssignModalOpen.set(true);
    }, error: (e) => this.fail(e) });
  }

  closeAssignApplicants(): void {
    this.isAssignModalOpen.set(false);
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
    const exam = this.selectedExam();
    if (!exam || this.saving()) return;
    if (this.roomForm.invalid) {
      this.roomForm.markAllAsTouched();
      return;
    }
    const room = this.roomForm.getRawValue().room!.trim();
    const ids = [...this.selectedApplicantIds()];
    this.saving.set(true);
    this.dataService.assignApplicantsToExam(exam.id, ids, room).subscribe({
      next: ({ added, skipped }) => {
        this.saving.set(false);
        this.isAssignModalOpen.set(false);
        this.flash(
          `${added} applicant${added === 1 ? '' : 's'} assigned to ${room}.` +
            (skipped ? ` ${skipped} skipped (no longer eligible).` : '')
        );
        this.refreshDetail();
      },
      error: (e) => {
        this.saving.set(false);
        this.failForm(e, this.roomForm);
      }
    });
  }

  // ==========================================
  // Assign Room Flow (move the ticked people to another room)
  // ==========================================
  openAssignRoom(): void {
    if (this.selectedAttendeeIds().size === 0) return;
    this.roomForm.reset({ room: '' });
    this.isRoomModalOpen.set(true);
  }
  closeAssignRoom(): void {
    this.isRoomModalOpen.set(false);
  }
  submitAssignRoom(): void {
    const exam = this.selectedExam();
    if (!exam || this.saving()) return;
    if (this.roomForm.invalid) {
      this.roomForm.markAllAsTouched();
      return;
    }
    const room = this.roomForm.getRawValue().room!.trim();
    const ids = [...this.selectedAttendeeIds()];
    this.saving.set(true);
    this.dataService.assignExamRoom(exam.id, ids, room).subscribe({
      next: (moved) => {
        this.saving.set(false);
        this.isRoomModalOpen.set(false);
        this.selectedAttendeeIds.set(new Set());
        this.flash(`${moved} applicant${moved === 1 ? '' : 's'} moved to ${room}.`);
        this.refreshDetail();
      },
      error: (e) => {
        this.saving.set(false);
        this.failForm(e, this.roomForm);
      }
    });
  }

  // ==========================================
  // Results Flow (attendance + scores for the whole exam)
  // ==========================================
  openResults(): void {
    const exam = this.selectedExam();
    if (!exam) return;
    this.resultSearch.set('');
    this.resultAttendees.set(this.attendees().map((a) => ({ ...a })));
    this.isResultsModalOpen.set(true);
  }
  closeResults(): void {
    this.isResultsModalOpen.set(false);
    this.resultAttendees.set([]);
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
    this.resultAttendees.update((l) => [...l]);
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
    for (const att of this.filteredResultAttendees()) {
      if (att.status !== 'Present') {
        att.status = 'Present';
        this.recompute(att);
      }
    }
    this.bump();
  }
  async saveResults(): Promise<void> {
    const exam = this.selectedExam();
    if (!exam || this.saving()) return;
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
    this.dataService.saveExamResults(exam.id, this.resultAttendees()).subscribe({
      next: () => {
        const s = this.resultsSummary();
        this.saving.set(false);
        this.closeResults();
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
    this.searchQueryQ(); this.filterExam(); this.filterDate(); this.filterStatus(); this.attendeeSearchQ(); this.roomFilter();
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
