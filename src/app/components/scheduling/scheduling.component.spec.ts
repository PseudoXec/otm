import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { SchedulingComponent } from './scheduling.component';

const settle = async (f: ComponentFixture<unknown>, ms = 30) => {
  await new Promise((r) => setTimeout(r, ms));
  f.detectChanges();
  await f.whenStable();
  f.detectChanges();
};

/** Scheduling has no backend yet: every call fails, and the screen must say so with a Retry. */
describe('SchedulingComponent (no backend yet)', () => {
  let fixture: ComponentFixture<SchedulingComponent>;
  let el: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SchedulingComponent],
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: () => ({ name: 'T A', email: 't@a', dashboards: ['scheduling'] }), signOut: () => Promise.resolve(), canWrite: () => true, hasRole: () => true } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SchedulingComponent);
    el = fixture.nativeElement;
  });

  const failAll = () => http.match(() => true).forEach((r) => r.flush({ title: 'Not found' }, { status: 404, statusText: 'Not Found' }));

  it('shows a skeleton, then an error with Retry when the server fails', async () => {
    fixture.detectChanges();
    expect(el.querySelector('app-skeleton')).toBeTruthy();
    failAll();
    await settle(fixture);
    expect(el.querySelector('app-error-state')).toBeTruthy();
    expect(el.querySelectorAll('.task-row').length).toBe(0);
  });

  it('Retry asks the server again', async () => {
    fixture.detectChanges();
    failAll();
    await settle(fixture);
    (el.querySelector('app-error-state button') as HTMLButtonElement).click();
    expect(http.match(() => true).length).toBeGreaterThan(0);
  });
});
