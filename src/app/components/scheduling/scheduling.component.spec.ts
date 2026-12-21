import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { mockApiInterceptor } from '../../interceptors/mock-api.interceptor';
import { MockControlService } from '../../mock/mock-control.service';
import { registerSchedulingMocks } from '../../mock/scheduling.mock';
import { AuthService } from '../../services/auth.service';
import { SchedulingComponent } from './scheduling.component';

const settle = async (f: ComponentFixture<unknown>, ms = 30) => {
  await new Promise((r) => setTimeout(r, ms));
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
};

describe('SchedulingComponent (mock backend)', () => {
  let fixture: ComponentFixture<SchedulingComponent>;
  let el: HTMLElement;

  beforeAll(() => registerSchedulingMocks());
  beforeEach(async () => {
    environment.mockDelayMs = 0;
    await TestBed.configureTestingModule({
      imports: [SchedulingComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([mockApiInterceptor])),
        { provide: AuthService, useValue: { currentUser: () => ({ name: 'T A', email: 't@a', dashboards: ['scheduling'] }), signOut: () => Promise.resolve(), canWrite: () => true, hasRole: () => true } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(SchedulingComponent);
    el = fixture.nativeElement;
  });

  it('shows a skeleton first, then the first page of 60 tasks with a pager', async () => {
    fixture.detectChanges();
    expect(el.querySelector('app-skeleton')).toBeTruthy();
    await settle(fixture);
    expect(el.querySelectorAll('.task-row').length).toBe(10);
    expect(el.querySelector('app-pagination')?.textContent).toContain('60');
  });

  it('shows an error with Retry on a 500, and Retry recovers', async () => {
    // the screen loads several things at once, so keep failing until we clear it
    const control = TestBed.inject(MockControlService);
    control.fail({ status: 500, once: false });
    fixture.detectChanges();
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeTruthy();
    expect(el.querySelectorAll('.task-row').length).toBe(0);
    control.clear();
    (el.querySelector('app-error-state button') as HTMLButtonElement).click();
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeNull();
    expect(el.querySelectorAll('.task-row').length).toBe(10);
  });

  it('debounces task search and shows the no-results screen', async () => {
    fixture.detectChanges();
    await settle(fixture);
    const input = el.querySelector('#task-search') as HTMLInputElement;
    input.value = 'zzzz-no-match';
    input.dispatchEvent(new Event('input'));
    await settle(fixture, 100);
    expect(el.querySelectorAll('.task-row').length).toBe(10); // old list still showing
    await settle(fixture, 450);
    expect(el.querySelectorAll('.task-row').length).toBe(0);
    expect(el.textContent).toContain('No matching tasks');
  });

  it('puts a server error on the Email field and ignores a double click while saving', async () => {
    fixture.detectChanges();
    await settle(fixture);
    const c = fixture.componentInstance;
    const existing = c.people()[0];
    c.openRegisterPerson();
    c.newPersonForm = { fullName: 'Dup Person', email: existing.email, phone: '', emailNotifications: true, phoneNotifications: false };
    c.savePerson();
    c.savePerson(); // second click while the first is running
    expect(c.saving()).toBe(true);
    await settle(fixture);
    expect(c.saving()).toBe(false);
    expect(c.fieldErrors()['email']?.[0]).toMatch(/already registered/);
    expect(c.showRegisterPerson).toBe(true); // stays open so the error can be fixed
  });
});
