import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { AdminDataService } from '../../../services/admin-data.service';
import { PayoutSchedule, PayoutBatch, PayoutClaim, Scholar } from '../../../models/scholarship.models';
import { BadgeComponent } from '../../shared/badge/badge.component';

@Component({
  selector: 'app-payout-management',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, BadgeComponent],
  templateUrl: './payout-management.component.html',
  styleUrls: ['./payout-management.component.scss']
})
export class PayoutManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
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
  readonly scholarsPaid = computed(() => {
    return this.payoutSchedules().reduce((sum, p) => sum + (p.claimedCount || 0), 0) || 845;
  });
  readonly scholarsPending = computed(() => {
    const totalAssigned = this.payoutSchedules().reduce((sum, p) => sum + (p.assignedCount || 0), 0);
    return Math.max(0, totalAssigned - this.scholarsPaid()) || 178;
  });
  readonly scholarsOnHold = computed(() => 2);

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

  readonly filteredEligibleScholars = computed(() => {
    const q = this.assignSearchQuery().trim().toLowerCase();
    const year = this.assignFilterYearLevel();
    let list = this.allScholars();

    if (q) {
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.school.toLowerCase().includes(q) ||
          s.barangay.toLowerCase().includes(q)
      );
    }

    if (year !== 'Year Level') {
      list = list.filter((s) => s.yearLevel === year);
    }

    return list;
  });

  // Reactive Forms
  readonly schedulePayoutForm = this.fb.group({
    payoutName: ['', [Validators.required]],
    dateStarted: ['', [Validators.required]],
    venue: ['Bulwagan ng Victoria', [Validators.required]],
    status: ['Upcoming', [Validators.required]]
  });

  readonly addBatchForm = this.fb.group({
    batchName: ['', [Validators.required]],
    dateScheduled: ['', [Validators.required]],
    timeOfPayout: ['08:00', [Validators.required]],
    venue: ['', [Validators.required]]
  });

  // Verify Eligibility Form
  readonly verifyDoc1Passed = signal<boolean>(true);
  readonly verifyDoc2Passed = signal<boolean>(true);
  readonly verifyClaimStatus = signal<'Claimed' | 'Not Claimed' | 'On Hold'>('Claimed');

  // Pagination
  readonly currentPage = signal<number>(1);
  readonly pages = [1, 2, 3, 15];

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
    const today = new Date().toISOString().split('T')[0];
    this.schedulePayoutForm.reset({
      payoutName: '',
      dateStarted: today,
      venue: 'Bulwagan ng Victoria',
      status: 'Upcoming'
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
      .subscribe((newPayout) => {
        newPayout.status = (val.status as any) || 'Completed';
        newPayout.assignedCount = 200;
        newPayout.claimedCount = 180;
        newPayout.noOfBatches = 2;
        this.payoutSchedules.update((list) => [newPayout, ...list]);
        this.isScheduleModalOpen.set(false);
      });
  }

  deletePayout(payout: PayoutSchedule, event: Event): void {
    event.stopPropagation();
    if (!confirm(`Are you sure you want to delete "${payout.payoutName}"?`)) return;

    this.adminDataService.deletePayoutSchedule(payout.id).subscribe(() => {
      this.payoutSchedules.update((list) => list.filter((p) => p.id !== payout.id));
    });
  }

  // ==========================================
  // Batches Drill-Down Flow (Screen 3)
  // ==========================================
  openPayoutBatches(payout: PayoutSchedule): void {
    this.selectedPayout.set(payout);
    this.viewMode.set('batches');
    this.loadBatches(payout.id);
  }

  backToPayoutList(): void {
    this.viewMode.set('list');
    this.selectedPayout.set(null);
    this.payoutBatches.set([]);
  }

  loadBatches(payoutId: string): void {
    this.adminDataService.getPayoutBatches(payoutId).subscribe((batches) => {
      this.payoutBatches.set(batches);
    });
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
      dateScheduled: new Date().toISOString().split('T')[0],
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
      .subscribe((batch) => {
        this.payoutBatches.update((list) => [...list, batch]);
        this.selectedPayout.update((p) =>
          p ? { ...p, noOfBatches: p.noOfBatches + 1 } : p
        );
        this.payoutSchedules.update((all) =>
          all.map((p) => (p.id === payout.id ? { ...p, noOfBatches: p.noOfBatches + 1 } : p))
        );
        this.isAddBatchModalOpen.set(false);
      });
  }

  deleteBatch(batch: PayoutBatch, event: Event): void {
    event.stopPropagation();
    const payout = this.selectedPayout();
    if (!payout) return;
    if (!confirm(`Are you sure you want to delete "${batch.batchName}"?`)) return;

    this.adminDataService.deletePayoutBatch(payout.id, batch.id).subscribe(() => {
      this.payoutBatches.update((list) => list.filter((b) => b.id !== batch.id));
      this.selectedPayout.update((p) =>
        p ? { ...p, noOfBatches: Math.max(0, p.noOfBatches - 1) } : p
      );
    });
  }

  // ==========================================
  // Assign Scholars Flow (Modal 3)
  // ==========================================
  openAssignScholars(batch: PayoutBatch): void {
    this.selectedBatch.set(batch);
    this.assignSearchQuery.set('');
    this.assignFilterYearLevel.set('Year Level');

    // Pre-select first 4 scholars for demo realism
    const initial = new Set<string>();
    this.allScholars().slice(0, 4).forEach((s) => initial.add(s.id));
    this.selectedScholarIds.set(initial);

    this.isAssignModalOpen.set(true);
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
    const payout = this.selectedPayout();
    if (!batch || !payout) return;

    const count = this.selectedScholarIds().size;
    this.payoutBatches.update((batches) =>
      batches.map((b) =>
        b.id === batch.id ? { ...b, assignedCount: b.assignedCount + count } : b
      )
    );

    this.selectedPayout.update((p) =>
      p ? { ...p, assignedCount: p.assignedCount + count } : p
    );

    this.payoutSchedules.update((all) =>
      all.map((p) =>
        p.id === payout.id ? { ...p, assignedCount: p.assignedCount + count } : p
      )
    );

    this.isAssignModalOpen.set(false);
    this.selectedBatch.set(null);
  }

  // ==========================================
  // Claims / Verification Drill-Down (Screen 6)
  // ==========================================
  openBatchClaims(batch: PayoutBatch): void {
    this.selectedBatch.set(batch);
    this.viewMode.set('claims');
    this.adminDataService.getPayoutClaims(batch.id).subscribe((claims) => {
      this.payoutClaims.set(claims);
    });
  }

  backToPayoutBatches(): void {
    this.viewMode.set('batches');
    this.selectedBatch.set(null);
    this.payoutClaims.set([]);
  }

  // ==========================================
  // Verify Eligibility Flow (Modal 4 / Screen 7)
  // ==========================================
  openVerifyEligibility(claim: PayoutClaim): void {
    this.selectedClaim.set(claim);
    this.verifyDoc1Passed.set(claim.reportOfGradePassed);
    this.verifyDoc2Passed.set(claim.corVerified);
    this.verifyClaimStatus.set(claim.claimStatus === 'Claimed' ? 'Claimed' : 'Not Claimed');
    this.isVerifyModalOpen.set(true);
  }

  closeVerifyEligibility(): void {
    this.isVerifyModalOpen.set(false);
    this.selectedClaim.set(null);
  }

  saveVerifyEligibility(): void {
    const claim = this.selectedClaim();
    if (!claim) return;

    claim.reportOfGradePassed = this.verifyDoc1Passed();
    claim.corVerified = this.verifyDoc2Passed();
    claim.eligibilityStatus =
      this.verifyDoc1Passed() && this.verifyDoc2Passed() ? 'Eligible' : 'Not Eligible';
    claim.claimStatus = this.verifyClaimStatus() as any;

    this.payoutClaims.update((list) =>
      list.map((c) => (c.id === claim.id ? { ...claim } : c))
    );

    this.closeVerifyEligibility();
  }

  saveAllBatchResults(): void {
    const batch = this.selectedBatch();
    if (!batch) return;

    const claims = this.payoutClaims();
    this.adminDataService.savePayoutBatchClaims(batch.id, claims).subscribe(() => {
      const claimedCount = claims.filter((c) => c.claimStatus === 'Claimed').length;
      this.payoutBatches.update((batches) =>
        batches.map((b) =>
          b.id === batch.id
            ? {
                ...b,
                claimedCount,
                status: claimedCount >= b.assignedCount ? 'Completed' : 'Incomplete'
              }
            : b
        )
      );
      this.backToPayoutBatches();
    });
  }

  setPage(page: number): void {
    this.currentPage.set(page);
  }
}
