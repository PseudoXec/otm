import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SuperAdminComponent } from './super-admin.component';
import { SuperAdminService } from '../../core/delegation/super-admin.service';
import { AuthService } from '../../core/auth/auth.service';
import { Router } from '@angular/router';

describe('SuperAdminComponent', () => {
  let component: SuperAdminComponent;
  let fixture: ComponentFixture<SuperAdminComponent>;
  let superAdminService: SuperAdminService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SuperAdminComponent],
      providers: [
        SuperAdminService,
        AuthService,
        { provide: Router, useValue: { navigate: vi.fn() } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SuperAdminComponent);
    component = fixture.componentInstance;
    superAdminService = TestBed.inject(SuperAdminService);
    superAdminService.resetToDefaults();
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should create the SuperAdminComponent', () => {
    expect(component).toBeTruthy();
    expect(component.activeTab()).toBe('pending');
  });

  it('should display pending sign-ups count in badge and table', () => {
    expect(component.pendingCount()).toBe(2);
    expect(component.pendingUsers().length).toBe(2);
  });

  it('should switch tabs between pending, all, and settings', () => {
    component.setActiveTab('all');
    expect(component.activeTab()).toBe('all');

    component.setActiveTab('settings');
    expect(component.activeTab()).toBe('settings');

    component.setActiveTab('pending');
    expect(component.activeTab()).toBe('pending');
  });

  it('should open approve modal for a pending user with prefilled office', () => {
    const ana = component.pendingUsers().find((u) => u.name === 'Ana Bautista')!;
    component.openApproveModal(ana);

    expect(component.isModalOpen()).toBe(true);
    expect(component.modalMode()).toBe('approve');
    expect(component.selectedUser()?.name).toBe('Ana Bautista');
    expect(component.selectedOffice()).toBe('Nueva Ecija Office');
  });

  it('should grant access and approve user via modal action', () => {
    const ana = component.pendingUsers().find((u) => u.name === 'Ana Bautista')!;
    component.openApproveModal(ana);

    // Toggle on Scheduling dashboard in addition to scholarship
    component.toggleDashboardSelection('scheduling');
    component.confirmModalAction();

    expect(component.isModalOpen()).toBe(false);
    expect(component.pendingCount()).toBe(1);

    const approved = superAdminService.findUserById(ana.id)!;
    expect(approved.status).toBe('active');
    expect(approved.dashboards).toContain('scholarship');
    expect(approved.dashboards).toContain('scheduling');
  });

  it('should add a new office in settings', () => {
    component.newOfficeName.set('Zambales Regional Office');
    component.addNewOffice();

    expect(component.offices().some((o) => o.name === 'Zambales Regional Office')).toBe(true);
  });
});
