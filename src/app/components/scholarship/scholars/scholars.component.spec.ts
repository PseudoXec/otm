import { TestBed } from '@angular/core/testing';
import { ScholarsComponent } from './scholars.component';
import { AdminDataService } from '../../../services/admin-data.service';
import { of } from 'rxjs';
import { Scholar } from '../../../models/scholarship.models';
import { vi } from 'vitest';

describe('ScholarsComponent', () => {
  const mockScholar: Scholar = {
    id: 'sch-001',
    name: 'Juan Dela Cruz',
    school: 'Tarlac Agricultural University',
    course: 'BS Information Technology',
    yearLevel: '4th Year',
    barangay: 'San Gavino',
    dateStarted: 'Sept. 01, 2026',
    email: 'juandelacruz@gmail.com',
    contactNumber: '+639123456789',
    status: 'Active',
    gradeRequirement: 'Passed',
    currentGwa: 1.5,
    documentsComplied: {
      applicationRequirements: true,
      reportOfGrade: true,
      identificationCard: true,
      goodMoral: true,
      certificateOfIndigency: true
    },
    timeline: [
      { semester: '1st Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
      { semester: '1st Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.6, gwaStatus: 'Passed', payoutStatus: 'Released' },
      { semester: '2nd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.4, gwaStatus: 'Passed', payoutStatus: 'Released' },
      { semester: '2nd Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
      { semester: '3rd Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
      { semester: '3rd Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.4, gwaStatus: 'Passed', payoutStatus: 'Released' },
      { semester: '4th Year - 1st Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Released' },
      { semester: '4th Year - 2nd Sem', enrollmentStatus: 'Enrolled', gwa: 1.5, gwaStatus: 'Passed', payoutStatus: 'Pending' }
    ]
  };

  const mockAdminDataService = {
    getScholars: vi.fn().mockReturnValue(of([mockScholar])),
    getApplicantBatches: vi.fn().mockReturnValue(of([]))
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScholarsComponent],
      providers: [{ provide: AdminDataService, useValue: mockAdminDataService }]
    }).compileComponents();
  });

  it('should create and load scholars', () => {
    const fixture = TestBed.createComponent(ScholarsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component).toBeTruthy();
    expect(component.scholars().length).toBe(1);
    expect(component.scholars()[0].name).toBe('Juan Dela Cruz');
  });

  it('should contain 3rd year 2nd sem, 4th year 1st sem, and 4th year 2nd sem in the scholar timeline', () => {
    const fixture = TestBed.createComponent(ScholarsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const scholar = component.scholars()[0];
    const semesters = scholar.timeline.map((t) => t.semester);

    expect(semesters).toContain('3rd Year - 2nd Sem');
    expect(semesters).toContain('4th Year - 1st Sem');
    expect(semesters).toContain('4th Year - 2nd Sem');
  });

  it('should open and close scholar profile modal', () => {
    const fixture = TestBed.createComponent(ScholarsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.viewScholarProfile(mockScholar);
    expect(component.isScholarProfileModalOpen()).toBe(true);
    expect(component.selectedScholar()?.name).toBe('Juan Dela Cruz');

    component.closeProfileModal();
    expect(component.isScholarProfileModalOpen()).toBe(false);
    expect(component.selectedScholar()).toBeNull();
  });
});
