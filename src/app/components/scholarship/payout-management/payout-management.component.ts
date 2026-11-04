import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { paginate } from '../../../utils/paginate';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { DateTimeEnhanceDirective } from '../../shared/datetime/datetime-enhance.directive';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { BARANGAYS } from '../../../models/barangays';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { AdminDataService } from '../../../services/admin-data.service';
import { PayoutSchedule, PayoutBatch, PayoutClaim, Scholar, DocReview } from '../../../models/scholarship.models';
import { BadgeComponent } from '../../shared/badge/badge.component';

@Component({
  selector: 'app-payout-management',
  standalone: true,
  imports: [DateTimeEnhanceDirective, SelectEnhanceDirective, PaginationComponent, CommonModule, FormsModule, ReactiveFormsModule, BadgeComponent],
  templateUrl: './payout-management.component.html',
  styleUrls: ['./payout-management.component.scss']
})
export class PayoutManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly barangays = BARANGAYS;
  readonly adminDataService = inject(AdminDataService);

  // View Mode: 'list' (Main Payouts Table) | 'batches' (Batches View) | 'claims' (Scholars Verification View)
  readonly viewMode = signal<'list' | 'batches' | 'claims'>('list');

  // Active selections
  readonly selectedPayout = signal<PayoutSchedule | null>(null);
  readonly selectedBatch = signal<PayoutBatch | null>(null);
  readonly selectedClaim = signal<PayoutClaim | null>(null);

  // Data signals
  readonly payoutSchedules = signal<PayoutSchedule[]>([]);
  readonly payoutBatches = signal<PayoutBatch[]>([]);
  readonly payoutClaims = signal<PayoutClaim[]>([]);
  readonly allScholars = signal<Scholar[]>([]);

  // Search & Filter state for main table
  readonly searchQuery = signal<string>('');
  readonly filterBarangay = signal<string>('All Barangay');
  readonly filterDate = signal<string>('');
  readonly filterStatus = signal<string>('All Status');

  // KPI Metrics (3 Cards matching design: Scholars Paid, Pending, On Hold)
  readonly scholarsPaid = computed(() => this.payoutSchedules().reduce((sum, p) => sum + (p.claimedCount || 0), 0));
  readonly scholarsOnHold = computed(() => this.payoutSchedules().reduce((sum, p) => sum + (p.onHoldCount || 0), 0));
  readonly scholarsPending = computed(() => {
    const assigned = this.payoutSchedules().reduce((sum, p) => sum + (p.assignedCount || 0), 0);
    return Math.max(0, assigned - this.scholarsPaid() - this.scholarsOnHold());
  });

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

  // Filtered Main Payout Table
  readonly filteredPayouts = computed(() => {
    let list = this.payoutSchedules();
    const q = this.searchQuery().trim().toLowerCase();

    if (q) {
      list = list.filter(
        (p) =>
          p.payoutName.toLowerCase().includes(q) ||
          p.venue.toLowerCase().includes(q) ||
          p.dateStarted.toLowerCase().includes(q) ||
          p.status.toLowerCase().includes(q)
      );
    }

    if (this.filterDate() && this.filterDate().trim() !== '') {
      const target = this.filterDate().trim();
      list = list.filter((p) => {
        if (!p.dateStarted) return false;
        if (p.dateStarted.includes(target)) return true;
        const normalized = p.dateStarted.replace(/Sept\./i, 'Sep').replace(/\./g, '');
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
      list = list.filter((p) => p.status === this.filterStatus());
    }

    return list;
  });

  // Modal Visibility Signals
  readonly isScheduleModalOpen = signal<boolean>(false);
  readonly isAddBatchModalOpen = signal<boolean>(false);
  readonly isAssignModalOpen = signal<boolean>(false);
  readonly isVerifyModalOpen = signal<boolean>(false);

  // Assign Scholars State
  readonly assignSearchQuery = signal<string>('');
  readonly assignFilterYearLevel = signal<string>('Year Level');
  readonly selectedScholarIds = signal<Set<string>>(new Set());

  /** Active scholars who are not yet in this payout. */
  readonly eligibleScholars = signal<Scholar[]>([]);
  /** '' = every application batch */
  readonly assignScholarBatch = signal<string>('');
  readonly eligibleBatchOptions = computed(() => {
    const counts = new Map<string, { id: string; name: string; count: number }>();
    for (const sc of this.eligibleScholars()) {
      const key = sc.batchId ?? '';
      const row = counts.get(key) ?? { id: key, name: sc.batchName || 'No batch', count: 0 };
      row.count++;
      counts.set(key, row);
    }
    return [...counts.values()].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
  });
  readonly filteredEligibleScholars = computed(() => {
    const q = this.assignSearchQuery().trim().toLowerCase();
    const year = this.assignFilterYearLevel();
    const batch = this.assignScholarBatch();
    let list = this.eligibleScholars();
    if (batch) list = list.filter((sc) => (sc.batchId ?? '') === batch);
    if (q) {
      list = list.filter(
        (sc) =>
          sc.name.toLowerCase().includes(q) ||
          sc.school.toLowerCase().includes(q) ||
          sc.barangay.toLowerCase().includes(q)
      );
    }
    if (year !== 'Year Level') {
      list = list.filter((sc) => sc.yearLevel === year);
    }
    return list;
  });

  // Reactive Forms
  readonly schedulePayoutForm = this.fb.group({
    payoutName: ['', [Validators.required]],
    dateStarted: ['', [Validators.required]],
    venue: ['Bulwagan ng Victoria', [Validators.required]]
  });

  readonly addBatchForm = this.fb.group({
    batchName: ['', [Validators.required]],
    dateScheduled: ['', [Validators.required]],
    timeOfPayout: ['08:00', [Validators.required]],
    venue: ['', [Validators.required]]
  });

  // Verify Eligibility Form
  readonly verifyRogFile = signal<string>('');
  readonly verifyCorFile = signal<string>('');
  readonly verifyRogStatus = signal<DocReview>('Not uploaded');
  readonly verifyCorStatus = signal<DocReview>('Not uploaded');
  readonly verifyClaimStatus = signal<'Claimed' | 'Not Claimed' | 'On Hold'>('Claimed');
  readonly verifyError = signal<string>('');

  // Pagination
  readonly currentPage = signal<number>(1);
  readonly pageSize = 10;
  readonly pagedPayouts = computed(() => paginate(this.filteredPayouts(), this.currentPage(), this.pageSize));
  readonly pagedBatches = computed(() => paginate(this.payoutBatches(), this.currentPage(), this.pageSize));
  readonly pagedClaims = computed(() => paginate(this.payoutClaims(), this.currentPage(), this.pageSize));

  ngOnInit(): void {
    this.loadPayouts();
    this.loadScholars();
  }

  loadPayouts(): void {
    this.adminDataService.getPayoutSchedules().subscribe((schedules) => {
      this.payoutSchedules.set(schedules);
    });
  }

  loadScholars(): void {
    this.adminDataService.getScholars().subscribe((scholars) => {
      this.allScholars.set(scholars);
    });
  }

  // ==========================================
  // Schedule Payout Flow (Modal 1)
  // ==========================================
  openSchedulePayout(): void {
    this.schedulePayoutForm.reset({
      payoutName: '',
      dateStarted: this.localIso(),
      venue: 'Bulwagan ng Victoria'
    });
    this.isScheduleModalOpen.set(true);
  }

  closeSchedulePayout(): void {
    this.isScheduleModalOpen.set(false);
  }

  submitSchedulePayout(): void {
    if (this.schedulePayoutForm.invalid) {
      this.schedulePayoutForm.markAllAsTouched();
      return;
    }

    const val = this.schedulePayoutForm.getRawValue();
    let formattedDate = val.dateStarted || 'Sept. 20, 2026';
    if (val.dateStarted && val.dateStarted.includes('-')) {
      const parts = val.dateStarted.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        formattedDate = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      }
    }

    this.adminDataService
      .createPayoutSchedule({
        payoutName: val.payoutName!,
        dateStarted: formattedDate,
        venue: val.venue!
      })
      .subscribe({
        next: () => {
          this.isScheduleModalOpen.set(false);
          this.loadPayouts();
        },
        error: this.fail
      });
  }

  deletePayout(payout: PayoutSchedule, event: Event): void {
    event.stopPropagation();
    if (!confirm(`Are you sure you want to delete "${payout.payoutName}"?`)) return;

    this.adminDataService.deletePayoutSchedule(payout.id).subscribe({
      next: () => this.loadPayouts(),
      error: this.fail
    });
  }

  // ==========================================
  // Batches Drill-Down Flow (Screen 3)
  // ==========================================
  openPayoutBatches(payout: PayoutSchedule): void {
    this.selectedPayout.set(payout);
    this.currentPage.set(1);
    this.viewMode.set('batches');
    this.loadBatches(payout.id);
  }

  backToPayoutList(): void {
    this.currentPage.set(1);
    this.viewMode.set('list');
    this.selectedPayout.set(null);
    this.payoutBatches.set([]);
  }

  loadBatches(payoutId: string): void {
    this.adminDataService.getPayoutBatches(payoutId).subscribe((batches) => {
      this.payoutBatches.set(batches);
    });
  }

  /** Re-reads the open payout, its batches and the payout list so every number stays in sync. */
  private refreshDetail(): void {
    this.loadPayouts();
    const payout = this.selectedPayout();
    if (!payout) return;
    this.adminDataService.getPayoutSchedules().subscribe((all) => {
      const fresh = all.find((p) => p.id === payout.id);
      if (fresh) this.selectedPayout.set(fresh);
    });
    this.loadBatches(payout.id);
  }

  // ==========================================
  // Add Batch Flow (Modal 2)
  // ==========================================
  openAddBatch(): void {
    const payout = this.selectedPayout();
    if (!payout) return;

    const count = this.payoutBatches().length;
    this.addBatchForm.reset({
      batchName: `Batch ${count + 1}`,
      dateScheduled: this.localIso(),
      timeOfPayout: '08:00',
      venue: payout.venue
    });
    this.isAddBatchModalOpen.set(true);
  }

  closeAddBatch(): void {
    this.isAddBatchModalOpen.set(false);
  }

  submitAddBatch(): void {
    const payout = this.selectedPayout();
    if (!payout || this.addBatchForm.invalid) {
      this.addBatchForm.markAllAsTouched();
      return;
    }

    const val = this.addBatchForm.getRawValue();
    let formattedDate = val.dateScheduled || payout.dateStarted;
    if (val.dateScheduled && val.dateScheduled.includes('-')) {
      const parts = val.dateScheduled.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        formattedDate = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
      }
    }

    let formattedTime = val.timeOfPayout || '8:00 AM';
    if (val.timeOfPayout && val.timeOfPayout.includes(':')) {
      const [hStr, mStr] = val.timeOfPayout.split(':');
      const h = parseInt(hStr, 10);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 || 12;
      formattedTime = `${h12}:${mStr} ${ampm}`;
    }

    this.adminDataService
      .createPayoutBatch(
        payout.id,
        {
          batchName: val.batchName!,
          dateScheduled: formattedDate,
          timeOfPayout: formattedTime,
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

  deleteBatch(batch: PayoutBatch, event: Event): void {
    event.stopPropagation();
    const payout = this.selectedPayout();
    if (!payout) return;
    if (!confirm(`Are you sure you want to delete "${batch.batchName}"?`)) return;

    this.adminDataService.deletePayoutBatch(payout.id, batch.id).subscribe({
      next: () => this.refreshDetail(),
      error: this.fail
    });
  }

  // ==========================================
  // Assign Scholars Flow (Modal 3)
  // ==========================================
  openAssignScholars(batch: PayoutBatch): void {
    const payout = this.selectedPayout();
    if (!payout) return;
    this.selectedBatch.set(batch);
    this.assignSearchQuery.set('');
    this.assignFilterYearLevel.set('Year Level');
    this.assignScholarBatch.set('');
    this.selectedScholarIds.set(new Set());
    // Only Active scholars who are not already in this payout.
    this.adminDataService.getEligibleScholarsForPayout(payout.id).subscribe((eligible) => {
      this.eligibleScholars.set(eligible);
      this.isAssignModalOpen.set(true);
    });
  }
  closeAssignScholars(): void {
    this.isAssignModalOpen.set(false);
    this.selectedBatch.set(null);
  }

  toggleScholarSelection(id: string): void {
    this.selectedScholarIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  isScholarSelected(id: string): boolean {
    return this.selectedScholarIds().has(id);
  }

  toggleSelectAllScholars(): void {
    const all = this.filteredEligibleScholars();
    const current = this.selectedScholarIds();
    const next = new Set(current);

    const allSelected = all.every((s) => next.has(s.id));
    if (allSelected) {
      all.forEach((s) => next.delete(s.id));
    } else {
      all.forEach((s) => next.add(s.id));
    }
    this.selectedScholarIds.set(next);
  }

  submitAssignScholars(): void {
    const batch = this.selectedBatch();
    if (!batch) return;
    this.adminDataService.assignScholarsToPayoutBatch(batch.id, [...this.selectedScholarIds()]).subscribe({
      next: ({ added, skipped }) => {
        this.isAssignModalOpen.set(false);
        this.selectedBatch.set(null);
        this.flash(
          `${added} scholar${added === 1 ? '' : 's'} assigned to ${batch.batchName}.` +
            (skipped ? ` ${skipped} skipped (already in this payout).` : '')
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
  // Claims / Verification Drill-Down (Screen 6)
  // ==========================================
  openBatchClaims(batch: PayoutBatch): void {
    this.selectedBatch.set(batch);
    this.currentPage.set(1);
    this.viewMode.set('claims');
    this.adminDataService.getPayoutClaims(batch.id).subscribe((claims) => {
      this.payoutClaims.set(claims);
    });
  }

  backToPayoutBatches(): void {
    this.currentPage.set(1);
    this.viewMode.set('batches');
    this.selectedBatch.set(null);
    this.payoutClaims.set([]);
  }

  // ==========================================
  // Verify Eligibility Flow (Modal 4 / Screen 7)
  // ==========================================
  openVerifyEligibility(claim: PayoutClaim): void {
    this.selectedClaim.set(claim);
    this.verifyRogFile.set(claim.reportOfGradeFile ?? '');
    this.verifyCorFile.set(claim.corFile ?? '');
    this.verifyRogStatus.set(claim.reportOfGradeStatus);
    this.verifyCorStatus.set(claim.corStatus);
    this.verifyClaimStatus.set(claim.claimStatus);
    this.verifyError.set('');
    this.isVerifyModalOpen.set(true);
  }

  closeVerifyEligibility(): void {
    this.isVerifyModalOpen.set(false);
    this.selectedClaim.set(null);
  }

  reviewVariant(status: DocReview): 'success' | 'warning' | 'danger' | 'neutral' {
    return status === 'Passed' ? 'success' : status === 'Rejected' ? 'danger' : status === 'Pending' ? 'warning' : 'neutral';
  }

  /** Stores the chosen file's name (real storage needs the backend) and marks it as waiting for review. */
  onFilePicked(which: 'rog' | 'cor', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      this.verifyError.set('That file is larger than 5MB.');
      return;
    }
    this.verifyError.set('');
    (which === 'rog' ? this.verifyRogFile : this.verifyCorFile).set(file.name);
    (which === 'rog' ? this.verifyRogStatus : this.verifyCorStatus).set('Pending');
  }

  setReview(which: 'rog' | 'cor', status: 'Passed' | 'Rejected'): void {
    const file = which === 'rog' ? this.verifyRogFile() : this.verifyCorFile();
    if (!file) {
      this.verifyError.set('Upload the file first, then accept or reject it.');
      return;
    }
    this.verifyError.set('');
    (which === 'rog' ? this.verifyRogStatus : this.verifyCorStatus).set(status);
  }

  saveVerifyEligibility(): void {
    const claim = this.selectedClaim();
    if (!claim) return;
    const bothPassed = this.verifyRogStatus() === 'Passed' && this.verifyCorStatus() === 'Passed';
    if (this.verifyClaimStatus() === 'Claimed' && !bothPassed) {
      this.verifyError.set('Upload and accept both the report of grade and the COR before marking this scholar as Claimed.');
      return;
    }

    claim.reportOfGradeFile = this.verifyRogFile() || undefined;
    claim.reportOfGradeStatus = this.verifyRogFile() ? this.verifyRogStatus() : 'Not uploaded';
    claim.corFile = this.verifyCorFile() || undefined;
    claim.corStatus = this.verifyCorFile() ? this.verifyCorStatus() : 'Not uploaded';
    claim.eligibilityStatus = bothPassed
      ? 'Eligible'
      : claim.reportOfGradeStatus === 'Rejected' || claim.corStatus === 'Rejected' ? 'Not Eligible' : 'Pending Review';
    claim.claimStatus = this.verifyClaimStatus();

    this.payoutClaims.update((list) =>
      list.map((c) => (c.id === claim.id ? { ...claim } : c))
    );

    this.closeVerifyEligibility();
  }

  saveAllBatchResults(): void {
    const batch = this.selectedBatch();
    if (!batch) return;
    this.adminDataService.savePayoutBatchClaims(batch.id, this.payoutClaims()).subscribe({
      next: () => {
        this.flash('Claims saved.');
        this.backToPayoutBatches();
        this.refreshDetail();
      },
      error: this.fail
    });
  }
  setPage(page: number): void {
    this.currentPage.set(page);
  }
}
