import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SuperAdminService } from '../../core/delegation/super-admin.service';
import { AuthService } from '../../core/auth/auth.service';
import { Dashboard, DashboardId, OfficeConfig, UserAccountStatus } from '../../core/delegation/delegation.models';
import { User, UserRole } from '../../core/models/auth.models';

type SuperAdminTab = 'pending' | 'all' | 'settings';

@Component({
  selector: 'app-super-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './super-admin.component.html',
  styleUrls: ['./super-admin.component.scss']
})
export class SuperAdminComponent {
  readonly superAdminService = inject(SuperAdminService);
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  // Active navigation tab
  readonly activeTab = signal<SuperAdminTab>('pending');

  // Modal state for delegation/editing
  readonly isModalOpen = signal<boolean>(false);
  readonly modalMode = signal<'approve' | 'edit'>('approve');
  readonly selectedUser = signal<User | null>(null);

  // Modal form bindings
  selectedOffice = signal<string>('');
  selectedDashboardIds = signal<Set<DashboardId>>(new Set<DashboardId>());

  // Settings: new office input
  newOfficeName = signal<string>('');
  actionFeedback = signal<{ text: string; type: 'success' | 'info' } | null>(null);

  // Computed properties
  readonly pendingUsers = this.superAdminService.pendingUsers;
  readonly allSignUps = this.superAdminService.allSignUps;
  readonly pendingCount = this.superAdminService.pendingCount;
  readonly dashboards = this.superAdminService.dashboards;
  readonly offices = this.superAdminService.offices;

  // Search & filter for All Sign-Ups
  readonly searchQuery = signal<string>('');
  readonly filteredSignUps = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const list = this.allSignUps();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.office && u.office.toLowerCase().includes(q))
    );
  });

  setActiveTab(tab: SuperAdminTab): void {
    this.activeTab.set(tab);
  }

  readonly selectedRole = signal<UserRole>('staff');

  // --- Actions on Pending Sign-Ups ---

  openApproveModal(user: User): void {
    this.selectedUser.set(user);
    this.modalMode.set('approve');
    this.selectedRole.set(user.role === 'admin' ? 'admin' : 'staff');
    this.selectedOffice.set(user.office || this.offices()[0]?.name || 'Bulacan Office');
    // Default to delegating Scholarship dashboard
    this.selectedDashboardIds.set(new Set<DashboardId>(['scholarship']));
    this.isModalOpen.set(true);
  }

  openEditModal(user: User): void {
    this.selectedUser.set(user);
    this.modalMode.set('edit');
    this.selectedRole.set(user.role === 'admin' ? 'admin' : 'staff');
    this.selectedOffice.set(user.office || this.offices()[0]?.name || 'Bulacan Office');
    const assigned = new Set<DashboardId>((user.dashboards as DashboardId[]) || []);
    this.selectedDashboardIds.set(assigned);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedUser.set(null);
  }

  toggleDashboardSelection(dashboardId: DashboardId): void {
    const set = new Set(this.selectedDashboardIds());
    if (set.has(dashboardId)) {
      set.delete(dashboardId);
    } else {
      set.add(dashboardId);
    }
    this.selectedDashboardIds.set(set);
  }

  isDashboardSelected(dashboardId: DashboardId): boolean {
    return this.selectedDashboardIds().has(dashboardId);
  }

  confirmModalAction(): void {
    const user = this.selectedUser();
    if (!user) return;

    const office = this.selectedOffice();
    const dashboards = Array.from(this.selectedDashboardIds());
    const currentUser = this.authService.currentUser();
    const adminId = currentUser?.id || 'usr-superadmin-01';
    const role = this.selectedRole();

    if (this.modalMode() === 'approve') {
      this.superAdminService.approveUser(user.id, office, dashboards, role, adminId);
      this.showFeedback(`Access approved for ${user.name} as ${role === 'admin' ? 'Admin' : 'Staff'} with ${dashboards.length} dashboard(s).`);
    } else {
      this.superAdminService.updateUserAccess(user.id, office, dashboards, user.status, role, adminId);
      this.showFeedback(`Access permissions updated for ${user.name}.`);
    }

    this.closeModal();
  }

  rejectPendingUser(user: User): void {
    if (confirm(`Reject account application for ${user.name}?`)) {
      this.superAdminService.rejectUser(user.id);
      this.showFeedback(`Rejected sign-up for ${user.name}.`, 'info');
    }
  }

  toggleUserSuspension(user: User): void {
    this.superAdminService.toggleUserSuspension(user.id);
    const action = user.status === 'active' ? 'suspended' : 'reactivated';
    this.showFeedback(`Account for ${user.name} has been ${action}.`);
  }

  // --- Settings Actions ---

  toggleDashboardSwitch(dashboard: Dashboard): void {
    const nextState = !dashboard.systemEnabled;
    this.superAdminService.toggleDashboardSystemWide(dashboard.id, nextState);
    this.showFeedback(
      `${dashboard.name} is now ${nextState ? 'enabled' : 'disabled'} system-wide.`
    );
  }

  addNewOffice(): void {
    const name = this.newOfficeName();
    if (!name.trim()) return;
    this.superAdminService.addOffice(name);
    this.newOfficeName.set('');
    this.showFeedback(`Office "${name.trim()}" added to office list.`);
  }

  deleteOffice(office: OfficeConfig): void {
    if (confirm(`Remove office "${office.name}"?`)) {
      this.superAdminService.deleteOffice(office.id);
      this.showFeedback(`Office "${office.name}" removed.`, 'info');
    }
  }

  // Initials generator for avatars
  getInitials(name: string): string {
    if (!name) return 'U';
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  getDashboardDisplayName(id: DashboardId): string {
    switch (id) {
      case 'scholarship':
        return 'Scholarship';
      case 'travel_order':
        return 'Travel Order';
      case 'scheduling':
        return 'Scheduling';
      default:
        return id;
    }
  }

  logout(): void {
    this.authService.logout().subscribe();
  }

  private showFeedback(text: string, type: 'success' | 'info' = 'success'): void {
    this.actionFeedback.set({ text, type });
    setTimeout(() => {
      this.actionFeedback.set(null);
    }, 4000);
  }
}
