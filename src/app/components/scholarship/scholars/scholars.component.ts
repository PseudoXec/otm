import { ChangeDetectionStrategy, Component, OnInit, inject, signal, computed, effect, untracked } from '@angular/core';
import { IconComponent } from '../../shared/icon/icon.component';
import { StackTableDirective } from '../../shared/table/stack-table.directive';
import { CommonModule } from '@angular/common';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { BARANGAYS } from '../../../models/barangays';
import { FormsModule } from '@angular/forms';
import { StatCardComponent } from '../../shared/stat-card/stat-card.component';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { ModalComponent } from '../../shared/modal/modal.component';
import { ScholarshipDataService } from '../../../services/scholarship-data.service';
import { EmptyStateComponent } from '../../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../../shared/feedback/error-state.component';
import { SkeletonComponent } from '../../shared/feedback/skeleton.component';
import { ToastService } from '../../../services/toast.service';
import { ApplicantBatch, Scholar } from '../../../models/scholarship.models';
import { paginate } from '../../../utils/paginate';
import { debounced } from '../../../api/debounced';
import { CanWriteDirective } from '../../../guards/role.directives';
import { bindUrlState, readPage, readParam, toPage } from '../../../api/url-state';
import { ActivatedRoute } from '@angular/router';
import { toApiError } from '../../../api/api-error';
import { SCHOLAR_LIMITS } from '../../../models/validation';

import { RecordHistoryComponent } from '../../shared/record-history/record-history.component';
import { AUDIT_ENTITY, HistoryTarget } from '../../../services/audit-log-api.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scholars',
  standalone: true,
  imports: [RecordHistoryComponent, CanWriteDirective, IconComponent, StackTableDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonComponent,
    PaginationComponent,
    SelectEnhanceDirective,
    CommonModule,
    FormsModule,
    StatCardComponent,
    BadgeComponent,
    ModalComponent
  ],
  templateUrl: './scholars.component.html',
  styleUrls: ['./scholars.component.scss']
})
export class ScholarsComponent implements OnInit {
  private readonly dataService = inject(ScholarshipDataService);
  /** The record whose change history is open. */
  readonly historyTarget = signal<HistoryTarget | null>(null);
  readonly AUDIT = AUDIT_ENTITY;

  /** Every scholar; filters are applied on top of this list. */
  readonly scholars = signal<Scholar[]>([]);
  readonly batches = signal<ApplicantBatch[]>([]);
  /** True while the scholar list is being fetched. */
  readonly loading = signal<boolean>(true);
  /** Message of the last failed load; null when the list loaded fine. */
  readonly loadError = signal<string | null>(null);
  private readonly route = inject(ActivatedRoute);
  readonly scholarFilterBarangay = signal<string>(readParam(this.route, 'sbrgy') ?? 'All Barangay');
  readonly scholarFilterStatus = signal<string>(readParam(this.route, 'sstatus') ?? 'All Status');
  readonly scholarFilterBatch = signal<string>(readParam(this.route, 'sbatch') ?? '');
  readonly scholarSearch = signal<string>(readParam(this.route, 'sq') ?? '');
  /** What the list actually filters on: waits 300ms after typing stops. */
  private readonly scholarSearchQ = debounced(this.scholarSearch);
  readonly selectedScholar = signal<Scholar | null>(null);
  readonly isScholarProfileModalOpen = signal<boolean>(false);

  readonly currentPage = signal<number>(readPage(this.route, 'sp'));
  readonly pageSize = 10;

  readonly visibleScholars = computed(() => {
    let list = this.scholars();
    const q = this.scholarSearchQ().trim().toLowerCase();
    if (q) list = list.filter((s) => s.name.toLowerCase().includes(q) || s.school.toLowerCase().includes(q));
    if (this.scholarFilterBarangay() !== 'All Barangay') list = list.filter((s) => s.barangay === this.scholarFilterBarangay());
    if (this.scholarFilterStatus() !== 'All Status') list = list.filter((s) => s.status === this.scholarFilterStatus());
    if (this.scholarFilterBatch()) list = list.filter((s) => s.batchId === this.scholarFilterBatch());
    return list;
  });
  readonly pagedScholars = computed(() => paginate(this.visibleScholars(), this.currentPage(), this.pageSize));

  // Real counts (all scholars, not just the filtered ones)
  readonly activeCount = computed(() => this.scholars().filter((s) => s.status === 'Active').length);
  readonly disqualifiedCount = computed(() => this.scholars().filter((s) => s.status === 'Disqualified').length);
  readonly completedCount = computed(() => this.scholars().filter((s) => s.status === 'Completed').length);

  private readonly toast = inject(ToastService);
  private flash(text: string, error = false): void {
    if (error) this.toast.error(text);
    else this.toast.success(text);
  }
  private readonly fail = (e: unknown) => this.toast.error(e);

  readonly barangayList = ['All Barangay', ...BARANGAYS];

  private firstLoad = true;
  private firstFilterRun = true;

  ngOnInit(): void {
    this.refreshScholars();
  }

  /** Re-reads scholars and batches; also called whenever a filter changes. */
  refreshScholars(): void {
    // the first load keeps the page the address asked for; later reloads (after a change) start again at page 1
    if (this.firstLoad) this.firstLoad = false;
    else this.currentPage.set(1);
    this.loading.set(true);
    this.loadError.set(null);
    this.dataService.getScholars().subscribe({
      next: (data) => {
        this.scholars.set(data);
        this.loading.set(false);
        const open = this.selectedScholar();
        if (open) this.selectedScholar.set(data.find((x) => x.id === open.id) ?? null);
      },
      error: (e) => {
        this.loading.set(false);
        this.loadError.set(this.toast.messageOf(e));
      }
    });
    this.dataService.getApplicantBatches().subscribe({ next: (b) => this.batches.set(b), error: (e) => this.fail(e) });
  }

  clearFilters(): void {
    this.scholarSearch.set('');
    this.scholarFilterBarangay.set('All Barangay');
    this.scholarFilterStatus.set('All Status');
    this.scholarFilterBatch.set('');
    this.currentPage.set(1);
  }


  /** Any change to search or filters starts again from page 1 (so the pager never points past the results). */
  private readonly resetPageOnFilter = effect(() => {
    this.scholarSearchQ(); this.scholarFilterBarangay(); this.scholarFilterStatus(); this.scholarFilterBatch();
    untracked(() => {
      if (this.firstFilterRun) {
        this.firstFilterRun = false;
        return;
      }
      if (this.url.restoring) return;
      this.currentPage.set(1);
    });
  });

  /** Search, filters and page live in the address bar (sq, sbrgy, sstatus, sbatch, sp). */
  private readonly url = bindUrlState(this.route, [
    { key: 'sq', get: () => this.scholarSearchQ(), set: (v) => this.scholarSearch.set(v ?? ''), default: '' },
    { key: 'sbrgy', get: () => this.scholarFilterBarangay(), set: (v) => this.scholarFilterBarangay.set(v ?? 'All Barangay'), default: 'All Barangay' },
    { key: 'sstatus', get: () => this.scholarFilterStatus(), set: (v) => this.scholarFilterStatus.set(v ?? 'All Status'), default: 'All Status' },
    { key: 'sbatch', get: () => this.scholarFilterBatch(), set: (v) => this.scholarFilterBatch.set(v ?? ''), default: '' },
    { key: 'sp', get: () => this.currentPage(), set: (v) => this.currentPage.set(toPage(v)), default: 1 },
  ]);

  setPage(page: number): void {
    this.currentPage.set(page);
  }

  viewScholarProfile(scholar: Scholar): void {
    this.selectedScholar.set(scholar);
    this.isScholarProfileModalOpen.set(true);
  }

  closeProfileModal(): void {
    this.isScholarProfileModalOpen.set(false);
    this.selectedScholar.set(null);
    this.cancelDisqualify();
  }

  // ─── Disqualify / reinstate (the only thing on the profile that is set by hand) ───
  readonly isDisqualifying = signal<boolean>(false);
  readonly dqReason = signal<string>('');
  /** Problem with the reason (too long, or the server refused it). Clears when the text is edited. */
  readonly dqError = signal<string>('');
  onDqInput(value: string): void {
    this.dqReason.set(value);
    this.dqError.set(value.trim().length > SCHOLAR_LIMITS.reason ? `Keep this under ${SCHOLAR_LIMITS.reason} characters.` : '');
  }
  readonly saving = signal<boolean>(false);

  startDisqualify(): void {
    this.dqReason.set('');
    this.dqError.set('');
    this.isDisqualifying.set(true);
  }

  cancelDisqualify(): void {
    this.isDisqualifying.set(false);
    this.dqReason.set('');
  }

  confirmDisqualify(): void {
    const scholar = this.selectedScholar();
    if (!scholar || this.saving() || this.dqError()) return;
    this.saving.set(true);
    this.dataService.disqualifyScholar(scholar.id, this.dqReason()).subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelDisqualify();
        this.flash(`${scholar.name} was disqualified.`);
        this.refreshScholars();
      },
      error: (e) => {
        this.saving.set(false);
        const msg = toApiError(e).fieldErrors['reason']?.[0];
        if (msg) this.dqError.set(msg);
        else this.fail(e);
      }
    });
  }

  reinstate(scholar: Scholar): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.dataService.reinstateScholar(scholar.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.flash(`${scholar.name} was reinstated.`);
        this.refreshScholars();
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e);
      }
    });
  }

  /** Link target for an uploaded file (opens in a new tab). Wired to the backend in ScholarshipDataService.documentUrl. */
  documentUrl(fileName: string): string {
    return this.dataService.documentUrl(fileName);
  }

  // ─── Display helpers (the profile is read-only: everything is automatic) ────
  timelineVariant(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
    return status === 'Passed' ? 'success' : status === 'Pending' ? 'warning' : 'neutral';
  }
  payoutVariant(status: string | undefined): 'info' | 'warning' | 'danger' {
    return status === 'Released' ? 'info' : status === 'On Hold' ? 'danger' : 'warning';
  }
}
