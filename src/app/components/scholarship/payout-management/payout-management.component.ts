import { IconComponent } from '../../shared/icon/icon.component';
import { DialogDirective } from '../../shared/a11y/dialog.directive';
import { StackTableDirective } from '../../shared/table/stack-table.directive';
import { PageTrailService } from '../../../services/page-trail.service';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed, effect, untracked, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { paginate } from '../../../utils/paginate';
import { BatchCardComponent, BatchMeta } from '../../shared/batch-card/batch-card.component';
import { RecordModalComponent, RecordField } from '../../shared/record-modal/record-modal.component';
import { StatCardComponent } from '../../shared/stat-card/stat-card.component';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { DateTimeEnhanceDirective } from '../../shared/datetime/datetime-enhance.directive';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { BARANGAYS } from '../../../models/barangays';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators, FormGroup } from '@angular/forms';
import { ScholarshipDataService } from '../../../services/scholarship-data.service';
import { ToastService } from '../../../services/toast.service';
import { ConfirmService } from '../../../services/confirm.service';
import { PayoutSchedule, PayoutBatch, PayoutClaim, Scholar } from '../../../models/scholarship.models';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { EmptyStateComponent } from '../../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../../shared/feedback/error-state.component';
import { SkeletonComponent } from '../../shared/feedback/skeleton.component';
import { BusyDirective } from '../../shared/feedback/busy.directive';
import { debounced } from '../../../api/debounced';
import { CanWriteDirective } from '../../../guards/role.directives';
import { bindUrlState, readPage, readParam, toPage } from '../../../api/url-state';
import { ActivatedRoute } from '@angular/router';
import { applyServerErrors, notBlank, wholeNumber } from '../../../api/form-errors';
import { FieldErrorComponent } from '../../shared/feedback/field-error.component';
import { SCHOLAR_LIMITS } from '../../../models/validation';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-payout-management',
  standalone: true,
  imports: [FieldErrorComponent, CanWriteDirective, IconComponent, StackTableDirective, DialogDirective, BatchCardComponent, StatCardComponent, DateTimeEnhanceDirective, SelectEnhanceDirective, PaginationComponent, CommonModule, FormsModule, ReactiveFormsModule, BadgeComponent, EmptyStateComponent, ErrorStateComponent, SkeletonComponent, BusyDirective, RecordModalComponent],
  templateUrl: './payout-management.component.html',
  styleUrls: ['./payout-management.component.scss']
})
export class PayoutManagementComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  readonly barangays = BARANGAYS;
  readonly dataService = inject(ScholarshipDataService);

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
  private readonly route = inject(ActivatedRoute);
  readonly searchQuery = signal<string>(readParam(this.route, 'yq') ?? '');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly searchQueryQ = debounced(this.searchQuery);
  readonly filterBarangay = signal<string>(readParam(this.route, 'ybrgy') ?? 'All Barangay');
  readonly filterDate = signal<string>(readParam(this.route, 'ydate') ?? '');
  readonly filterStatus = signal<string>(readParam(this.route, 'ystatus') ?? 'All Status');

  // KPI Metrics (3 Cards matching design: Scholars Paid, Pending, On Hold)
  readonly scholarsPaid = computed(() => this.payoutSchedules().reduce((sum, p) => sum + (p.claimedCount || 0), 0));
  readonly scholarsOnHold = computed(() => this.payoutSchedules().reduce((sum, p) => sum + (p.onHoldCount || 0), 0));
  readonly scholarsPending = computed(() => {
    const assigned = this.payoutSchedules().reduce((sum, p) => sum + (p.assignedCount || 0), 0);
    return Math.max(0, assigned - this.scholarsPaid() - this.scholarsOnHold());
  });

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

  // Filtered Main Payout Table
  readonly filteredPayouts = computed(() => {
    let list = this.payoutSchedules();
    const q = this.searchQueryQ().trim().toLowerCase();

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
  /** Set while the batch form is editing an existing batch (null = adding a new one). */
  readonly editingBatch = signal<PayoutBatch | null>(null);
  /** Set while the schedule form is editing an existing payout (null = scheduling a new one). */
  readonly editingPayout = signal<PayoutSchedule | null>(null);
  /** Records shown in the "view details" popups. */
  readonly viewPayout = signal<PayoutSchedule | null>(null);
  readonly viewBatch = signal<PayoutBatch | null>(null);
  readonly viewPayoutFields = computed<RecordField[]>(() => {
    const p = this.viewPayout();
    return p ? [
      { label: 'Date', value: p.dateStarted },
      { label: 'Venue', value: p.venue },
      { label: 'Status', value: p.status },
      { label: 'Batches', value: p.noOfBatches },
      { label: 'Assigned', value: p.assignedCount },
      { label: 'Claimed', value: p.claimedCount }
    ] : [];
  });
  readonly viewBatchFields = computed<RecordField[]>(() => {
    const b = this.viewBatch();
    return b ? [
      { label: 'Date', value: b.dateScheduled },
      { label: 'Time', value: b.timeOfPayout },
      { label: 'Venue', value: b.venue },
      { label: 'Status', value: b.status },
      { label: 'Assigned', value: b.assignedCount },
      { label: 'Claimed', value: b.claimedCount }
    ] : [];
  });
  readonly isAssignModalOpen = signal<boolean>(false);
  readonly isVerifyModalOpen = signal<boolean>(false);

  // Assign Scholars State
  readonly assignSearchQuery = signal<string>('');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly assignSearchQueryQ = debounced(this.assignSearchQuery);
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
    const q = this.assignSearchQueryQ().trim().toLowerCase();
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
    payoutName: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.payoutName)]],
    dateStarted: ['', [Validators.required]],
    venue: ['Bulwagan ng Victoria', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.venue)]]
  });

  readonly addBatchForm = this.fb.group({
    batchName: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.batchName)]],
    dateScheduled: ['', [Validators.required]],
    timeOfPayout: ['08:00', [Validators.required]],
    venue: ['', [Validators.required, notBlank, Validators.maxLength(SCHOLAR_LIMITS.venue)]]
  });

  // Verify Eligibility Form
  readonly verifyRogFile = signal<string>('');
  readonly verifyCorFile = signal<string>('');
  /** Claimed / Not Claimed / On Hold can only be chosen once both files are uploaded. */
  readonly verifyBothUploaded = computed(() => !!this.verifyRogFile() && !!this.verifyCorFile());
  readonly verifyClaimStatus = signal<'Claimed' | 'Not Claimed' | 'On Hold'>('Claimed');
  readonly verifyError = signal<string>('');

  // Pagination
  readonly currentPage = signal<number>(readPage(this.route, 'yp'));
  private readonly pageTrail = inject(PageTrailService);
  /** The payout drill-downs extend the page header's breadcrumb trail (no second breadcrumb). */
  private readonly publishTrail = effect(() => {
    const view = this.viewMode();
    const payoutName = this.selectedPayout()?.payoutName ?? '';
    if (view === 'batches') {
      this.pageTrail.set({ section: 'payout', sectionAction: () => this.backToPayoutList(), items: [{ label: payoutName }] });
    } else if (view === 'claims') {
      this.pageTrail.set({
        section: 'payout',
        sectionAction: () => this.backToPayoutList(),
        items: [{ label: payoutName, action: () => this.backToPayoutBatches() }, { label: this.selectedBatch()?.batchName ?? '' }]
      });
    } else {
      this.pageTrail.clear();
    }
  });

  ngOnDestroy(): void {
    this.pageTrail.clear();
  }  readonly pageSize = 10;
  readonly pagedPayouts = computed(() => paginate(this.filteredPayouts(), this.currentPage(), this.pageSize));
  readonly pagedBatches = computed(() => paginate(this.payoutBatches(), this.currentPage(), this.pageSize));
  readonly pagedBatchCards = computed(() =>
    this.pagedBatches().map((batch) => ({
      batch,
      meta: [
        { icon: 'calendar', label: 'Date', value: batch.dateScheduled },
        { icon: 'clock', label: 'Time', value: batch.timeOfPayout },
        { icon: 'pin', label: 'Venue', value: batch.venue },
        { icon: 'users', label: 'Assigned', value: `${batch.assignedCount} scholar${batch.assignedCount === 1 ? '' : 's'}` }
      ] as BatchMeta[]
    }))
  );
  readonly trackBatch = (_: number, c: { batch: PayoutBatch }) => c.batch.id;

  /** Header of the claims screen, always in step with the claims shown below it. */
  readonly claimsSummary = computed(() => {
    const claims = this.payoutClaims();
    const claimed = claims.filter((c) => c.claimStatus === 'Claimed').length;
    return {
      total: claims.length,
      claimed,
      status: claims.length > 0 && claimed === claims.length ? 'Completed' : 'Incomplete'
    };
  });
  readonly claimsHeaderMeta = computed<BatchMeta[]>(() => {
    const b = this.selectedBatch();
    if (!b) return [];
    const total = this.claimsSummary().total;
    return [
      { icon: 'calendar', label: 'Date', value: b.dateScheduled },
      { icon: 'clock', label: 'Time', value: b.timeOfPayout },
      { icon: 'pin', label: 'Venue', value: b.venue },
      { icon: 'users', label: 'Assigned', value: `${total} scholar${total === 1 ? '' : 's'}` }
    ];
  });
  readonly pagedClaims = computed(() => paginate(this.payoutClaims(), this.currentPage(), this.pageSize));

  ngOnInit(): void {
    this.loadPayouts();
    this.loadScholars();
  }

  /** True while the payout list is being fetched. */
  readonly loadingPayouts = signal<boolean>(true);
  readonly payoutsError = signal<string | null>(null);
  readonly loadingBatches = signal<boolean>(false);
  readonly batchesError = signal<string | null>(null);
  /** True while a create / assign / save request is running. */
  readonly saving = signal<boolean>(false);

  loadPayouts(): void {
    this.payoutsError.set(null);
    this.dataService.getPayoutSchedules().subscribe({
      next: (schedules) => {
        this.payoutSchedules.set(schedules);
        this.loadingPayouts.set(false);
      },
      error: (e) => {
        this.loadingPayouts.set(false);
        this.payoutsError.set(this.toast.messageOf(e));
      }
    });
  }

  loadScholars(): void {
    this.dataService.getScholars().subscribe({ next: (scholars) => {
      this.allScholars.set(scholars);
    }, error: (e) => this.fail(e) });
  }

  // ==========================================
  // Schedule Payout Flow (Modal 1)
  // ==========================================
  openSchedulePayout(): void {
    this.editingPayout.set(null);
    this.schedulePayoutForm.reset({
      payoutName: '',
      dateStarted: this.localIso(),
      venue: 'Bulwagan ng Victoria'
    });
    this.isScheduleModalOpen.set(true);
  }

  /** The form takes ISO dates; stored payouts keep display text like "Sep 20, 2026". */
  private toIsoDate(display: string): string {
    const d = new Date((display ?? '').replace(/Sept\./i, 'Sep').replace(/\./g, ''));
    return isNaN(d.getTime()) ? this.localIso() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  openEditPayout(payout: PayoutSchedule, event?: Event): void {
    event?.stopPropagation();
    this.editingPayout.set(payout);
    this.schedulePayoutForm.reset({
      payoutName: payout.payoutName,
      dateStarted: this.toIsoDate(payout.dateStarted),
      venue: payout.venue
    });
    this.isScheduleModalOpen.set(true);
  }

  closeSchedulePayout(): void {
    this.editingPayout.set(null);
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

    if (this.saving()) return;
    this.saving.set(true);
    const editing = this.editingPayout();
    const payload = { payoutName: val.payoutName!, dateStarted: formattedDate, venue: val.venue! };
    const request$ = editing
      ? this.dataService.updatePayoutSchedule(editing.id, payload)
      : this.dataService.createPayoutSchedule(payload);
    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.isScheduleModalOpen.set(false);
        this.editingPayout.set(null);
        if (editing && this.selectedPayout()?.id === editing.id) this.selectedPayout.set(saved);
        this.flash(editing ? `${val.payoutName} was updated.` : `${val.payoutName} was scheduled.`);
        this.loadPayouts();
      },
      error: (e) => {
        this.saving.set(false);
        this.failForm(e, this.schedulePayoutForm);
      }
    });
  }

  // View-details popups (name + eye in the list, everything else in here)
  openPayoutView(payout: PayoutSchedule, event?: Event): void {
    event?.stopPropagation();
    this.viewPayout.set(payout);
  }
  closePayoutView(): void { this.viewPayout.set(null); }
  editViewedPayout(): void {
    const p = this.viewPayout();
    if (!p) return;
    this.closePayoutView();
    this.openEditPayout(p);
  }
  async deleteViewedPayout(): Promise<void> {
    const p = this.viewPayout();
    if (!p) return;
    this.closePayoutView();
    await this.deletePayout(p);
  }
  openViewedPayoutBatches(): void {
    const p = this.viewPayout();
    if (!p) return;
    this.closePayoutView();
    this.openPayoutBatches(p);
  }

  openBatchView(batch: PayoutBatch, event?: Event): void {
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
    this.openAssignScholars(b);
  }
  claimsViewedBatch(): void {
    const b = this.viewBatch();
    if (!b) return;
    this.closeBatchView();
    this.openBatchClaims(b);
  }

  async deletePayout(payout: PayoutSchedule, event?: Event): Promise<void> {
    event?.stopPropagation();
    const ok = await this.confirm.danger({
      title: 'Delete payout schedule?',
      message: `Delete "${payout.payoutName}" and everything scheduled under it?`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete payout',
      action: () => this.dataService.deletePayoutSchedule(payout.id)
    });
    if (!ok) return;
    this.flash(`"${payout.payoutName}" was deleted.`);
    this.loadPayouts();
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
    this.loadingBatches.set(true);
    this.batchesError.set(null);
    this.dataService.getPayoutBatches(payoutId).subscribe({
      next: (batches) => {
        this.payoutBatches.set(batches);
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
    this.filterBarangay.set('All Barangay');
    this.filterDate.set('');
    this.filterStatus.set('All Status');
  }

  /** Re-reads the open payout, its batches and the payout list so every number stays in sync. */
  private refreshDetail(): void {
    this.loadPayouts();
    const payout = this.selectedPayout();
    if (!payout) return;
    this.dataService.getPayoutSchedules().subscribe({ next: (all) => {
      const fresh = all.find((p) => p.id === payout.id);
      if (fresh) this.selectedPayout.set(fresh);
    }, error: (e) => this.fail(e) });
    this.loadBatches(payout.id);
  }

  // ==========================================
  // Add Batch Flow (Modal 2)
  // ==========================================
  openAddBatch(): void {
    this.editingBatch.set(null);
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

  openEditBatch(batch: PayoutBatch, event?: Event): void {
    event?.stopPropagation();
    // the form takes 24h "HH:mm" and ISO dates, the stored batch has display text
    const d = new Date(batch.dateScheduled);
    const iso = isNaN(d.getTime()) ? this.localIso() : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(batch.timeOfPayout ?? '');
    let time = '08:00';
    if (m) {
      let h = parseInt(m[1], 10);
      if (m[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
      time = `${String(h).padStart(2, '0')}:${m[2]}`;
    }
    this.editingBatch.set(batch);
    this.addBatchForm.reset({ batchName: batch.batchName, dateScheduled: iso, timeOfPayout: time, venue: batch.venue });
    this.isAddBatchModalOpen.set(true);
  }

  closeAddBatch(): void {
    this.editingBatch.set(null);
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

    const editing = this.editingBatch();
    if (this.saving()) return;
    this.saving.set(true);
    const payload = {
          batchName: val.batchName!,
          dateScheduled: formattedDate,
          timeOfPayout: formattedTime,
          venue: val.venue!
        };
    const request$ = editing
      ? this.dataService.updatePayoutBatch(payout.id, editing.id, payload)
      : this.dataService.createPayoutBatch(payout.id, payload, []);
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

  async deleteBatch(batch: PayoutBatch, event?: Event): Promise<void> {
    event?.stopPropagation();
    const payout = this.selectedPayout();
    if (!payout) return;
    const ok = await this.confirm.danger({
      title: 'Delete batch?',
      message: `Delete "${batch.batchName}"? Its assigned scholars will go back to the unassigned list.`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete batch',
      action: () => this.dataService.deletePayoutBatch(payout.id, batch.id)
    });
    if (!ok) return;
    this.flash(`"${batch.batchName}" was deleted.`);
    this.refreshDetail();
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
    this.assignedClaims.set([]);
    // Only Active scholars who are not already in this payout.
    this.dataService.getEligibleScholarsForPayout(payout.id).subscribe({ next: (eligible) => {
      this.eligibleScholars.set(eligible);
      this.isAssignModalOpen.set(true);
    }, error: (e) => this.fail(e) });
    this.dataService.getPayoutClaims(batch.id).subscribe({ next: (c) => this.assignedClaims.set(c), error: (e) => this.fail(e) });
  }

  /** Who is already in the batch being assigned to, so a misclick can be undone. */
  readonly assignedClaims = signal<PayoutClaim[]>([]);

  /** Files or a claim status already exist for this scholar, so they can't be taken out any more. */
  isClaimLocked(c: PayoutClaim): boolean {
    return !!c.reportOfGradeFile || !!c.corFile || c.claimStatus !== 'Not Claimed';
  }

  removeAssigned(c: PayoutClaim): void {
    const batch = this.selectedBatch();
    const payout = this.selectedPayout();
    if (!batch || !payout || this.saving()) return;
    this.saving.set(true);
    this.dataService.unassignScholarFromPayoutBatch(batch.id, c.scholarId).subscribe({
      next: () => {
        this.saving.set(false);
        this.flash(`${c.scholarName} was removed from ${batch.batchName}.`);
        this.dataService.getPayoutClaims(batch.id).subscribe({ next: (list) => this.assignedClaims.set(list), error: (e) => this.fail(e) });
        this.dataService.getEligibleScholarsForPayout(payout.id).subscribe({ next: (list) => this.eligibleScholars.set(list), error: (e) => this.fail(e) });
        this.refreshDetail();
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e);
      }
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
    if (!batch || this.saving()) return;
    this.saving.set(true);
    this.dataService.assignScholarsToPayoutBatch(batch.id, [...this.selectedScholarIds()]).subscribe({
      next: ({ added, skipped }) => {
        this.saving.set(false);
        this.isAssignModalOpen.set(false);
        this.selectedBatch.set(null);
        this.flash(
          `${added} scholar${added === 1 ? '' : 's'} assigned to ${batch.batchName}.` +
            (skipped ? ` ${skipped} skipped (already in this payout).` : '')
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
  // Claims / Verification Drill-Down (Screen 6)
  // ==========================================
  openBatchClaims(batch: PayoutBatch): void {
    this.selectedBatch.set(batch);
    this.currentPage.set(1);
    this.viewMode.set('claims');
    this.dataService.getPayoutClaims(batch.id).subscribe({ next: (claims) => {
      this.payoutClaims.set(claims);
    }, error: (e) => this.fail(e) });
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
    this.verifyClaimStatus.set(claim.reportOfGradeFile && claim.corFile ? claim.claimStatus : 'Not Claimed');
    this.verifyError.set('');
    this.isVerifyModalOpen.set(true);
  }

  closeVerifyEligibility(): void {
    this.isVerifyModalOpen.set(false);
    this.selectedClaim.set(null);
  }

  /** Stores the chosen file's name (real storage needs the backend). Uploading is all that is needed: there is no accept / reject step. */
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
  }

  /** Link target for an uploaded file (opens in a new tab). Wired to the backend in ScholarshipDataService.documentUrl. */
  documentUrl(fileName: string): string {
    return this.dataService.documentUrl(fileName);
  }

  saveVerifyEligibility(): void {
    const claim = this.selectedClaim();
    if (!claim) return;
    if (this.verifyClaimStatus() !== 'Not Claimed' && !this.verifyBothUploaded()) {
      this.verifyError.set('Upload both the report of grade and the COR before setting the claim status.');
      return;
    }

    const draft: PayoutClaim = { ...claim };
    draft.reportOfGradeFile = this.verifyRogFile() || undefined;
    draft.corFile = this.verifyCorFile() || undefined;
    draft.eligibilityStatus = this.verifyBothUploaded() ? 'Eligible' : 'Pending Review';
    draft.claimStatus = this.verifyBothUploaded() ? this.verifyClaimStatus() : 'Not Claimed';

    // Saved straight away: no second "save" step is needed on the claims screen.
    const batch = this.selectedBatch();
    if (!batch || this.saving()) return;
    this.saving.set(true);
    this.dataService.savePayoutBatchClaims(batch.id, [draft]).subscribe({
      next: () => {
        this.saving.set(false);
        this.dataService.getPayoutClaims(batch.id).subscribe({ next: (claims) => this.payoutClaims.set(claims), error: (e) => this.fail(e) });
        this.closeVerifyEligibility();
        this.flash(`${claim.scholarName}'s requirements were saved.`);
        this.refreshDetail();
      },
      error: (e: unknown) => {
        this.saving.set(false);
        this.verifyError.set(e instanceof Error ? e.message : 'Could not save.');
      }
    });
  }

  /** Leaves the claims screen. Every change was already saved when it was made. */
  finishClaims(): void {
    this.backToPayoutBatches();
    this.refreshDetail();
  }

  saveAllBatchResults(): void {
    const batch = this.selectedBatch();
    if (!batch) return;
    this.dataService.savePayoutBatchClaims(batch.id, this.payoutClaims()).subscribe({
      next: () => {
        this.flash('Claims saved.');
        this.backToPayoutBatches();
        this.refreshDetail();
      },
      error: this.fail
    });
  }

  /** Any change to search or filters starts again from page 1 (so the pager never points past the results). */
  private readonly resetPageOnFilter = effect(() => {
    this.searchQueryQ(); this.filterBarangay(); this.filterDate(); this.filterStatus();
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

  /** Payout list search, filters and page live in the address bar (yq, ybrgy, ydate, ystatus, yp). */
  private readonly url = bindUrlState(
    this.route,
    [
      { key: 'yq', get: () => this.searchQueryQ(), set: (v) => this.searchQuery.set(v ?? ''), default: '' },
      { key: 'ybrgy', get: () => this.filterBarangay(), set: (v) => this.filterBarangay.set(v ?? 'All Barangay'), default: 'All Barangay' },
      { key: 'ydate', get: () => this.filterDate(), set: (v) => this.filterDate.set(v ?? ''), default: '' },
      { key: 'ystatus', get: () => this.filterStatus(), set: (v) => this.filterStatus.set(v ?? 'All Status'), default: 'All Status' },
      { key: 'yp', get: () => this.currentPage(), set: (v) => this.currentPage.set(toPage(v)), default: 1 },
    ],
    () => this.viewMode() === 'list',
  );

  setPage(page: number): void {
    this.currentPage.set(page);
  }
}
