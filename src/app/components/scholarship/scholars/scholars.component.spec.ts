import { TestBed } from '@angular/core/testing';
import { ScholarsComponent } from './scholars.component';
import { ScholarshipDataService } from '../../../services/scholarship-data.service';
import { of, throwError } from 'rxjs';
import { Scholar } from '../../../models/scholarship.models';
import { vi } from 'vitest';
import { provideRouter } from '@angular/router';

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
    documentsComplied: {
      applicationRequirements: true,
      reportOfGrade: true,
      identificationCard: true,
      goodMoral: true,
      certificateOfIndigency: true
    },
    timeline: [
      { id: 't-app', kind: 'application', label: 'Application', status: 'Passed' },
      { id: 't0', kind: 'semester', label: '1st Year - 1st Sem', status: 'Passed', docs: [{ label: 'Report of Grade', ok: true, file: 'rog.pdf' }, { label: 'COR', ok: true, file: 'cor.pdf' }], payoutStatus: 'Released' },
      { id: 't1', kind: 'semester', label: '1st Year - 2nd Sem', status: 'Passed', docs: [{ label: 'Report of Grade', ok: true, file: 'rog.pdf' }, { label: 'COR', ok: true, file: 'cor.pdf' }], payoutStatus: 'Released' },
      { id: 't2', kind: 'semester', label: '2nd Year - 1st Sem', status: 'Passed', docs: [{ label: 'Report of Grade', ok: true, file: 'rog.pdf' }, { label: 'COR', ok: true, file: 'cor.pdf' }], payoutStatus: 'Released' },
      { id: 't3', kind: 'semester', label: '2nd Year - 2nd Sem', status: 'Passed', docs: [{ label: 'Report of Grade', ok: true, file: 'rog.pdf' }, { label: 'COR', ok: true, file: 'cor.pdf' }], payoutStatus: 'Released' },
      { id: 't4', kind: 'semester', label: '3rd Year - 1st Sem', status: 'Passed', docs: [{ label: 'Report of Grade', ok: true, file: 'rog.pdf' }, { label: 'COR', ok: true, file: 'cor.pdf' }], payoutStatus: 'Released' },
      { id: 't5', kind: 'semester', label: '3rd Year - 2nd Sem', status: 'Passed', docs: [{ label: 'Report of Grade', ok: true, file: 'rog.pdf' }, { label: 'COR', ok: true, file: 'cor.pdf' }], payoutStatus: 'Released' },
      { id: 't6', kind: 'semester', label: '4th Year - 1st Sem', status: 'Passed', docs: [{ label: 'Report of Grade', ok: true, file: 'rog.pdf' }, { label: 'COR', ok: true, file: 'cor.pdf' }], payoutStatus: 'Released' },
      { id: 't7', kind: 'semester', label: '4th Year - 2nd Sem', status: 'Pending', docs: [{ label: 'Report of Grade', ok: false, file: undefined }, { label: 'COR', ok: false, file: undefined }], payoutStatus: 'Pending' }
    ]
  };

  const mockScholarshipDataService = {
    getScholars: vi.fn().mockReturnValue(of([mockScholar])),
    getScholarDetail: vi.fn().mockReturnValue(of(mockScholar)),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScholarsComponent],
      providers: [provideRouter([]), { provide: ScholarshipDataService, useValue: mockScholarshipDataService }]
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
    const semesters = scholar.timeline.map((t) => t.label);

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

  it('shows an error state with Retry when loading fails, then recovers', () => {
    mockScholarshipDataService.getScholars.mockReturnValueOnce(throwError(() => new Error('Server down.')));
    const fixture = TestBed.createComponent(ScholarsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.loadError()).toBe('Server down.');
    expect(component.loading()).toBe(false);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-error-state')).toBeTruthy();

    component.refreshScholars();
    fixture.detectChanges();
    expect(component.loadError()).toBeNull();
    expect(el.querySelector('app-error-state')).toBeNull();
  });

  it('distinguishes "no scholars yet" from "no match for filters"', async () => {
    const afterDebounce = async (f: { detectChanges(): void }) => {
      f.detectChanges(); // lets the search box start its 300ms wait
      await new Promise((r) => setTimeout(r, 400));
      f.detectChanges();
    };
    mockScholarshipDataService.getScholars.mockReturnValueOnce(of([]));
    const fixture = TestBed.createComponent(ScholarsComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-empty-state')?.textContent).toContain('No scholars yet');

    fixture.componentInstance.scholars.set([mockScholar]);
    fixture.componentInstance.scholarSearch.set('zzz');
    await afterDebounce(fixture);
    expect(el.querySelector('app-empty-state')?.textContent).toContain('No scholars match your filters');
    fixture.componentInstance.clearFilters();
    await afterDebounce(fixture);
    expect(el.querySelector('app-empty-state')).toBeNull();
  });

  describe('disqualify / reinstate', () => {
    const svc = mockScholarshipDataService as Record<string, ReturnType<typeof vi.fn>>;
    beforeEach(() => {
      svc['disqualifyScholar'] = vi.fn().mockReturnValue(of(void 0));
      svc['reinstateScholar'] = vi.fn().mockReturnValue(of(void 0));
    });

    function open() {
      const fixture = TestBed.createComponent(ScholarsComponent);
      const c = fixture.componentInstance;
      fixture.detectChanges();
      c.viewScholarProfile(mockScholar);
      return c;
    }

    it('sends the reason, then closes the form and reloads', () => {
      const c = open();
      c.startDisqualify();
      expect(c.isDisqualifying()).toBe(true);
      c.dqReason.set('Fell below required grade');
      const before = mockScholarshipDataService.getScholars.mock.calls.length;
      c.confirmDisqualify();
      expect(svc['disqualifyScholar']).toHaveBeenCalledWith('sch-001', 'Fell below required grade');
      expect(c.isDisqualifying()).toBe(false);
      expect(c.saving()).toBe(false);
      expect(mockScholarshipDataService.getScholars.mock.calls.length).toBeGreaterThan(before);
    });

    it('keeps the form open and clears the saving flag when the request fails', () => {
      const c = open();
      svc['disqualifyScholar'].mockReturnValueOnce(throwError(() => new Error('nope')));
      c.startDisqualify();
      c.confirmDisqualify();
      expect(c.saving()).toBe(false);
      expect(c.isDisqualifying()).toBe(true);
    });

    it('cancel discards the reason', () => {
      const c = open();
      c.startDisqualify();
      c.dqReason.set('typed');
      c.cancelDisqualify();
      expect(c.isDisqualifying()).toBe(false);
      expect(c.dqReason()).toBe('');
    });

    it('reinstate calls the service with the scholar id', () => {
      const c = open();
      c.reinstate(mockScholar);
      expect(svc['reinstateScholar']).toHaveBeenCalledWith('sch-001');
      expect(c.saving()).toBe(false);
    });
  });
});
