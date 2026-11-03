import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { SelectEnhanceDirective } from '../../shared/select/select-enhance.directive';
import { BARANGAYS } from '../../../models/barangays';
import { FormsModule } from '@angular/forms';
import { StatCardComponent } from '../../shared/stat-card/stat-card.component';
import { BadgeComponent } from '../../shared/badge/badge.component';
import { ModalComponent } from '../../shared/modal/modal.component';
import { AdminDataService } from '../../../services/admin-data.service';
import { ApplicantBatch, Scholar } from '../../../models/scholarship.models';
import { paginate } from '../../../utils/paginate';

@Component({
  selector: 'app-scholars',
  standalone: true,
  imports: [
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
  readonly scholarFilterBarangay = signal<string>('All Barangay');
  readonly scholarFilterStatus = signal<string>('All Status');
  readonly scholarFilterBatch = signal<string>('');
  readonly scholarSearch = signal<string>('');
  readonly selectedScholar = signal<Scholar | null>(null);
  readonly isScholarProfileModalOpen = signal<boolean>(false);
  readonly notice = signal<{ text: string; error: boolean } | null>(null);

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

  private flash(text: string, error = false): void {
    this.notice.set({ text, error });
    setTimeout(() => this.notice.set(null), 4500);
  }
  private readonly fail = (e: unknown) => this.flash(e instanceof Error ? e.message : 'Something went wrong.', true);

  readonly barangayList = ['All Barangay', ...BARANGAYS];

  ngOnInit(): void {
    this.refreshScholars();
  }

  /** Re-reads scholars and batches; also called whenever a filter changes. */
  refreshScholars(): void {
    this.currentPage.set(1);
    this.adminDataService.getScholars().subscribe((data) => {
      this.scholars.set(data);
      const open = this.selectedScholar();
      if (open) this.selectedScholar.set(data.find((x) => x.id === open.id) ?? null);
    });
    this.adminDataService.getApplicantBatches().subscribe((b) => this.batches.set(b));
  }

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
  }

  // ─── Profile edits ───────────────────────────────────────────────────────────
  updateStatus(status: Scholar['status']): void {
    this.patchSelected({ status }, `Status changed to ${status}.`);
  }
  updateGradeRequirement(gradeRequirement: Scholar['gradeRequirement']): void {
    this.patchSelected({ gradeRequirement }, `Grade requirement set to ${gradeRequirement}.`);
  }
  toggleDoc(key: keyof Scholar['documentsComplied']): void {
    const scholar = this.selectedScholar();
    if (!scholar) return;
    this.patchSelected({ documentsComplied: { ...scholar.documentsComplied, [key]: !scholar.documentsComplied[key] } });
  }
  private patchSelected(patch: Parameters<AdminDataService['updateScholar']>[1], message?: string): void {
    const scholar = this.selectedScholar();
    if (!scholar) return;
    this.adminDataService.updateScholar(scholar.id, patch).subscribe({
      next: (updated) => {
        this.selectedScholar.set(updated);
        this.scholars.update((list) => list.map((x) => (x.id === updated.id ? updated : x)));
        if (message) this.flash(message);
      },
      error: this.fail
    });
  }
}
