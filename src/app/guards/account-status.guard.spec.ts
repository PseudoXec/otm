import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { signal } from '@angular/core';
import { accountStatusGuard } from './account-status.guard';
import { AuthService } from '../services/auth.service';
import { User } from '../models/auth.models';

describe('accountStatusGuard', () => {
  let mockAuthService: { currentUser: ReturnType<typeof signal<User | null>> };

  const makeUser = (status: User['status']): User => ({
    id: 'usr-1',
    name: 'Test User',
    email: 'user@victoria.gov.ph',
    status,
    createdAt: '2026-01-01'
  });

  beforeEach(() => {
    mockAuthService = { currentUser: signal<User | null>(null) };
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: mockAuthService }] });
    TestBed.inject(Router);
  });

  const runGuard = (url: string) => {
    const route = {} as ActivatedRouteSnapshot;
    const state = { url } as RouterStateSnapshot;
    return TestBed.runInInjectionContext(() => accountStatusGuard(route, state));
  };

  it('lets an active user into every module', () => {
    mockAuthService.currentUser.set(makeUser('active'));
    for (const url of ['/scholarship', '/travel-order', '/scheduling']) {
      expect(runGuard(url)).toBe(true);
    }
  });

  it('redirects a signed-out visitor to /login with the returnUrl', () => {
    const result = runGuard('/scholarship');
    expect(result instanceof UrlTree).toBe(true);
    expect((result as UrlTree).toString()).toContain('/login');
    expect((result as UrlTree).toString()).toContain('returnUrl');
  });

  it('redirects a pending user to /pending-access', () => {
    mockAuthService.currentUser.set(makeUser('pending'));
    expect((runGuard('/travel-order') as UrlTree).toString()).toBe('/pending-access');
  });

  it('sends suspended and rejected users back to /login', () => {
    for (const status of ['suspended', 'rejected'] as const) {
      mockAuthService.currentUser.set(makeUser(status));
      expect((runGuard('/scheduling') as UrlTree).toString()).toBe('/login');
    }
  });
});
