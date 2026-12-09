import { TestBed } from '@angular/core/testing';
import { PayoutManagementComponent } from './payout-management.component';
import { ScholarshipDataService } from '../../../services/scholarship-data.service';
import { of } from 'rxjs';
import { PayoutSchedule } from '../../../models/scholarship.models';
import { vi } from 'vitest';
import { provideRouter } from '@angular/router';

describe('PayoutManagementComponent - Date Started Filter', () => {
  const mockPayouts: PayoutSchedule[] = [
    {
      id: 'payout-01',
      payoutName: 'Payout SY 2026-2027',
      dateStarted: 'Sept. 01, 2026',
      venue: 'Bulwagan ng Victoria',
      noOfBatches: 2,
      assignedCount: 200,
      claimedCount: 180,
      onHoldCount: 0,
      status: 'Completed'
    },
    {
      id: 'payout-02',
      payoutName: 'Payout 2nd Semester 2026',
      dateStarted: 'Oct. 01, 2026',
      venue: 'Bulwagan ng Victoria',
      noOfBatches: 3,
      assignedCount: 250,
      claimedCount: 100,
      onHoldCount: 0,
      status: 'In Progress'
    }
  ];

  const mockScholarshipDataService = {
    getPayoutSchedules: vi.fn().mockReturnValue(of(mockPayouts)),
    getScholars: vi.fn().mockReturnValue(of([]))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PayoutManagementComponent],
      providers: [provideRouter([]), { provide: ScholarshipDataService, useValue: mockScholarshipDataService }]
    }).compileComponents();
  });

  it('should initialize filterDate with empty string', () => {
    const fixture = TestBed.createComponent(PayoutManagementComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.filterDate()).toBe('');
    expect(component.filteredPayouts().length).toBe(2);
  });

  it('should filter payout schedules when date started is selected', () => {
    const fixture = TestBed.createComponent(PayoutManagementComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    // Select Sept. 01, 2026 via date input "2026-09-01"
    component.filterDate.set('2026-09-01');
    expect(component.filteredPayouts().length).toBe(1);
    expect(component.filteredPayouts()[0].id).toBe('payout-01');

    // Select Oct. 01, 2026 via date input "2026-10-01"
    component.filterDate.set('2026-10-01');
    expect(component.filteredPayouts().length).toBe(1);
    expect(component.filteredPayouts()[0].id).toBe('payout-02');

    // Clear filter
    component.filterDate.set('');
    expect(component.filteredPayouts().length).toBe(2);
  });
});
