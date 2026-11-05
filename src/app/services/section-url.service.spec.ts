import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { convertToParamMap } from '@angular/router';
import { SectionUrlService } from './section-url.service';
import { vi } from 'vitest';

describe('SectionUrlService', () => {
  const VALID = ['dashboard', 'exam', 'scholars'] as const;
  let svc: SectionUrlService;
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    svc = TestBed.inject(SectionUrlService);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as unknown as ReturnType<typeof vi.fn>;
  });

  function routeWith(params: BehaviorSubject<ReturnType<typeof convertToParamMap>>) {
    return { queryParamMap: params.asObservable() } as unknown as ActivatedRoute;
  }

  it('reads the section from the URL, falls back for missing or unknown values, and de-duplicates', () => {
    const params = new BehaviorSubject(convertToParamMap({}));
    const seen: string[] = [];
    svc.watch(routeWith(params), VALID, 'dashboard').subscribe((v) => seen.push(v));
    params.next(convertToParamMap({ section: 'exam' }));
    params.next(convertToParamMap({ section: 'bogus' }));
    params.next(convertToParamMap({ section: 'exam' }));
    params.next(convertToParamMap({ section: 'exam' }));
    expect(seen).toEqual(['dashboard', 'exam', 'dashboard', 'exam']);
  });

  it('leaves the default section out of the URL and merges other params', () => {
    const route = {} as ActivatedRoute;
    svc.go(route, 'scholars', 'dashboard');
    expect(navigate).toHaveBeenLastCalledWith([], { relativeTo: route, queryParams: { section: 'scholars' }, queryParamsHandling: 'merge' });
    svc.go(route, 'dashboard', 'dashboard');
    expect(navigate).toHaveBeenLastCalledWith([], { relativeTo: route, queryParams: { section: null }, queryParamsHandling: 'merge' });
  });

  it('sets the browser tab title', () => {
    svc.setTitle('Exam Management');
    expect(document.title).toBe('Exam Management - Victoria MEAP');
  });
});
