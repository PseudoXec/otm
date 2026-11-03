import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { paginate } from '../../../utils/paginate';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { DateTimeEnhanceDirective } from '../../shared/datetime/datetime-enhance.directive';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { AdminDataService } from '../../../services/admin-data.service';
import { ExamSchedule, ExamBatch, ExamAttendee, Applicant, ApplicantBatch } from '../../../models/scholarship.models';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { ToggleGroupComponent, ToggleOption } from '../../shared/toggle-group/toggle-group.component';

@Component({
  selector: 'app-exam-management',
  standalone: true,
  imports: [DateTimeEnhanceDirective, SelectEnhanceDirective, PaginationComponent, CommonModule, FormsModule, ReactiveFormsModule, BadgeComponent, ToggleGroupComponent],
  templateUrl: './exam-management.component.html',
  styleUrls: ['./exam-management.component.scss']
})
export class ExamManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly adminDataService = inject(AdminDataService);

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
  readonly searchQuery = signal<string>('');
  readonly filterExam = signal<string>('All Exams');
  readonly filterDate = signal<string>('');
  readonly filterStatus = signal<string>('All Status');

  // KPI Metrics
  readonly totalExamTakers = computed(() =>
    this.examSchedules().reduce((sum, e) => sum + (e.assignedApplicants || 0), 0)
  );
  readonly totalBatches = computed(() =>
    this.examSchedules().reduce((sum, e) => sum + (e.batchesCount || 0), 0)
  );
  readonly totalPassed = computed(() => this.examSchedules().reduce((sum, e) => sum + (e.passedCount || 0), 0));
  readonly totalFailed = computed(() => this.examSchedules().reduce((sum, e) => sum + (e.failedCount || 0), 0));

  readonly notice = signal<{ text: string; error: boolean } | null>(null);
  private flash(text: string, error = false): void {
    this.notice.set({ text, error });
    setTimeout(() => this.notice.set(null), 4500);
  }
  private readonly fail = (e: unknown) => this.flash(e instanceof Error ? e.message : 'Something went wrong.', true);
  private localIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Filtered Exam List
  readonly filteredExams = computed(() => {
    let list = this.examSchedules();
    const q = this.searchQuery().trim().toLowerCase();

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
  readonly isAssignModalOpen = signal<boolean>(false);
  readonly isResultsModalOpen = signal<boolean>(false);

  // Assign Applicants State
  readonly assignSearchQuery = signal<string>('');
  readonly eligibleApplicants = signal<Applicant[]>([]);
  /** '' = every application batch */
  readonly assignApplicationBatch = signal<string>('');
  readonly eligibleBatchOptions = computed(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const a of this.eligibleApplicants()) {
      const row = counts.get(a.batchId) ?? { id: a.batchId, name: a.batchName || 'Batch', count: 0 };
      row.count++;
      counts.set(a.batchId, row);
    }
    return [...counts.values()].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
  });
  readonly selectedApplicantIds = signal<Set<string>>(new Set());

  readonly filteredEligibleApplicants = computed(() => {
    const q = this.assignSearchQuery().trim().toLowerCase();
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
  readonly filteredAttendees = computed(() => {
    const q = this.attendeeSearch().trim().toLowerCase();
    const list = this.selectedBatchAttendees();
    return q ? list.filter((a) => a.applicantName.toLowerCase().includes(q) || a.school.toLowerCase().includes(q)) : list;
  });
  readonly resultsSummary = computed(() => {
    const l = this.selectedBatchAttendees();
    return {
      total: l.length,
      present: l.filter((a) => a.status === 'Present').length,
      passed: l.filter((a) => a.remarks === 'Passed').length,
      failed: l.filter((a) => a.remarks === 'Failed').length
    };
  });

  // Reactive Forms
  readonly scheduleExamForm = this.fb.group({
    examName: ['', [Validators.required]],
    dateScheduled: ['', [Validators.required]],
    venue: ['Bulwagan ng Victoria', [Validators.required]],
    passingScore: [75, [Validators.required, Validators.min(1), Validators.max(100)]]
  });

  readonly addBatchForm = this.fb.group({
    batchName: ['', [Validators.required]],
    dateScheduled: ['', [Validators.required]],
    timeOfExam: ['08:00', [Validators.required]],
    venue: ['', [Validators.required]]
  });

  // Pagination State
  readonly currentPage = signal<number>(1);
  readonly pageSize = 10;
  readonly pagedExams = computed(() => paginate(this.filteredExams(), this.currentPage(), this.pageSize));
  readonly pagedBatches = computed(() => paginate(this.examBatches(), this.currentPage(), this.pageSize));

  ngOnInit(): void {
    this.loadExams();
  }

  loadExams(): void {
    this.adminDataService.getExamSchedules().subscribe((schedules) => {
      this.examSchedules.set(schedules);
    });
  }

  // ==========================================
  // Schedule Exam Flow (Modal 1)
  // ==========================================
  openScheduleExam(): void {
    this.scheduleExamForm.reset({
      examName: '',
      dateScheduled: this.localIso(),
      venue: 'Bulwagan ng Victoria',
      passingScore: 75
    });
    this.isScheduleModalOpen.set(true);
  }

  closeScheduleExam(): void {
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

    this.adminDataService
      .createExamSchedule({
        examName: val.examName!,
        dateScheduled: formattedDate,
        venue: val.venue!,
        passingScore: Number(val.passingScore)
      })
      .subscribe({
        next: () => {
          this.isScheduleModalOpen.set(false);
          this.loadExams();
        },
        error: this.fail
      });
  }

  deleteExam(exam: ExamSchedule, event: Event): void {
    event.stopPropagation();
    if (!confirm(`Are you sure you want to delete "${exam.examName}"?`)) return;

    this.adminDataService.deleteExamSchedule(exam.id).subscribe({
      next: () => this.loadExams(),
      error: this.fail
    });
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
    this.adminDataService.getExamBatches(examId).subscribe((batches) => {
      this.examBatches.set(batches);
    });
  }

  /** Re-reads the open exam, its batches and the exam list so every number stays in sync. */
  private refreshDetail(): void {
    this.loadExams();
    const exam = this.selectedExam();
    if (!exam) return;
    this.adminDataService.getExamSchedules().subscribe((all) => {
      const fresh = all.find((e) => e.id === exam.id);
      if (fresh) this.selectedExam.set(fresh);
    });
    this.loadBatches(exam.id);
  }

  // ==========================================
  // Add Batch Flow (Modal 2)
  // ==========================================
  openAddBatch(): void {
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

  closeAddBatch(): void {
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

    this.adminDataService
      .createExamBatch(
        exam.id,
        {
          batchName: val.batchName!,
          dateScheduled: formattedDate,
          timeOfExam: formattedTime,
          venue: val.venue!
        },
        []
      )
      .subscribe({
        next: () => {
          this.isAddBatchModalOpen.set(false);
          this.refreshDetail();
        },
        error: this.fail
      });
  }

  deleteBatch(batch: ExamBatch, event: Event): void {
    event.stopPropagation();
    const exam = this.selectedExam();
    if (!exam) return;
    if (!confirm(`Are you sure you want to delete "${batch.batchName}"?`)) return;

    this.adminDataService.deleteExamBatch(exam.id, batch.id).subscribe({
      next: () => this.refreshDetail(),
      error: this.fail
    });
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
    // Only approved (Eligible for Examination) applicants who are not already in this exam.
    this.adminDataService.getEligibleForExam(exam.id).subscribe((eligible) => {
      this.eligibleApplicants.set(eligible);
      this.isAssignModalOpen.set(true);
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
    const ids = [...this.selectedApplicantIds()];
    this.adminDataService.assignApplicantsToExamBatch(batch.id, ids).subscribe({
      next: ({ added, skipped }) => {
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
    this.adminDataService.getExamAttendees(batch.id).subscribe((attendees) => {
      this.selectedBatchAttendees.set(attendees);
      this.isResultsModalOpen.set(true);
    });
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
  saveBatchResults(): void {
    const batch = this.selectedBatch();
    if (!batch) return;
    this.adminDataService.saveExamResults(batch.id, this.selectedBatchAttendees()).subscribe({
      next: () => {
        const s = this.resultsSummary();
        this.closeBatchResults();
        this.flash(`Results saved: ${s.passed} passed, ${s.failed} failed. Passed applicants are now scholars.`);
        this.refreshDetail();
      },
      error: this.fail
    });
  }
  setPage(page: number): void {
    this.currentPage.set(page);
  }
}
