import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, UrlTree, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { dashboardAccessGuard } from './dashboard-access.guard';

describe('dashboardAccessGuard', () => {
  const warning = vi.fn();
  const run = (dashboard: string | undefined, has: string[]) => {
    TestBed.resetTestingModule();
    warning.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { hasDashboard: (d: string) => has.includes(d) } },
        { provide: ToastService, useValue: { warning } }
      ]
    });
    const route = { data: dashboard ? { dashboard } : {} } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() => dashboardAccessGuard(route, {} as never));
  };

  beforeEach(() => TestBed.resetTestingModule());

  it('lets an account into a dashboard it was given', () => {
    expect(run('scheduling', ['scheduling', 'scholarship'])).toBe(true);
    expect(warning).not.toHaveBeenCalled();
  });

  it('sends an account to the dashboard list when it was not given that dashboard', () => {
    const result = run('scheduling', ['scholarship']);
    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/portal');
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it('does nothing for routes that name no dashboard', () => {
    expect(run(undefined, [])).toBe(true);
  });
});
