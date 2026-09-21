import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { AdminDataService } from '../../../services/admin-data.service';
import { ExamSchedule, ExamBatch, ExamAttendee, Applicant } from '../../../models/scholarship.models';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { ToggleGroupComponent, ToggleOption } from '../../shared/toggle-group/toggle-group.component';

@Component({
  selector: 'app-exam-management',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, BadgeComponent, ToggleGroupComponent],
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
  readonly totalPassed = computed(() => {
    // Dynamic or baseline passed count
    const total = this.examSchedules().reduce((sum, e) => sum + (e.presentAttendance || 0), 0);
    return Math.round(total * 0.87);
  });
  readonly totalFailed = computed(() => {
    const total = this.examSchedules().reduce((sum, e) => sum + (e.presentAttendance || 0), 0);
    return Math.max(0, total - this.totalPassed());
  });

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
  readonly selectedApplicantIds = signal<Set<string>>(new Set());

  readonly filteredEligibleApplicants = computed(() => {
    const q = this.assignSearchQuery().trim().toLowerCase();
    const applicants = this.eligibleApplicants();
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

  // Reactive Forms
  readonly scheduleExamForm = this.fb.group({
    examName: ['', [Validators.required]],
    dateScheduled: ['', [Validators.required]],
    venue: ['Bulwagan ng Victoria', [Validators.required]],
    status: ['Upcoming', [Validators.required]]
  });

  readonly addBatchForm = this.fb.group({
    batchName: ['', [Validators.required]],
    dateScheduled: ['', [Validators.required]],
    timeOfExam: ['08:00', [Validators.required]],
    venue: ['', [Validators.required]]
  });

  // Pagination State
  readonly currentPage = signal<number>(1);
  readonly pages = [1, 2, 3, 15];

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
    const today = new Date().toISOString().split('T')[0];
    this.scheduleExamForm.reset({
      examName: '',
      dateScheduled: today,
      venue: 'Bulwagan ng Victoria',
      status: 'Upcoming'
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
        passingScore: 75
      })
      .subscribe((newExam) => {
        newExam.status = (val.status as any) || 'Upcoming';
        this.examSchedules.update((list) => [newExam, ...list]);
        this.isScheduleModalOpen.set(false);
      });
  }

  deleteExam(exam: ExamSchedule, event: Event): void {
    event.stopPropagation();
    if (!confirm(`Are you sure you want to delete "${exam.examName}"?`)) return;

    this.adminDataService.deleteExamSchedule(exam.id).subscribe(() => {
      this.examSchedules.update((list) => list.filter((e) => e.id !== exam.id));
    });
  }

  // ==========================================
  // Detail / Batches View Flow
  // ==========================================
  openExamDetail(exam: ExamSchedule): void {
    this.selectedExam.set(exam);
    this.viewMode.set('detail');
    this.loadBatches(exam.id);
  }

  backToExamList(): void {
    this.viewMode.set('list');
    this.selectedExam.set(null);
    this.examBatches.set([]);
  }

  loadBatches(examId: string): void {
    this.adminDataService.getExamBatches(examId).subscribe((batches) => {
      this.examBatches.set(batches);
    });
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
      dateScheduled: new Date().toISOString().split('T')[0],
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
      .subscribe((batch) => {
        this.examBatches.update((list) => [...list, batch]);
        this.selectedExam.update((e) =>
          e ? { ...e, batchesCount: e.batchesCount + 1 } : e
        );
        this.examSchedules.update((all) =>
          all.map((e) => (e.id === exam.id ? { ...e, batchesCount: e.batchesCount + 1 } : e))
        );
        this.isAddBatchModalOpen.set(false);
      });
  }

  deleteBatch(batch: ExamBatch, event: Event): void {
    event.stopPropagation();
    const exam = this.selectedExam();
    if (!exam) return;
    if (!confirm(`Are you sure you want to delete "${batch.batchName}"?`)) return;

    this.adminDataService.deleteExamBatch(exam.id, batch.id).subscribe(() => {
      this.examBatches.update((list) => list.filter((b) => b.id !== batch.id));
      this.selectedExam.update((e) =>
        e ? { ...e, batchesCount: Math.max(0, e.batchesCount - 1) } : e
      );
    });
  }

  // ==========================================
  // Assign Applicants Flow (Modal 3)
  // ==========================================
  openAssignApplicants(batch: ExamBatch): void {
    this.selectedBatch.set(batch);
    this.assignSearchQuery.set('');
    this.selectedApplicantIds.set(new Set());

    this.adminDataService.getApplicants().subscribe((applicants) => {
      // Include all applicants eligible or pending review
      const eligible = applicants.filter(
        (a) => a.status === 'Eligible for Examination' || a.documentsStatus === 'Complete'
      );
      this.eligibleApplicants.set(eligible.length ? eligible : applicants.slice(0, 8));

      // Pre-select some for demo realism if desired
      const initial = new Set<string>();
      this.eligibleApplicants().slice(0, 3).forEach((a) => initial.add(a.id));
      this.selectedApplicantIds.set(initial);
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
    const exam = this.selectedExam();
    if (!batch || !exam) return;

    const count = this.selectedApplicantIds().size;
    this.examBatches.update((batches) =>
      batches.map((b) =>
        b.id === batch.id ? { ...b, assignedCount: b.assignedCount + count } : b
      )
    );

    this.selectedExam.update((e) =>
      e ? { ...e, assignedApplicants: e.assignedApplicants + count } : e
    );

    this.examSchedules.update((all) =>
      all.map((e) =>
        e.id === exam.id ? { ...e, assignedApplicants: e.assignedApplicants + count } : e
      )
    );

    this.isAssignModalOpen.set(false);
    this.selectedBatch.set(null);
  }

  // ==========================================
  // Batch Results Flow (Modal 4)
  // ==========================================
  openBatchResults(batch: ExamBatch): void {
    this.selectedBatch.set(batch);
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

  toggleAttendeeStatus(att: ExamAttendee, status: 'Present' | 'Absent' | string): void {
    att.status = status as 'Present' | 'Absent';
    att.remarks = status === 'Present' ? 'Passed' : 'Failed';
  }

  saveBatchResults(): void {
    const batch = this.selectedBatch();
    if (!batch) return;

    const attendees = this.selectedBatchAttendees();
    this.adminDataService.saveExamResults(batch.id, attendees).subscribe(() => {
      const presentCount = attendees.filter((a) => a.status === 'Present').length;
      this.examBatches.update((batches) =>
        batches.map((b) =>
          b.id === batch.id ? { ...b, presentCount, status: 'Completed' } : b
        )
      );
      this.closeBatchResults();
    });
  }

  setPage(page: number): void {
    this.currentPage.set(page);
  }
}
