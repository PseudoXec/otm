import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { UserRole } from '../models/auth.models';
import { AuthService } from '../services/auth.service';
import { CanWriteDirective, HasRoleDirective } from './role.directives';

@Component({
  standalone: true,
  imports: [CanWriteDirective, HasRoleDirective],
  template: `
    <button id="write" *appCanWrite>Create</button>
    <button id="admin" *appHasRole="['admin']">Approve</button>
    <button id="always">View</button>
  `
})
class HostComponent {}

describe('role directives', () => {
  const setup = (role: UserRole) => {
    TestBed.resetTestingModule();
    const current = signal<UserRole>(role);
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { canWrite: () => current() !== 'viewer', hasRole: (...r: UserRole[]) => r.includes(current()) } }]
    });
    const f = TestBed.createComponent(HostComponent);
    f.detectChanges();
    return { f, current, el: f.nativeElement as HTMLElement };
  };

  it('admin sees everything', () => {
    const { el } = setup('admin');
    expect(el.querySelector('#write')).toBeTruthy();
    expect(el.querySelector('#admin')).toBeTruthy();
  });

  it('staff can write but is not an admin', () => {
    const { el } = setup('staff');
    expect(el.querySelector('#write')).toBeTruthy();
    expect(el.querySelector('#admin')).toBeNull();
  });

  it('viewer sees read-only buttons only', () => {
    const { el } = setup('viewer');
    expect(el.querySelector('#write')).toBeNull();
    expect(el.querySelector('#admin')).toBeNull();
    expect(el.querySelector('#always')).toBeTruthy();
  });

  it('reacts when the role changes while the page is open', () => {
    const { f, current, el } = setup('viewer');
    current.set('admin');
    f.detectChanges();
    expect(el.querySelector('#write')).toBeTruthy();
  });
});
