import { TestBed } from '@angular/core/testing';
import { PageTrailService } from './page-trail.service';

describe('PageTrailService', () => {
  it('stores a drill-down and clears it', () => {
    const svc = TestBed.inject(PageTrailService);
    expect(svc.drill()).toBeNull();
    const back = () => undefined;
    svc.set({ section: 'exam', sectionAction: back, items: [{ label: 'Exam 1' }] });
    expect(svc.drill()?.items[0].label).toBe('Exam 1');
    expect(svc.drill()?.sectionAction).toBe(back);
    svc.clear();
    expect(svc.drill()).toBeNull();
  });
});
