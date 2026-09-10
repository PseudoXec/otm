import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

/* ─── Models ─── */
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'completed' | 'past-due' | 'overdue' | 'upcoming';
export type ActiveTab = 'schedule' | 'people' | 'settings';
export type ViewMode = 'list' | 'calendar';

export interface ScheduleTask {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignedTo: string;
  notes?: string;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  phone: string;
  initials: string;
  emailNotifications: boolean;
  phoneNotifications: boolean;
}

export interface NewTaskForm {
  title: string;
  notes: string;
  date: string;
  time: string;
  assignedTo: string;
  priority: TaskPriority;
}

export interface NewPersonForm {
  fullName: string;
  email: string;
  phone: string;
  emailNotifications: boolean;
  phoneNotifications: boolean;
}

/* ─── Component ─── */
@Component({
  selector: 'app-scheduling',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="sched-shell">

      <!-- ══ Left Sidebar ══ -->
      <aside class="sched-sidebar">
        <div class="sidebar-logo">
          <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" class="brand-svg">
            <path d="M8 56V12L24 34L32 24L40 34L56 12V56H44V29L32 46L20 29V56H8Z" fill="#00796B"/>
          </svg>
        </div>

        <nav class="sidebar-nav">
          <button class="sidebar-link" [class.active]="activeTab() === 'schedule'" (click)="setTab('schedule')">
            <span class="sidebar-icon">
              <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clip-rule="evenodd"/></svg>
            </span>
            <span class="sidebar-label">Schedule &amp; Task</span>
          </button>
          <button class="sidebar-link" [class.active]="activeTab() === 'people'" (click)="setTab('people')">
            <span class="sidebar-icon">
              <svg viewBox="0 0 20 20" fill="currentColor"><path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z"/></svg>
            </span>
            <span class="sidebar-label">People</span>
          </button>
          <button class="sidebar-link" [class.active]="activeTab() === 'settings'" (click)="setTab('settings')">
            <span class="sidebar-icon">
              <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clip-rule="evenodd"/></svg>
            </span>
            <span class="sidebar-label">Settings</span>
          </button>
        </nav>

        <div class="sidebar-footer">
          <button class="sidebar-logout" (click)="logout()" title="Sign Out">
            <span class="sidebar-icon">
              <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 001 1h6a1 1 0 100-2H4V5h5a1 1 0 100-2H3zm10.293 3.293a1 1 0 011.414 0l3 3a1 1 0 010 1.414l-3 3a1 1 0 01-1.414-1.414L14.586 11H8a1 1 0 110-2h6.586l-1.293-1.293a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
            </span>
            <span class="sidebar-label">Sign Out</span>
          </button>
        </div>
      </aside>

      <!-- ══ Main Content ══ -->
      <main class="sched-main">

        <!-- ─── Schedule & Task Tab ─── -->
        <ng-container *ngIf="activeTab() === 'schedule'">
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Schedule &amp; Tasks</h1>
              <p class="page-subtitle">Create schedules and tasks</p>
            </div>
            <button class="btn-new-task" (click)="openNewTask()">
              <svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon"><path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd"/></svg>
              New Task
            </button>
          </div>

          <!-- Filter Bar -->
          <div class="filter-bar">
            <div class="search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon"><path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd"/></svg>
              <input type="text" placeholder="Search for task..." [ngModel]="taskSearch()" (ngModelChange)="taskSearch.set($event)" class="search-input" id="task-search"/>
            </div>
            <div class="filter-controls">
              <ng-container *ngIf="viewMode() === 'calendar'">
                <select class="filter-select" [ngModel]="calMonth()" (ngModelChange)="calMonth.set(+$event)" id="cal-month">
                  <option *ngFor="let m of months; let i = index" [value]="i">{{ m }}</option>
                </select>
                <select class="filter-select" [ngModel]="calYear()" (ngModelChange)="calYear.set(+$event)" id="cal-year">
                  <option *ngFor="let y of years" [value]="y">{{ y }}</option>
                </select>
              </ng-container>
              <ng-container *ngIf="viewMode() === 'list'">
                <button class="filter-chip" [class.active-chip]="listFilter() === 'all'" (click)="listFilter.set('all')">All</button>
                <button class="filter-chip" [class.active-chip]="listFilter() === 'upcoming'" (click)="listFilter.set('upcoming')">Upcoming</button>
                <button class="filter-chip" [class.active-chip]="listFilter() === 'overdue'" (click)="listFilter.set('overdue')">Overdue</button>
                <button class="filter-chip" [class.active-chip]="listFilter() === 'completed'" (click)="listFilter.set('completed')">Completed</button>
              </ng-container>
            </div>
            <div class="view-toggle">
              <button class="view-btn" [class.active]="viewMode() === 'list'" (click)="setView('list')" id="view-list">List View</button>
              <button class="view-btn" [class.active]="viewMode() === 'calendar'" (click)="setView('calendar')" id="view-calendar">Calendar View</button>
            </div>
          </div>

          <!-- ── LIST VIEW ── -->
          <div class="list-view-grid" *ngIf="viewMode() === 'list'">
            <div class="task-table-wrap">
              <table class="task-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let task of filteredTasks()" class="task-row">
                    <td class="task-title-cell">
                      <div class="task-cell-inner">
                        <div class="task-dot" [class]="'dot-' + task.priority"></div>
                        <div>
                          <div class="task-name">{{ task.title }}</div>
                          <div class="task-sub">{{ task.location }}</div>
                        </div>
                      </div>
                    </td>
                    <td class="task-date">{{ task.date }}</td>
                    <td class="task-time">{{ task.time }}</td>
                    <td>
                      <span class="status-badge" [class]="'status-' + task.status">
                        {{ getStatusLabel(task.status) }}
                      </span>
                    </td>
                    <td class="actions-cell">

                      <button class="action-btn" title="Edit" (click)="editTask(task)">
                        <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                      </button>
                      <button class="action-btn" title="Mark Complete" (click)="markComplete(task)">
                        <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
                      </button>
                      <button class="action-btn danger" title="Delete" (click)="deleteTask(task)">
                        <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
                      </button>
                    </td>
                  </tr>
                  <tr *ngIf="filteredTasks().length === 0">
                    <td colspan="5" class="empty-row">No tasks found.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Notification Log -->
            <div class="notif-log">
              <h3 class="notif-log-title">Notification log</h3>
              <div class="notif-list">
                <div class="notif-item" *ngFor="let n of notifLog">
                  <div class="notif-icon">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z"/></svg>
                  </div>
                  <div class="notif-content">
                    <div class="notif-name">{{ n.title }}</div>
                    <div class="notif-meta">{{ n.person }}</div>
                    <div class="notif-meta">{{ n.datetime }}</div>
                  </div>

                </div>
              </div>
            </div>
          </div>

          <!-- ── CALENDAR VIEW ── -->
          <div class="calendar-wrap" *ngIf="viewMode() === 'calendar'">
            <div class="cal-grid">
              <div class="cal-day-header" *ngFor="let d of dayHeaders">{{ d }}</div>
              <div
                class="cal-cell"
                *ngFor="let cell of calendarCells()"
                [class.empty]="!cell.day"
                [class.today]="cell.isToday"
                [class.has-task]="cell.hasTasks"
                (click)="cell.day && cell.hasTasks ? openCalDayPreview(cell) : null"
              >
                <span class="cal-date" *ngIf="cell.day">{{ cell.day }}</span>
                <div class="cal-task-dots" *ngIf="cell.hasTasks">
                  <span class="cal-task-dot" *ngFor="let t of cell.tasks" [class]="'dot-' + t.priority" [title]="t.title"></span>
                </div>
              </div>
            </div>
          </div>
        </ng-container>

        <!-- ─── People Tab ─── -->
        <ng-container *ngIf="activeTab() === 'people'">
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">People</h1>
              <p class="page-subtitle">Register the people who can be assigned tasks and notified.</p>
            </div>
          </div>

          <div class="filter-bar" style="margin-bottom:1.5rem;">
            <div class="search-box" style="flex:1;max-width:480px;">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon"><path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd"/></svg>
              <input type="text" placeholder="Search people by name, email, or phone number" [ngModel]="personSearch()" (ngModelChange)="personSearch.set($event)" class="search-input" id="person-search"/>
            </div>
          </div>

          <div class="people-grid">
            <div class="person-card" *ngFor="let p of filteredPeople()">
              <div class="person-card-top">
                <div class="person-avatar">{{ p.initials }}</div>
                <div class="person-card-actions">
                  <button class="person-action-btn" title="Edit" (click)="editPerson(p)">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                  </button>

                  <button class="person-action-btn danger" title="Remove" (click)="removePerson(p)">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
                  </button>
                </div>
              </div>
              <div class="person-info">
                <div class="person-name">{{ p.name }}</div>
                <div class="person-detail">{{ p.email }}</div>
                <div class="person-detail">{{ p.phone }}</div>
              </div>
            </div>

            <!-- Add Person placeholder card -->
            <div class="person-card add-person-card" (click)="openRegisterPerson()">
              <div class="add-person-icon">
                <svg viewBox="0 0 20 20" fill="currentColor"><path d="M8 9a3 3 0 100-6 3 3 0 000 6zM8 11a6 6 0 016 6H2a6 6 0 016-6zM16 7a1 1 0 10-2 0v1h-1a1 1 0 100 2h1v1a1 1 0 102 0v-1h1a1 1 0 100-2h-1V7z"/></svg>
              </div>
              <span class="add-person-label">Click to Register Person</span>
            </div>
          </div>
        </ng-container>

        <!-- ─── Settings Tab ─── -->
        <ng-container *ngIf="activeTab() === 'settings'">
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Settings</h1>
              <p class="page-subtitle">General preferences and notification delivery</p>
            </div>
          </div>

          <div class="settings-card">
            <h3 class="settings-section-title">Reminder Defaults</h3>
            <p class="settings-section-sub">Specify the reminder defaults that you'd like to use</p>

            <div class="settings-field-row">
              <div class="settings-field">
                <label class="settings-label" for="default-lead-time">Default lead time</label>
                <div class="settings-row-inline">
                  <input type="number" class="settings-input" id="default-lead-time" [(ngModel)]="settings.defaultLeadTime" min="0" />
                  <select class="settings-select" [(ngModel)]="settings.leadTimeUnit" id="lead-time-unit">
                    <option value="minutes before">minutes before</option>
                    <option value="hours before">hours before</option>
                    <option value="days before">days before</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="settings-field">
              <label class="settings-label" for="default-priority">Default Priority</label>
              <select class="settings-input" id="default-priority" [(ngModel)]="settings.defaultPriority">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div class="settings-save-row">
              <button class="btn-save-settings" (click)="saveSettings()">SAVE</button>
            </div>
          </div>
        </ng-container>
      </main>
    </div>

    <!-- ══════════════════════════════════════
         NEW TASK MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="showNewTask" (click)="closeNewTask($event)">
      <div class="modal-panel" id="new-task-modal">
        <h2 class="modal-title">New Task</h2>

        <div class="form-field">
          <label class="form-label" for="task-title-input">Task title</label>
          <input type="text" id="task-title-input" class="form-input" placeholder="e.g. Follow up Meeting" [(ngModel)]="newTaskForm.title"/>
        </div>

        <div class="form-field">
          <label class="form-label" for="task-notes-input">Notes</label>
          <textarea id="task-notes-input" class="form-input form-textarea" placeholder="Task description" [(ngModel)]="newTaskForm.notes"></textarea>
        </div>

        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="task-date-input">Date</label>
            <input type="date" id="task-date-input" class="form-input" [(ngModel)]="newTaskForm.date"/>
          </div>
          <div class="form-field">
            <label class="form-label" for="task-time-input">Time</label>
            <input type="time" id="task-time-input" class="form-input" [(ngModel)]="newTaskForm.time"/>
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="task-assign-input">Assigned to</label>
          <select id="task-assign-input" class="form-input" [(ngModel)]="newTaskForm.assignedTo">
            <option value="">Select person...</option>
            <option *ngFor="let p of people()" [value]="p.name">{{ p.name }}</option>
          </select>
        </div>

        <div class="form-field">
          <label class="form-label">Priority</label>
          <div class="priority-group">
            <button type="button" class="priority-btn low" [class.active]="newTaskForm.priority === 'low'" (click)="newTaskForm.priority = 'low'" id="priority-low">Low</button>
            <button type="button" class="priority-btn medium" [class.active]="newTaskForm.priority === 'medium'" (click)="newTaskForm.priority = 'medium'" id="priority-medium">Medium</button>
            <button type="button" class="priority-btn high" [class.active]="newTaskForm.priority === 'high'" (click)="newTaskForm.priority = 'high'" id="priority-high">High</button>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeNewTask(null)" id="cancel-task-btn">CANCEL</button>
          <button class="btn-save" (click)="saveTask()" id="save-task-btn">SAVE TASK</button>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════
         REGISTER PERSON MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="showRegisterPerson" (click)="closeRegisterPerson($event)">
      <div class="modal-panel" id="register-person-modal">
        <h2 class="modal-title">Register Person</h2>

        <div class="form-field">
          <label class="form-label" for="person-fullname">Full name</label>
          <input type="text" id="person-fullname" class="form-input" placeholder="e.g. Juan Dela Cruz" [(ngModel)]="newPersonForm.fullName"/>
        </div>

        <div class="form-field">
          <label class="form-label" for="person-email">Email</label>
          <input type="email" id="person-email" class="form-input" placeholder="name@email.com" [(ngModel)]="newPersonForm.email"/>
        </div>

        <div class="form-field">
          <label class="form-label" for="person-phone">Phone number</label>
          <input type="tel" id="person-phone" class="form-input" placeholder="+639xxxxxxxxx" [(ngModel)]="newPersonForm.phone"/>
        </div>

        <div class="form-field">
          <label class="form-label">Delivery settings</label>
          <p class="form-help">Enable/disable items</p>

          <div class="toggle-row">
            <span class="toggle-label">Email Push Notifications</span>
            <label class="toggle-switch">
              <input type="checkbox" [(ngModel)]="newPersonForm.emailNotifications" id="email-notif-toggle"/>
              <span class="toggle-slider"></span>
            </label>
          </div>
          <div class="toggle-row">
            <span class="toggle-label">Phone Push Notifications</span>
            <label class="toggle-switch">
              <input type="checkbox" [(ngModel)]="newPersonForm.phoneNotifications" id="phone-notif-toggle"/>
              <span class="toggle-slider"></span>
            </label>
          </div>
        </div>

        <button class="btn-test" (click)="testNotifications()" id="test-notif-btn">TEST</button>
        <p class="form-help" style="text-align:center;margin-top:0.4rem;">Remember: Test Notifications before Registration</p>

        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeRegisterPerson(null)" id="cancel-person-btn">CANCEL</button>
          <button class="btn-save" (click)="savePerson()" id="register-person-btn">REGISTER</button>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════
         CALENDAR DAY PREVIEW MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="showCalDayPreview" (click)="closeCalDayPreview($event)">
      <div class="modal-panel" id="cal-day-preview-modal">
        <div class="cal-preview-header">
          <h2 class="modal-title" style="margin-bottom:0">{{ calPreviewLabel }}</h2>
          <button class="cal-preview-close" (click)="closeCalDayPreview(null)" title="Close">
            <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
          </button>
        </div>
        <p class="cal-preview-count">{{ calPreviewTasks.length }} task{{ calPreviewTasks.length !== 1 ? 's' : '' }} scheduled</p>
        <div class="cal-preview-list">
          <div class="cal-preview-item" *ngFor="let t of calPreviewTasks">
            <div class="task-dot" [class]="'dot-' + t.priority" style="flex-shrink:0"></div>
            <div class="cal-preview-item-body">
              <div class="task-name">{{ t.title }}</div>
              <div class="task-sub">{{ t.time }} · {{ t.location }}</div>
            </div>
            <span class="status-badge" [class]="'status-' + t.status">{{ getStatusLabel(t.status) }}</span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    /* ─── Shell ─── */
    .sched-shell {
      display: flex;
      min-height: 100vh;
      background: #f4f6f8;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }

    /* ─── Sidebar ─── */
    .sched-sidebar {
      width: 220px;
      min-width: 220px;
      background: #ffffff;
      border-right: 1px solid #e5e7eb;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      padding: 1.75rem 0 1rem;
      flex-shrink: 0;
    }

    .sidebar-logo {
      padding: 0 1.5rem 2rem;
    }

    .brand-svg {
      width: 44px;
      height: 44px;
    }

    .sidebar-nav {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 0 0.75rem;
      flex: 1;
    }

    .sidebar-footer {
      padding: 0.75rem;
      border-top: 1px solid #f3f4f6;
      margin-top: auto;
    }

    .sidebar-logout {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.7rem 1rem;
      border-radius: 8px;
      font-size: 0.8125rem;
      font-weight: 600;
      color: #ef4444;
      background: transparent;
      width: 100%;
      text-align: left;
      border: none;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover {
        background: #fee2e2;
        color: #b91c1c;
      }
    }

    .sidebar-link {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.7rem 1rem;
      border-radius: 8px;
      font-size: 0.8125rem;
      font-weight: 600;
      color: #6b7280;
      background: transparent;
      width: 100%;
      text-align: left;
      border: none;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover:not(.active) {
        background: #f8fafc;
        color: #374151;
      }

      &.active {
        background: #e8f5f2;
        color: #00796b;
      }
    }

    .sidebar-icon {
      width: 18px;
      height: 18px;
      flex-shrink: 0;
      display: flex;
      align-items: center;

      svg {
        width: 18px;
        height: 18px;
      }
    }

    .sidebar-label {
      font-size: 0.8rem;
    }

    /* ─── Main ─── */
    .sched-main {
      flex: 1;
      padding: 2rem 2.25rem;
      overflow-y: auto;
      min-width: 0;
    }

    /* ─── Page Header ─── */
    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: 1.5rem;
      gap: 1rem;
    }

    .page-title {
      font-size: 1.5rem;
      font-weight: 800;
      color: #1f2937;
      line-height: 1.2;
    }

    .page-subtitle {
      font-size: 0.825rem;
      color: #6b7280;
      margin-top: 0.2rem;
    }

    .btn-new-task {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      background: #00796b;
      color: #ffffff;
      font-size: 0.8125rem;
      font-weight: 700;
      padding: 0.6rem 1.1rem;
      border-radius: 8px;
      border: none;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: all 0.15s ease;
      box-shadow: 0 2px 6px rgba(0, 121, 107, 0.3);

      &:hover {
        background: #00695c;
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(0, 121, 107, 0.4);
      }
    }

    .btn-icon {
      width: 14px;
      height: 14px;
    }

    /* ─── Filter Bar ─── */
    .filter-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 0.6rem 0.85rem;
      margin-bottom: 1rem;
      flex-wrap: wrap;
    }

    .search-box {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex: 1;
      min-width: 160px;
    }

    .search-icon {
      width: 15px;
      height: 15px;
      color: #9ca3af;
      flex-shrink: 0;
    }

    .search-input {
      border: none;
      outline: none;
      font-size: 0.8125rem;
      color: #374151;
      background: transparent;
      width: 100%;

      &::placeholder {
        color: #9ca3af;
      }
    }

    .filter-controls {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .filter-select {
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      font-size: 0.8rem;
      padding: 0.3rem 0.6rem;
      color: #374151;
      background: #fafafa;
      cursor: pointer;
      outline: none;
    }

    .filter-chip {
      font-size: 0.75rem;
      font-weight: 600;
      padding: 0.3rem 0.75rem;
      border-radius: 20px;
      border: 1px solid #e5e7eb;
      background: transparent;
      color: #6b7280;
      cursor: pointer;
      transition: all 0.12s ease;

      &.active-chip {
        background: #00796b;
        color: white;
        border-color: #00796b;
      }

      &:hover:not(.active-chip) {
        border-color: #9ca3af;
        color: #374151;
      }
    }

    .view-toggle {
      display: flex;
      border: 1px solid #e5e7eb;
      border-radius: 7px;
      overflow: hidden;
      flex-shrink: 0;
    }

    .view-btn {
      font-size: 0.775rem;
      font-weight: 600;
      padding: 0.35rem 0.85rem;
      color: #6b7280;
      background: transparent;
      border: none;
      cursor: pointer;
      transition: all 0.12s ease;
      white-space: nowrap;

      &.active {
        background: #00796b;
        color: white;
      }

      &:hover:not(.active) {
        background: #f3f4f6;
      }
    }

    /* ─── List View Grid ─── */
    .list-view-grid {
      display: grid;
      grid-template-columns: 1fr 280px;
      gap: 1rem;
      align-items: start;

      @media (max-width: 1100px) {
        grid-template-columns: 1fr;
      }
    }

    /* ─── Task Table ─── */
    .task-table-wrap {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      overflow: hidden;
    }

    .task-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.8125rem;

      th {
        padding: 0.75rem 1rem;
        font-size: 0.775rem;
        font-weight: 700;
        color: #6b7280;
        background: #f9fafb;
        border-bottom: 1px solid #e5e7eb;
        text-align: left;
        white-space: nowrap;
      }

      td {
        padding: 0.75rem 1rem;
        border-bottom: 1px solid #f3f4f6;
        vertical-align: middle;
        color: #374151;
      }

      tbody tr:last-child td {
        border-bottom: none;
      }

      tbody tr:hover {
        background: #fafbfc;
      }
    }

    .task-cell-inner {
      display: flex;
      align-items: center;
      gap: 0.6rem;
    }

    .task-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;

      &.dot-low { background: #10b981; }
      &.dot-medium { background: #f59e0b; }
      &.dot-high { background: #ef4444; }
    }

    .task-name {
      font-weight: 600;
      font-size: 0.8125rem;
      color: #1f2937;
    }

    .task-sub {
      font-size: 0.72rem;
      color: #9ca3af;
      margin-top: 0.1rem;
    }

    .task-date, .task-time {
      font-size: 0.775rem;
      color: #374151;
      white-space: nowrap;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.2rem 0.6rem;
      border-radius: 20px;
      font-size: 0.7rem;
      font-weight: 700;
      white-space: nowrap;

      &.status-completed {
        background: #d1fae5;
        color: #065f46;
      }
      &.status-past-due {
        background: #fef3c7;
        color: #92400e;
      }
      &.status-overdue {
        background: #fee2e2;
        color: #991b1b;
      }
      &.status-upcoming {
        background: #dbeafe;
        color: #1e40af;
      }
    }

    .actions-cell {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }

    .action-btn {
      width: 28px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      border-radius: 6px;
      cursor: pointer;
      color: #9ca3af;
      transition: all 0.12s ease;

      svg {
        width: 14px;
        height: 14px;
      }

      &:hover {
        background: #f3f4f6;
        color: #374151;
      }

      &.danger:hover {
        background: #fee2e2;
        color: #b91c1c;
      }
    }

    .empty-row {
      text-align: center;
      color: #9ca3af;
      font-size: 0.8rem;
      padding: 2rem !important;
    }

    /* ─── Notification Log ─── */
    .notif-log {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 1rem;
    }

    .notif-log-title {
      font-size: 0.8125rem;
      font-weight: 700;
      color: #374151;
      margin-bottom: 0.75rem;
    }

    .notif-list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .notif-item {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      padding: 0.6rem 0.5rem;
      border-radius: 7px;
      background: #f9fafb;
      border: 1px solid #f3f4f6;
      transition: background 0.12s ease;

      &:hover {
        background: #f0fdf9;
        border-color: #a7f3d0;
      }
    }

    .notif-icon {
      width: 28px;
      height: 28px;
      background: #e8f5f2;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      color: #00796b;

      svg {
        width: 14px;
        height: 14px;
      }
    }

    .notif-content {
      flex: 1;
      min-width: 0;
    }

    .notif-name {
      font-size: 0.775rem;
      font-weight: 600;
      color: #1f2937;
    }

    .notif-meta {
      font-size: 0.7rem;
      color: #9ca3af;
      margin-top: 0.05rem;
    }

    /* ─── Calendar ─── */
    .calendar-wrap {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 1rem;
    }

    .cal-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 0;
    }

    .cal-day-header {
      text-align: center;
      font-size: 0.75rem;
      font-weight: 700;
      color: #6b7280;
      padding: 0.6rem 0.25rem;
      border-bottom: 1px solid #e5e7eb;
    }

    .cal-cell {
      min-height: 90px;
      border-right: 1px solid #f3f4f6;
      border-bottom: 1px solid #f3f4f6;
      padding: 0.4rem 0.5rem;
      cursor: pointer;
      transition: background 0.1s ease;

      &:nth-child(7n) {
        border-right: none;
      }

      &:hover:not(.empty) {
        background: #f0fdf9;
      }

      &.empty {
        background: #fafbfc;
        cursor: default;
      }

      &.today {
        background: #e8f5f2;

        .cal-date {
          background: #00796b;
          color: white;
          border-radius: 50%;
          width: 22px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
        }
      }
    }

    .cal-date {
      font-size: 0.8rem;
      font-weight: 600;
      color: #374151;
    }

    .cal-task-dots {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
      margin-top: 0.35rem;
    }

    .cal-task-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;

      &.dot-low { background: #10b981; }
      &.dot-medium { background: #f59e0b; }
      &.dot-high { background: #ef4444; }
    }

    /* ─── Calendar Day Preview ─── */
    .cal-preview-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 0.4rem;
    }

    .cal-preview-close {
      width: 28px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      border-radius: 6px;
      cursor: pointer;
      color: #9ca3af;
      transition: all 0.12s ease;
      flex-shrink: 0;

      svg { width: 14px; height: 14px; }

      &:hover { background: #fee2e2; color: #b91c1c; }
    }

    .cal-preview-count {
      font-size: 0.775rem;
      color: #6b7280;
      margin-bottom: 0.9rem;
    }

    .cal-preview-list {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
    }

    .cal-preview-item {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.6rem 0.75rem;
      border-radius: 8px;
      background: #f9fafb;
      border: 1px solid #f3f4f6;
      transition: background 0.12s ease;

      &:hover { background: #f0fdf9; border-color: #a7f3d0; }
    }

    .cal-preview-item-body {
      flex: 1;
      min-width: 0;
    }

    /* ─── People Tab ─── */
    .people-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 1rem;
    }

    .person-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      transition: box-shadow 0.15s ease, border-color 0.15s ease;

      &:hover {
        border-color: #a7f3d0;
        box-shadow: 0 4px 12px rgba(0, 121, 107, 0.08);
      }
    }

    .person-card-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .person-avatar {
      width: 44px;
      height: 44px;
      background: linear-gradient(135deg, #00796b, #0ea99b);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.875rem;
      font-weight: 700;
      color: white;
      letter-spacing: -0.02em;
    }

    .person-card-actions {
      display: flex;
      gap: 0.15rem;
    }

    .person-action-btn {
      width: 24px;
      height: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      border-radius: 5px;
      cursor: pointer;
      color: #9ca3af;
      transition: all 0.12s ease;

      svg {
        width: 13px;
        height: 13px;
      }

      &:hover {
        background: #f3f4f6;
        color: #374151;
      }

      &.danger:hover {
        background: #fee2e2;
        color: #b91c1c;
      }
    }

    .person-info {
      .person-name {
        font-size: 0.875rem;
        font-weight: 700;
        color: #1f2937;
        margin-bottom: 0.2rem;
      }

      .person-detail {
        font-size: 0.75rem;
        color: #6b7280;
        margin-top: 0.1rem;
        word-break: break-all;
      }
    }

    .add-person-card {
      border-style: dashed;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      min-height: 130px;
      background: #fafbfc;

      &:hover {
        background: #f0fdf9;
        border-color: #00796b;
      }
    }

    .add-person-icon {
      width: 36px;
      height: 36px;
      background: #e8f5f2;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #00796b;
      margin-bottom: 0.5rem;

      svg {
        width: 18px;
        height: 18px;
      }
    }

    .add-person-label {
      font-size: 0.75rem;
      color: #6b7280;
      text-align: center;
    }

    /* ─── Settings ─── */
    .settings-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 1.5rem;
      max-width: 560px;
    }

    .settings-section-title {
      font-size: 0.9375rem;
      font-weight: 700;
      color: #1f2937;
      margin-bottom: 0.2rem;
    }

    .settings-section-sub {
      font-size: 0.8rem;
      color: #6b7280;
      margin-bottom: 1.25rem;
    }

    .settings-field {
      margin-bottom: 1rem;
    }

    .settings-field-row {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .settings-label {
      display: block;
      font-size: 0.8rem;
      font-weight: 600;
      color: #374151;
      margin-bottom: 0.35rem;
    }

    .settings-row-inline {
      display: flex;
      gap: 0.5rem;
    }

    .settings-input {
      width: 100%;
      border: 1px solid #e5e7eb;
      border-radius: 7px;
      padding: 0.5rem 0.75rem;
      font-size: 0.8125rem;
      color: #374151;
      background: #fafafa;
      outline: none;
      transition: border-color 0.15s ease;

      &:focus {
        border-color: #00796b;
        background: #fff;
      }
    }

    .settings-select {
      border: 1px solid #e5e7eb;
      border-radius: 7px;
      padding: 0.5rem 0.75rem;
      font-size: 0.8125rem;
      color: #374151;
      background: #fafafa;
      outline: none;
      cursor: pointer;
      flex-shrink: 0;
    }

    .settings-save-row {
      display: flex;
      justify-content: flex-end;
      margin-top: 1.25rem;
    }

    .btn-save-settings {
      background: #00796b;
      color: white;
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      padding: 0.6rem 2rem;
      border: none;
      border-radius: 7px;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover {
        background: #00695c;
        transform: translateY(-1px);
      }
    }

    /* ─── Modals ─── */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      backdrop-filter: blur(3px);
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      animation: fadeInBd 0.15s ease;
    }

    @keyframes fadeInBd {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .modal-panel {
      background: #ffffff;
      border-radius: 14px;
      width: 100%;
      max-width: 460px;
      padding: 1.75rem;
      box-shadow: 0 20px 40px -10px rgba(0, 0, 0, 0.2);
      animation: slideUpMd 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      max-height: 90vh;
      overflow-y: auto;
    }

    @keyframes slideUpMd {
      from { opacity: 0; transform: translateY(14px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .modal-title {
      font-size: 1.1rem;
      font-weight: 800;
      color: #1f2937;
      margin-bottom: 1.25rem;
    }

    /* ─── Form ─── */
    .form-field {
      margin-bottom: 0.9rem;
    }

    .form-label {
      display: block;
      font-size: 0.8rem;
      font-weight: 600;
      color: #374151;
      margin-bottom: 0.35rem;
    }

    .form-help {
      font-size: 0.75rem;
      color: #9ca3af;
      margin-bottom: 0.5rem;
    }

    .form-input {
      width: 100%;
      border: 1px solid #e5e7eb;
      border-radius: 7px;
      padding: 0.55rem 0.75rem;
      font-size: 0.8125rem;
      color: #374151;
      background: #fafafa;
      outline: none;
      font-family: inherit;
      transition: border-color 0.15s ease;

      &:focus {
        border-color: #00796b;
        background: #fff;
        box-shadow: 0 0 0 2px rgba(0, 121, 107, 0.08);
      }

      &::placeholder {
        color: #9ca3af;
      }
    }

    .form-textarea {
      resize: vertical;
      min-height: 70px;
    }

    .form-row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
    }

    /* Priority Buttons */
    .priority-group {
      display: flex;
      gap: 0.5rem;
    }

    .priority-btn {
      flex: 1;
      padding: 0.45rem 0.5rem;
      border-radius: 7px;
      font-size: 0.775rem;
      font-weight: 700;
      border: 2px solid transparent;
      cursor: pointer;
      transition: all 0.12s ease;

      &.low {
        background: #f0fdf4;
        color: #16a34a;
        border-color: #bbf7d0;

        &.active, &:hover {
          background: #16a34a;
          color: white;
          border-color: #16a34a;
        }
      }

      &.medium {
        background: #fffbeb;
        color: #d97706;
        border-color: #fde68a;

        &.active, &:hover {
          background: #d97706;
          color: white;
          border-color: #d97706;
        }
      }

      &.high {
        background: #fef2f2;
        color: #dc2626;
        border-color: #fecaca;

        &.active, &:hover {
          background: #dc2626;
          color: white;
          border-color: #dc2626;
        }
      }
    }

    /* Toggle Switch */
    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0;
      border-bottom: 1px solid #f3f4f6;

      &:last-child {
        border-bottom: none;
      }
    }

    .toggle-label {
      font-size: 0.8125rem;
      color: #374151;
    }

    .toggle-switch {
      position: relative;
      display: inline-block;
      width: 40px;
      height: 22px;
      cursor: pointer;

      input {
        opacity: 0;
        width: 0;
        height: 0;
      }
    }

    .toggle-slider {
      position: absolute;
      inset: 0;
      background: #d1d5db;
      border-radius: 22px;
      transition: 0.2s ease;

      &::before {
        content: '';
        position: absolute;
        width: 16px;
        height: 16px;
        left: 3px;
        top: 3px;
        background: white;
        border-radius: 50%;
        transition: 0.2s ease;
        box-shadow: 0 1px 3px rgba(0,0,0,0.2);
      }
    }

    .toggle-switch input:checked + .toggle-slider {
      background: #00796b;
    }

    .toggle-switch input:checked + .toggle-slider::before {
      transform: translateX(18px);
    }

    .btn-test {
      width: 100%;
      padding: 0.55rem;
      background: #f0fdf9;
      color: #00796b;
      border: 1px solid #a7f3d0;
      border-radius: 7px;
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      margin-top: 0.5rem;
      transition: all 0.15s ease;

      &:hover {
        background: #ccfbef;
        border-color: #00796b;
      }
    }

    /* Modal Footer */
    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.65rem;
      margin-top: 1.25rem;
      padding-top: 1rem;
      border-top: 1px solid #f3f4f6;
    }

    .btn-cancel {
      padding: 0.55rem 1.1rem;
      background: transparent;
      color: #6b7280;
      border: 1px solid #e5e7eb;
      border-radius: 7px;
      font-size: 0.775rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: all 0.12s ease;

      &:hover {
        background: #f3f4f6;
        color: #374151;
      }
    }

    .btn-save {
      padding: 0.55rem 1.25rem;
      background: #00796b;
      color: white;
      border: none;
      border-radius: 7px;
      font-size: 0.775rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: all 0.15s ease;

      &:hover {
        background: #00695c;
        transform: translateY(-1px);
      }
    }
  `]
})
export class SchedulingComponent {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  /* ─── State ─── */
  activeTab = signal<ActiveTab>('schedule');
  viewMode = signal<ViewMode>('list');

  taskSearch = signal('');
  personSearch = signal('');
  listFilter = signal<'all' | 'upcoming' | 'overdue' | 'completed'>('all');

  calMonth = signal(new Date().getMonth());
  calYear = signal(new Date().getFullYear());

  showNewTask = false;
  showRegisterPerson = false;

  readonly months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  readonly years = [2024, 2025, 2026, 2027];
  readonly dayHeaders = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  /* ─── New Task Form ─── */
  newTaskForm: NewTaskForm = this.blankTaskForm();

  blankTaskForm(): NewTaskForm {
    const today = new Date();
    return {
      title: '',
      notes: '',
      date: today.toISOString().split('T')[0],
      time: '09:00',
      assignedTo: '',
      priority: 'low'
    };
  }

  /* ─── New Person Form ─── */
  newPersonForm: NewPersonForm = this.blankPersonForm();

  blankPersonForm(): NewPersonForm {
    return {
      fullName: '',
      email: '',
      phone: '',
      emailNotifications: true,
      phoneNotifications: true
    };
  }

  /* ─── Settings ─── */
  settings = {
    defaultLeadTime: 0,
    leadTimeUnit: 'minutes before',
    defaultPriority: 'low' as TaskPriority
  };

  /* ─── Data ─── */
  private _tasks = signal<ScheduleTask[]>([
    { id: '1', title: 'Follow up Meeting', date: 'Sep 09, 2026', time: '10:00 AM', location: 'Juan Dela Cruz · Conference Room', status: 'completed', priority: 'low', assignedTo: 'Juan Dela Cruz' },
    { id: '2', title: 'Follow up Meeting', date: 'Sep 09, 2026', time: '10:00 AM', location: 'Juan Dela Cruz · Conference Room', status: 'past-due', priority: 'medium', assignedTo: 'Juan Dela Cruz' },
    { id: '3', title: 'Follow up Meeting', date: 'Sep 09, 2026', time: '10:00 AM', location: 'Juan Dela Cruz · Conference Room', status: 'overdue', priority: 'high', assignedTo: 'Juan Dela Cruz' },
    { id: '4', title: 'Follow up Meeting', date: 'Sep 09, 2026', time: '10:00 AM', location: 'Juan Dela Cruz · Conference Room', status: 'upcoming', priority: 'low', assignedTo: 'Juan Dela Cruz' }
  ]);

  private _people = signal<Person[]>([
    { id: '1', name: 'Juan Dela Cruz', email: 'JD12345@gmail.com', phone: '09 12345 780', initials: 'JD', emailNotifications: true, phoneNotifications: true },
    { id: '2', name: 'Juan Dela Cruz', email: 'JD12345@gmail.com', phone: '09 12345 780', initials: 'JD', emailNotifications: true, phoneNotifications: false },
    { id: '3', name: 'Juan Dela Cruz', email: 'JD12345@gmail.com', phone: '09 12345 780', initials: 'JD', emailNotifications: false, phoneNotifications: true }
  ]);

  people = this._people.asReadonly();

  readonly notifLog = [
    { title: 'Follow-up Meeting', person: 'Juan Dela Cruz', datetime: '09/09/2025 10:00 AM' },
    { title: 'Follow-up Meeting', person: 'Juan Dela Cruz', datetime: '09/09/2025 10:00 AM' },
    { title: 'Follow-up Meeting', person: 'Juan Dela Cruz', datetime: '09/09/2025 10:00 AM' }
  ];

  /* ─── Computed ─── */
  filteredTasks = computed(() => {
    let tasks = this._tasks();
    const q = this.taskSearch().trim().toLowerCase();
    if (q) {
      tasks = tasks.filter(t => t.title.toLowerCase().includes(q) || t.location.toLowerCase().includes(q));
    }
    const filter = this.listFilter();
    if (filter !== 'all') {
      tasks = tasks.filter(t => t.status === filter);
    }
    return tasks;
  });

  filteredPeople = computed(() => {
    const people = this._people();
    const q = this.personSearch().trim().toLowerCase();
    if (!q) return people;
    return people.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.email.toLowerCase().includes(q) ||
      p.phone.includes(q)
    );
  });

  calendarCells = computed(() => {
    const year = this.calYear();
    const month = this.calMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();

    const cells: { day: number | null; isToday: boolean; hasTasks: boolean; tasks: ScheduleTask[] }[] = [];

    // Leading empty cells
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, isToday: false, hasTasks: false, tasks: [] });
    }

    // Day cells
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === d;
      // Check for tasks on this day (simplified matching)
      const dayTasks = this._tasks().filter(t => {
        const taskDate = new Date(t.date);
        return taskDate.getFullYear() === year && taskDate.getMonth() === month && taskDate.getDate() === d;
      });
      cells.push({ day: d, isToday, hasTasks: dayTasks.length > 0, tasks: dayTasks });
    }

    return cells;
  });

  /* ─── Methods ─── */
  setTab(tab: ActiveTab): void {
    this.activeTab.set(tab);
  }

  setView(v: ViewMode): void {
    this.viewMode.set(v);
  }

  getStatusLabel(status: TaskStatus): string {
    const map: Record<TaskStatus, string> = {
      completed: 'Completed',
      'past-due': 'Past Due',
      overdue: 'Overdue',
      upcoming: 'Upcoming'
    };
    return map[status];
  }

  /* Task Actions */
  openNewTask(): void {
    this.newTaskForm = this.blankTaskForm();
    this.showNewTask = true;
  }

  closeNewTask(event: MouseEvent | null): void {
    if (event && (event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.showNewTask = false;
    } else if (!event) {
      this.showNewTask = false;
    }
  }

  saveTask(): void {
    if (!this.newTaskForm.title.trim()) return;
    const task: ScheduleTask = {
      id: Date.now().toString(),
      title: this.newTaskForm.title,
      date: this.newTaskForm.date ? new Date(this.newTaskForm.date).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '',
      time: this.newTaskForm.time,
      location: this.newTaskForm.assignedTo || 'Unassigned',
      status: 'upcoming',
      priority: this.newTaskForm.priority,
      assignedTo: this.newTaskForm.assignedTo,
      notes: this.newTaskForm.notes
    };
    this._tasks.update(t => [task, ...t]);
    this.showNewTask = false;
  }

  editTask(task: ScheduleTask): void {
    this.newTaskForm = {
      title: task.title,
      notes: task.notes || '',
      date: '',
      time: task.time,
      assignedTo: task.assignedTo,
      priority: task.priority
    };
    this.showNewTask = true;
  }

  deleteTask(task: ScheduleTask): void {
    this._tasks.update(ts => ts.filter(t => t.id !== task.id));
  }

  markComplete(task: ScheduleTask): void {
    // Only mark as complete – do NOT remove the task from the list
    this._tasks.update(ts => ts.map(t => t.id === task.id ? { ...t, status: 'completed' as TaskStatus } : t));
  }

  /* ─── Calendar Day Preview ─── */
  showCalDayPreview = false;
  calPreviewTasks: ScheduleTask[] = [];
  calPreviewLabel = '';

  openCalDayPreview(cell: { day: number | null; isToday: boolean; hasTasks: boolean; tasks: ScheduleTask[] }): void {
    if (!cell.day || !cell.hasTasks) return;
    this.calPreviewTasks = cell.tasks;
    this.calPreviewLabel = `${this.months[this.calMonth()]} ${cell.day}, ${this.calYear()}`;
    this.showCalDayPreview = true;
  }

  closeCalDayPreview(event: MouseEvent | null): void {
    if (event && (event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.showCalDayPreview = false;
    } else if (!event) {
      this.showCalDayPreview = false;
    }
  }

  /* People Actions */
  openRegisterPerson(): void {
    this.newPersonForm = this.blankPersonForm();
    this.showRegisterPerson = true;
  }

  closeRegisterPerson(event: MouseEvent | null): void {
    if (event && (event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.showRegisterPerson = false;
    } else if (!event) {
      this.showRegisterPerson = false;
    }
  }

  savePerson(): void {
    if (!this.newPersonForm.fullName.trim()) return;
    const parts = this.newPersonForm.fullName.trim().split(' ');
    const initials = parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : this.newPersonForm.fullName.slice(0, 2).toUpperCase();

    const person: Person = {
      id: Date.now().toString(),
      name: this.newPersonForm.fullName,
      email: this.newPersonForm.email,
      phone: this.newPersonForm.phone,
      initials,
      emailNotifications: this.newPersonForm.emailNotifications,
      phoneNotifications: this.newPersonForm.phoneNotifications
    };
    this._people.update(p => [...p, person]);
    this.showRegisterPerson = false;
  }

  editPerson(person: Person): void {
    this.newPersonForm = {
      fullName: person.name,
      email: person.email,
      phone: person.phone,
      emailNotifications: person.emailNotifications,
      phoneNotifications: person.phoneNotifications
    };
    this.showRegisterPerson = true;
  }

  removePerson(person: Person): void {
    this._people.update(p => p.filter(pr => pr.id !== person.id));
  }

  testNotifications(): void {
    // Test notification delivery
    alert('Test notification sent!');
  }

  /* Settings */
  saveSettings(): void {
    // Save settings logic
  }

  logout(): void {
    this.authService.logout().subscribe();
  }

  goToPortal(): void {
    this.router.navigate(['/portal']);
  }
}
