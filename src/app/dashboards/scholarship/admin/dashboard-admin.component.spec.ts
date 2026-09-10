import { TestBed } from '@angular/core/testing';
import { DashboardAdminComponent } from './dashboard-admin.component';
import { AdminDataService } from '../services/admin-data.service';
import { of } from 'rxjs';
import { Applicant } from '../../../shared/models/scholarship.models';
import { vi } from 'vitest';

describe('DashboardAdminComponent - Review & Add Applicant', () => {
  const mockApplicant: Applicant = {
    id: 'app-001',
    refNo: 'APP-2026-0001',
    name: 'Juan Dela Cruz',
    school: 'Tarlac State University',
    course: 'BS Information Technology',
    yearLevel: '1st Year',
    barangay: 'Poblacion',
    dateApplied: 'Sept. 10, 2026',
    status: 'Pending Review',
    documentsStatus: 'Complete',
    contactNumber: '09123456789',
    email: 'juan@test.com',
    documents: {
      reportOfGrade: true,
      grade12Id: true,
      goodMoral: true,
      indigency: true
    }
  };

  const mockAdminDataService = {
    getDashboardStats: vi.fn().mockReturnValue(of(null)),
    getApplicants: vi.fn().mockReturnValue(of([mockApplicant])),
    getExamSchedules: vi.fn().mockReturnValue(of([])),
    getScholars: vi.fn().mockReturnValue(of([])),
    getPayoutSchedules: vi.fn().mockReturnValue(of([])),
    createApplicant: vi.fn().mockReturnValue(of(mockApplicant)),
    updateApplicantStatus: vi.fn().mockReturnValue(of({ ...mockApplicant, status: 'Eligible for Examination' })),
    deleteApplicant: vi.fn().mockReturnValue(of(true))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardAdminComponent],
      providers: [{ provide: AdminDataService, useValue: mockAdminDataService }]
    }).compileComponents();
  });

  it('should create new applicant with Pending Review status on saveNewApplicant', () => {
    const fixture = TestBed.createComponent(DashboardAdminComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.applicantForm.patchValue({
      name: 'Maria Clara',
      school: 'TSU',
      course: 'BS Accountancy',
      yearLevel: '1st Year',
      barangay: 'Poblacion',
      contactNumber: '09123456789',
      email: 'maria@test.com',
      dateApplied: 'Sept. 10, 2026'
    });

    component.saveNewApplicant();
    expect(mockAdminDataService.createApplicant).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'Pending Review',
        name: 'Maria Clara'
      })
    );
  });

  it('should update applicant status when reviewApplicant is called from action view', () => {
    const fixture = TestBed.createComponent(DashboardAdminComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.viewApplicant(mockApplicant);
    expect(component.isViewApplicantModalOpen()).toBe(true);
    expect(component.selectedViewApplicant()).toEqual(mockApplicant);

    component.reviewApplicant(mockApplicant.id, 'Eligible for Examination');
    expect(mockAdminDataService.updateApplicantStatus).toHaveBeenCalledWith('app-001', 'Eligible for Examination');
    expect(component.isViewApplicantModalOpen()).toBe(false);
  });

  it('should update applicant status to Rejected when reviewed as Rejected', () => {
    const fixture = TestBed.createComponent(DashboardAdminComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.viewApplicant(mockApplicant);
    component.reviewApplicant(mockApplicant.id, 'Rejected');
    expect(mockAdminDataService.updateApplicantStatus).toHaveBeenCalledWith('app-001', 'Rejected');
  });
});
