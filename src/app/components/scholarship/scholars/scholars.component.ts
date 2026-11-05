import { Component, OnInit, inject, signal, computed, effect, untracked } from '@angular/core';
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
import { AdminDataService } from '../../../services/admin-data.service';
import { EmptyStateComponent } from '../../shared/feedback/empty-state.component';
import { ErrorStateComponent } from '../../shared/feedback/error-state.component';
import { SkeletonComponent } from '../../shared/feedback/skeleton.component';
import { ToastService } from '../../../services/toast.service';
import { ApplicantBatch, Scholar } from '../../../models/scholarship.models';
import { paginate } from '../../../utils/paginate';

@Component({
  selector: 'app-scholars',
  standalone: true,
  imports: [IconComponent, StackTableDirective,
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
  private readonly adminDataService = inject(AdminDataService);

  /** Every scholar; filters are applied on top of this list. */
  readonly scholars = signal<Scholar[]>([]);
  readonly batches = signal<ApplicantBatch[]>([]);
  /** True while the scholar list is being fetched. */
  readonly loading = signal<boolean>(true);
  /** Message of the last failed load; null when the list loaded fine. */
  readonly loadError = signal<string | null>(null);
  readonly scholarFilterBarangay = signal<string>('All Barangay');
  readonly scholarFilterStatus = signal<string>('All Status');
  readonly scholarFilterBatch = signal<string>('');
  readonly scholarSearch = signal<string>('');
  readonly selectedScholar = signal<Scholar | null>(null);
  readonly isScholarProfileModalOpen = signal<boolean>(false);

  readonly currentPage = signal<number>(1);
  readonly pageSize = 10;

  readonly visibleScholars = computed(() => {
    let list = this.scholars();
    const q = this.scholarSearch().trim().toLowerCase();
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

  ngOnInit(): void {
    this.refreshScholars();
  }

  /** Re-reads scholars and batches; also called whenever a filter changes. */
  refreshScholars(): void {
    this.currentPage.set(1);
    this.loading.set(true);
    this.loadError.set(null);
    this.adminDataService.getScholars().subscribe({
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
    this.adminDataService.getApplicantBatches().subscribe((b) => this.batches.set(b));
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
    this.scholarSearch(); this.scholarFilterBarangay(); this.scholarFilterStatus(); this.scholarFilterBatch();
    untracked(() => this.currentPage.set(1));
  });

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
  readonly saving = signal<boolean>(false);

  startDisqualify(): void {
    this.dqReason.set('');
    this.isDisqualifying.set(true);
  }

  cancelDisqualify(): void {
    this.isDisqualifying.set(false);
    this.dqReason.set('');
  }

  confirmDisqualify(): void {
    const scholar = this.selectedScholar();
    if (!scholar || this.saving()) return;
    this.saving.set(true);
    this.adminDataService.disqualifyScholar(scholar.id, this.dqReason()).subscribe({
      next: () => {
        this.saving.set(false);
        this.cancelDisqualify();
        this.flash(`${scholar.name} was disqualified.`);
        this.refreshScholars();
      },
      error: (e) => {
        this.saving.set(false);
        this.fail(e);
      }
    });
  }

  reinstate(scholar: Scholar): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.adminDataService.reinstateScholar(scholar.id).subscribe({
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

  /** Link target for an uploaded file (opens in a new tab). Wired to the backend in AdminDataService.documentUrl. */
  documentUrl(fileName: string): string {
    return this.adminDataService.documentUrl(fileName);
  }

  // ─── Display helpers (the profile is read-only: everything is automatic) ────
  timelineVariant(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
    return status === 'Passed' ? 'success' : status === 'Pending' ? 'warning' : 'neutral';
  }
  payoutVariant(status: string | undefined): 'info' | 'warning' | 'danger' {
    return status === 'Released' ? 'info' : status === 'On Hold' ? 'danger' : 'warning';
  }
}
