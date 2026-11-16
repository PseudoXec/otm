import { Component, DestroyRef, inject, signal, computed, effect } from '@angular/core';
import { StackTableDirective } from '../shared/table/stack-table.directive';
import { CommonModule } from '@angular/common';
import { SelectEnhanceDirective } from '../shared/select/select-enhance.directive';
import { DateTimeEnhanceDirective } from '../shared/datetime/datetime-enhance.directive';
import { SidebarComponent, NavItem } from '../shared/sidebar/sidebar.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SectionUrlService } from '../../services/section-url.service';
import { DialogDirective } from '../shared/a11y/dialog.directive';
import { AccountBarComponent } from '../shared/account-bar/account-bar.component';
import { BreadcrumbsComponent, Crumb } from '../shared/breadcrumbs/breadcrumbs.component';
import { AuthService } from '../../services/auth.service';
import { EmptyStateComponent } from '../shared/feedback/empty-state.component';
import { ToastService } from '../../services/toast.service';
import { ConfirmService } from '../../services/confirm.service';
import { SectionTransitionService } from '../../motion/section-transition.service';

/* ─── Models ─── */
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'completed' | 'overdue' | 'upcoming';
export type ActiveTab = 'schedule' | 'events' | 'people' | 'settings';
export type ViewMode = 'list' | 'calendar';

export type NotifEvent =
  | 'created'
  | 'updated'
  | 'rescheduled'
  | 'cancelled'
  | 'reminder'    // fired N mins/hours/days before
  | 'test';

export interface NotifLogEntry {
  id: string;             // uid() — needed to track dedup
  taskId?: string;        // which task this is about
  title: string;          // task title or "Test notification"
  person: string;         // assigned person name
  datetime: string;       // human-readable timestamp
  event: NotifEvent;
  // Only for 'reminder' entries:
  smsSent?: boolean;
  emailSent?: boolean;
  reminderLabel?: string;
}

/** What is kept for each task. Status is NOT stored: it is worked out from the date, time and `done`. */
export interface StoredTask {
  id: string;
  title: string;
  notes: string;
  dateIso: string;
  time: string;
  assignedToId: string;
  priority: TaskPriority;
  done: boolean;
}

/** A task as shown on screen (derived from StoredTask). */
export interface ScheduleTask {
  id: string;
  title: string;
  notes: string;
  dateIso: string;
  date: string;
  time: string;
  timeLabel: string;
  dueAt: number;
  status: TaskStatus;
  priority: TaskPriority;
  assignedToId: string;
  assignedTo: string;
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
  assignedToId: string;
  priority: TaskPriority;
}

export interface NewPersonForm {
  fullName: string;
  email: string;
  phone: string;
  emailNotifications: boolean;
  phoneNotifications: boolean;
}

/** An event as the mobile app shows it: `headerTitle`, `description` and `date` (the event-details modal fields). */
export interface EventRecord {
  id: string;
  headerTitle: string;
  description: string;
  /** yyyy-mm-dd */
  date: string;
  /** Color tag (one of EVENT_COLORS), used to tell events apart on the dashboard. */
  color: EventColor;
}

export interface NewEventForm {
  headerTitle: string;
  description: string;
  date: string;
  color: EventColor;
}

export type EventColor = 'teal' | 'blue' | 'purple' | 'amber' | 'rose' | 'slate';
export const EVENT_COLORS: readonly { id: EventColor; label: string }[] = [
  { id: 'teal', label: 'Teal' },
  { id: 'blue', label: 'Blue' },
  { id: 'purple', label: 'Purple' },
  { id: 'amber', label: 'Amber' },
  { id: 'rose', label: 'Rose' },
  { id: 'slate', label: 'Slate' }
];

export type EventStatus = 'today' | 'upcoming' | 'past';
export type EventFilter = 'all' | EventStatus;

/** Events that share one date, as listed on screen (the app's `calendar` is grouped the same way). */
export interface EventGroup {
  dateIso: string;
  label: string;
  status: EventStatus;
  events: EventRecord[];
}

/* ─── Component ─── */
/** Sidebar order: decides whether a tab rises from below or drops from above */
const TAB_ORDER: readonly ActiveTab[] = ['schedule', 'events', 'people', 'settings'];

@Component({
  selector: 'app-scheduling',
  standalone: true,
  imports: [AccountBarComponent, StackTableDirective, DateTimeEnhanceDirective, SelectEnhanceDirective, SidebarComponent, BreadcrumbsComponent, DialogDirective, EmptyStateComponent, CommonModule, FormsModule],
  template: `
    <div class="sched-shell">

      <!-- ══ Left Sidebar ══ -->
      <app-sidebar [items]="navItems" eyebrow="Scheduling" [activeSection]="activeTab()" (sectionChanged)="setTab($event)"></app-sidebar>

      <!-- ══ Main Content ══ -->
      <main class="sched-main" id="main-content" tabindex="-1">
        <app-breadcrumbs style="margin-bottom: 1.25rem" [items]="crumbs()"></app-breadcrumbs>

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
            <app-account-bar></app-account-bar>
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
                    <th scope="col">Task</th>
                    <th scope="col">Date</th>
                    <th scope="col">Time</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  <tr *ngFor="let task of filteredTasks()" class="task-row">
                    <td class="task-title-cell">
                      <div class="task-cell-inner">
                        <div class="task-dot" [class]="'dot-' + task.priority"></div>
                        <div>
                          <div class="task-name">{{ task.title }}</div>
                          <div class="task-sub">{{ task.assignedTo }}</div>
                        </div>
                      </div>
                    </td>
                    <td class="task-date">{{ task.date }}</td>
                    <td class="task-time">{{ task.timeLabel }}</td>
                    <td>
                      <span class="status-badge" [class]="'status-' + task.status">
                        {{ getStatusLabel(task.status) }}
                      </span>
                    </td>
                    <td class="actions-cell">

                      <button class="action-btn" title="Edit" (click)="editTask(task)" aria-label="Edit">
                        <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                      </button>
                      <button class="action-btn" [title]="task.status === 'completed' ? 'Reopen' : 'Mark Complete'" (click)="toggleComplete(task)">
                        <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>
                      </button>
                      <button class="action-btn danger" title="Delete" (click)="deleteTask(task)" aria-label="Delete">
                        <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
                      </button>
                    </td>
                  </tr>
                  <tr *ngIf="filteredTasks().length === 0">
                    <td colspan="5">
                      <app-empty-state *ngIf="listFilter() === 'all'" icon="calendar" title="No tasks yet" description="Add a task and assign it to someone to start scheduling reminders.">
                        <button class="btn-new-task" (click)="openNewTask()">+ New Task</button>
                      </app-empty-state>
                      <app-empty-state *ngIf="listFilter() !== 'all'" icon="search" title="No {{ listFilter() }} tasks" description="Nothing matches this filter right now.">
                        <button class="filter-chip" (click)="listFilter.set('all')">Show all tasks</button>
                      </app-empty-state>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- Notification Log -->
            <div class="notif-log">
              <h3 class="notif-log-title">Notification log</h3>
              <div class="notif-list">
                <app-empty-state *ngIf="notifLog().length === 0" icon="list" title="No notifications yet" description="Reminders and changes are logged here." [compact]="true"></app-empty-state>
                <div class="notif-item" *ngFor="let n of notifLog()">
                  <div [class]="'notif-icon ' + n.event">
                    <svg *ngIf="n.event === 'updated'" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/>
                    </svg>
                    <svg *ngIf="n.event === 'rescheduled'" viewBox="0 0 20 20" fill="currentColor">
                      <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clip-rule="evenodd"/>
                    </svg>
                    <svg *ngIf="n.event === 'cancelled'" viewBox="0 0 20 20" fill="currentColor">
                      <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
                    </svg>
                    <svg *ngIf="n.event === 'created' || n.event === 'reminder' || n.event === 'test' || !n.event" viewBox="0 0 20 20" fill="currentColor">
                      <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z"/>
                    </svg>
                  </div>
                  <div class="notif-content">
                    <div class="notif-name" [ngSwitch]="n.event">
                      <span *ngSwitchCase="'created'">{{ n.title }} — Scheduled</span>
                      <span *ngSwitchCase="'updated'">{{ n.title }} — Updated</span>
                      <span *ngSwitchCase="'rescheduled'">{{ n.title }} — Meeting Rescheduled</span>
                      <span *ngSwitchCase="'cancelled'">{{ n.title }} — Event Cancelled</span>
                      <span *ngSwitchCase="'reminder'">{{ n.title }} — Event starting within {{ n.reminderLabel }}</span>
                      <span *ngSwitchCase="'test'">Test notification</span>
                      <span *ngSwitchDefault>{{ n.title }}</span>
                    </div>
                    <div class="notif-meta">{{ n.person }}</div>
                    <div class="notif-meta">{{ n.datetime }}</div>
                    <div class="notif-badges" *ngIf="n.event === 'reminder'">
                      <span class="notif-badge sms"   *ngIf="n.smsSent">SMS Sent</span>
                      <span class="notif-badge email" *ngIf="n.emailSent">Email Sent</span>
                      <span class="notif-badge none"  *ngIf="!n.smsSent && !n.emailSent">No delivery (no channels set)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ── CALENDAR VIEW ── -->
          <div class="calendar-wrap" *ngIf="viewMode() === 'calendar'">
            <div class="cal-grid">
              <div class="cal-day-header" *ngFor="let d of dayHeaders" [attr.title]="d"><span class="d-full">{{ d }}</span><span class="d-short">{{ d.slice(0, 3) }}</span></div>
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

        <!-- ─── Events Tab ─── -->
        <ng-container *ngIf="activeTab() === 'events'">
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Events</h1>
              <p class="page-subtitle">Create the events shown on the calendar and in the event details of the app.</p>
            </div>
            <button class="btn-new-task" (click)="openNewEvent()" id="new-event-btn">
              <svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon"><path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd"/></svg>
              New Event
            </button>
            <app-account-bar></app-account-bar>
          </div>

          <!-- Happening now / Up next -->
          <div class="event-highlights">
            <section class="event-hl" aria-labelledby="event-now-title">
              <h2 class="event-hl-title" id="event-now-title"><span class="event-live-dot" aria-hidden="true"></span>Happening now</h2>
              <button type="button" class="event-hl-item" [class]="'event-hl-item ev-' + e.color" *ngFor="let e of currentEvents()" (click)="editEvent(e)">
                <span class="event-hl-name"><span class="ev-dot" aria-hidden="true"></span>{{ e.headerTitle }}</span>
                <span class="event-hl-meta">Today</span>
              </button>
              <p class="event-hl-empty" *ngIf="currentEvents().length === 0">No event today.</p>
            </section>
            <section class="event-hl" aria-labelledby="event-next-title">
              <h2 class="event-hl-title" id="event-next-title">Up next</h2>
              <button type="button" class="event-hl-item" [class]="'event-hl-item ev-' + e.color" *ngFor="let e of upcomingEvents()" (click)="editEvent(e)">
                <span class="event-hl-name"><span class="ev-dot" aria-hidden="true"></span>{{ e.headerTitle }}</span>
                <span class="event-hl-meta">{{ eventDateShort(e.date) }}</span>
              </button>
              <p class="event-hl-empty" *ngIf="upcomingEvents().length === 0">No upcoming events.</p>
            </section>
          </div>

          <div class="filter-bar">
            <div class="search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon"><path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd"/></svg>
              <input type="text" placeholder="Search events..." [ngModel]="eventSearch()" (ngModelChange)="eventSearch.set($event)" class="search-input" id="event-search"/>
            </div>
            <div class="filter-controls">
              <ng-container *ngIf="eventView() === 'calendar'">
                <select class="filter-select" [ngModel]="calMonth()" (ngModelChange)="calMonth.set(+$event)" id="event-cal-month">
                  <option *ngFor="let m of months; let i = index" [value]="i">{{ m }}</option>
                </select>
                <select class="filter-select" [ngModel]="calYear()" (ngModelChange)="calYear.set(+$event)" id="event-cal-year">
                  <option *ngFor="let y of years" [value]="y">{{ y }}</option>
                </select>
                <button class="filter-chip" (click)="eventCalToday()">Today</button>
              </ng-container>
              <ng-container *ngIf="eventView() === 'list'">
                <button class="filter-chip" [class.active-chip]="eventFilter() === 'all'" (click)="eventFilter.set('all')">All</button>
                <button class="filter-chip" [class.active-chip]="eventFilter() === 'today'" (click)="eventFilter.set('today')">Today</button>
                <button class="filter-chip" [class.active-chip]="eventFilter() === 'upcoming'" (click)="eventFilter.set('upcoming')">Upcoming</button>
                <button class="filter-chip" [class.active-chip]="eventFilter() === 'past'" (click)="eventFilter.set('past')">Past</button>
              </ng-container>
            </div>
            <div class="view-toggle">
              <button class="view-btn" [class.active]="eventView() === 'list'" (click)="eventView.set('list')" id="event-view-list">List View</button>
              <button class="view-btn" [class.active]="eventView() === 'calendar'" (click)="eventView.set('calendar')" id="event-view-calendar">Calendar View</button>
            </div>
          </div>

          <!-- Events grouped by date -->
          <div class="event-groups" *ngIf="eventView() === 'list'">
            <section class="event-group" *ngFor="let g of eventGroups()">
              <header class="event-group-head">
                <h3 class="event-group-date">{{ g.label }}</h3>
                <span class="status-badge" [class]="'status-' + g.status">{{ eventStatusLabel(g.status) }}</span>
              </header>
              <div class="task-table-wrap">
                <div class="event-row" [class]="'event-row ev-' + e.color" *ngFor="let e of g.events">
                  <div class="event-row-main">
                    <div class="event-row-title">{{ e.headerTitle }}</div>
                    <p class="event-row-desc" *ngIf="e.description">{{ e.description }}</p>
                  </div>
                  <div class="actions-cell">
                    <button class="action-btn" title="Edit" (click)="editEvent(e)" aria-label="Edit">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                    </button>
                    <button class="action-btn danger" title="Delete" (click)="deleteEvent(e)" aria-label="Delete">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <app-empty-state *ngIf="events().length === 0" icon="calendar" title="No events yet" description="Create an event and it will show up on the calendar in the app.">
              <button class="btn-new-task" (click)="openNewEvent()">+ New Event</button>
            </app-empty-state>
            <app-empty-state *ngIf="events().length > 0 && eventGroups().length === 0" icon="search" title="No events found" description="Nothing matches this search or filter right now.">
              <button class="filter-chip" (click)="eventSearch.set(''); eventFilter.set('all')">Show all events</button>
            </app-empty-state>
          </div>

          <!-- Calendar view -->
          <div class="calendar-wrap" *ngIf="eventView() === 'calendar'">
            <div class="cal-grid">
              <div class="cal-day-header" *ngFor="let d of dayHeaders" [attr.title]="d"><span class="d-full">{{ d }}</span><span class="d-short">{{ d.slice(0, 3) }}</span></div>
              <div
                class="cal-cell"
                *ngFor="let cell of eventCalendarCells()"
                [class.empty]="!cell.day"
                [class.today]="cell.isToday"
                [attr.role]="cell.day ? 'button' : null"
                [attr.tabindex]="cell.day ? 0 : null"
                [attr.aria-label]="cell.day ? months[calMonth()] + ' ' + cell.day + ', ' + cell.events.length + (cell.events.length === 1 ? ' event' : ' events') : null"
                (click)="openEventCell(cell)"
                (keydown.enter)="openEventCell(cell)"
              >
                <span class="cal-date" *ngIf="cell.day">{{ cell.day }}</span>
                <span class="cal-event-chip" [class]="'cal-event-chip ev-' + e.color" *ngFor="let e of cell.events.slice(0, 2)">{{ e.headerTitle }}</span>
                <span class="cal-event-more" *ngIf="cell.events.length > 2">+{{ cell.events.length - 2 }} more</span>
                <div class="cal-task-dots cal-event-dots" *ngIf="cell.events.length">
                  <span class="cal-task-dot" [class]="'cal-task-dot ev-' + e.color" *ngFor="let e of cell.events" [title]="e.headerTitle"></span>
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
            <app-account-bar></app-account-bar>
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
                  <button class="person-action-btn" title="Edit" (click)="editPerson(p)" aria-label="Edit">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                  </button>

                  <button class="person-action-btn danger" title="Remove" (click)="removePerson(p)" aria-label="Remove">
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
            <div class="person-card add-person-card" role="button" tabindex="0" (click)="openRegisterPerson()" (keydown.enter)="openRegisterPerson()" (keydown.space)="$event.preventDefault(); openRegisterPerson()">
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
            <app-account-bar></app-account-bar>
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
              <button class="btn-save-settings" (click)="saveSettings()">Save</button>
            </div>
          </div>
        </ng-container>
      </main>
    </div>

    <!-- ══════════════════════════════════════
         EVENT DAY PREVIEW MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="eventDayIso()" (click)="closeEventDay($event)">
      <div class="modal-panel" id="event-day-modal" appDialog (dialogClose)="closeEventDay(null)">
        <div class="cal-preview-header">
          <h2 class="modal-title" style="margin-bottom:0">{{ eventDayLabel() }}</h2>
          <button class="cal-preview-close" (click)="closeEventDay(null)" title="Close" aria-label="Close">
            <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L10 8.586 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
          </button>
        </div>
        <p class="cal-preview-count">{{ eventDayList().length }} event{{ eventDayList().length !== 1 ? 's' : '' }}</p>
        <div class="cal-preview-list">
          <div class="event-row" [class]="'event-row ev-' + e.color" *ngFor="let e of eventDayList()">
            <div class="event-row-main">
              <div class="event-row-title">{{ e.headerTitle }}</div>
              <p class="event-row-desc" *ngIf="e.description">{{ e.description }}</p>
            </div>
            <div class="actions-cell">
              <button class="action-btn" title="Edit" (click)="editEventFromDay(e)" aria-label="Edit">
                <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
              </button>
              <button class="action-btn danger" title="Delete" (click)="deleteEvent(e)" aria-label="Delete">
                <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
              </button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-save" (click)="addEventOnDay()" id="add-event-day-btn">ADD EVENT</button>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════
         EVENT MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="showEventModal" (click)="closeEventModal($event)">
      <div class="modal-panel" id="event-modal" appDialog (dialogClose)="closeEventModal(null)">
        <h2 class="modal-title">{{ editingEventId ? 'Edit Event' : 'New Event' }}</h2>

        <div class="form-field">
          <label class="form-label" for="event-title-input">Event title</label>
          <input type="text" id="event-title-input" class="form-input" maxlength="100" placeholder="e.g. Scholars Orientation" [(ngModel)]="eventForm.headerTitle"/>
        </div>

        <div class="form-field">
          <label class="form-label" for="event-date-input">Date</label>
          <input type="date" id="event-date-input" class="form-input" [(ngModel)]="eventForm.date"/>
        </div>

        <div class="form-field">
          <label class="form-label" for="event-desc-input">Description</label>
          <textarea id="event-desc-input" class="form-input form-textarea" maxlength="500" placeholder="What is this event about?" [(ngModel)]="eventForm.description"></textarea>
        </div>

        <div class="form-field">
          <span class="form-label" id="event-color-label">Color tag</span>
          <div class="color-swatches" role="radiogroup" aria-labelledby="event-color-label">
            <button
              type="button"
              *ngFor="let c of eventColors"
              class="color-swatch"
              [class]="'color-swatch ev-' + c.id"
              [class.selected]="eventForm.color === c.id"
              role="radio"
              [attr.aria-checked]="eventForm.color === c.id"
              [attr.aria-label]="c.label"
              [title]="c.label"
              (click)="eventForm.color = c.id"
            ></button>
          </div>
        </div>

        <p class="form-error" *ngIf="eventFormError">{{ eventFormError }}</p>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeEventModal(null)" id="cancel-event-btn">CANCEL</button>
          <button class="btn-save" (click)="saveEvent()" id="save-event-btn">{{ editingEventId ? 'SAVE CHANGES' : 'SAVE EVENT' }}</button>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════
         NEW TASK MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="showNewTask" (click)="closeNewTask($event)">
      <div class="modal-panel" id="new-task-modal" appDialog (dialogClose)="closeNewTask(null)">
        <h2 class="modal-title">{{ editingTaskId ? 'Edit Task' : 'New Task' }}</h2>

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
          <select id="task-assign-input" class="form-input" [(ngModel)]="newTaskForm.assignedToId">
            <option value="">Select person...</option>
            <option *ngFor="let p of people()" [value]="p.id">{{ p.name }}</option>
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

        <p class="form-error" *ngIf="formError">{{ formError }}</p>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeNewTask(null)" id="cancel-task-btn">CANCEL</button>
          <button class="btn-save" (click)="saveTask()" id="save-task-btn">{{ editingTaskId ? 'SAVE CHANGES' : 'SAVE TASK' }}</button>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════
         REGISTER PERSON MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="showRegisterPerson" (click)="closeRegisterPerson($event)">
      <div class="modal-panel" id="register-person-modal" appDialog (dialogClose)="closeRegisterPerson(null)">
        <h2 class="modal-title">{{ editingPersonId ? 'Edit Person' : 'Register Person' }}</h2>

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

        <p class="form-error" *ngIf="formError">{{ formError }}</p>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeRegisterPerson(null)" id="cancel-person-btn">CANCEL</button>
          <button class="btn-save" (click)="savePerson()" id="register-person-btn">{{ editingPersonId ? 'SAVE CHANGES' : 'REGISTER' }}</button>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════
         CALENDAR DAY PREVIEW MODAL
    ══════════════════════════════════════ -->
    <div class="modal-backdrop" *ngIf="showCalDayPreview" (click)="closeCalDayPreview($event)">
      <div class="modal-panel" id="cal-day-preview-modal" appDialog (dialogClose)="closeCalDayPreview(null)">
        <div class="cal-preview-header">
          <h2 class="modal-title" style="margin-bottom:0">{{ calPreviewLabel }}</h2>
          <button class="cal-preview-close" (click)="closeCalDayPreview(null)" title="Close" aria-label="Close">
            <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
          </button>
        </div>
        <p class="cal-preview-count">{{ calPreviewTasks.length }} task{{ calPreviewTasks.length !== 1 ? 's' : '' }} scheduled</p>
        <div class="cal-preview-list">
          <div class="cal-preview-item" *ngFor="let t of calPreviewTasks">
            <div class="task-dot" [class]="'dot-' + t.priority" style="flex-shrink:0"></div>
            <div class="cal-preview-item-body">
              <div class="task-name">{{ t.title }}</div>
              <div class="task-sub">{{ t.timeLabel }} · {{ t.assignedTo }}</div>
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
      height: 100vh;
      height: 100dvh;
      max-height: 100vh;
      max-height: 100dvh;
      overflow: hidden;
      background: var(--bg-page-brand);
      font-family: var(--font-family);
    }

    /* ─── Sidebar ─── */
    /* ─── Main ─── */
.sched-main {
      flex: 1;
      min-width: 0;
      height: 100%;
      box-sizing: border-box;
      padding: var(--space-4xl) 2.25rem;
      overflow-y: auto;
    }

    .form-error { margin: 0 0 var(--space-md); color: var(--color-danger-dark); font-size: var(--font-size-sm); font-weight: 600; }
    .notif-empty { padding: var(--space-md) 0; color: var(--text-muted); font-size: var(--font-size-sm); }
    .d-short { display: none; }
    @media (max-width: 720px) {
      .sched-main { padding-inline: var(--space-xl); padding-top: var(--space-2xl); }
      .page-header { align-items: center; }
      .page-title { font-size: var(--font-size-3xl); }
      .filter-bar { padding: var(--space-md); gap: var(--space-md); }
      .search-box { flex: 1 1 100%; min-width: 0; }
      .filter-controls { flex: 1 1 100%; flex-wrap: wrap; min-width: 0; }
      .filter-controls .filter-select { flex: 1 1 8rem; min-width: 0; min-height: 2.5rem; }
      .filter-chip { min-height: 2.25rem; }
      .view-toggle { flex: 1 1 100%; }
      .view-btn { flex: 1; min-height: 2.5rem; }
      .calendar-wrap { padding: var(--space-sm); }
      .d-full { display: none; }
      .d-short { display: inline; }
      .cal-day-header { font-size: var(--font-size-2xs); padding: var(--space-sm) 0; }
      .cal-cell { min-height: 56px; padding: var(--space-2xs); }
      .cal-task-dots { gap: 2px; }
      .settings-card { padding: var(--space-xl); max-width: none; }
      .settings-save-row .btn-save-settings { width: 100%; min-height: 2.75rem; }
      .sched-shell { flex-direction: column; height: auto; max-height: none; overflow: visible; min-height: 100vh; }
      .sched-main { height: auto; overflow-y: visible; padding-bottom: calc(5.75rem + env(safe-area-inset-bottom, 0px)); }
    }

    /* ─── Page Header ─── */
    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: var(--space-2xl);
      gap: var(--space-lg);
    }

    .page-title {
      font-size: var(--heading-page-size);
      font-weight: var(--heading-page-weight);
      color: var(--color-primary);
      letter-spacing: -0.01em;
      line-height: var(--line-height-tight);
    }

    .page-subtitle {
      font-size: var(--font-size-base);
      color: var(--text-slate-muted);
      font-style: italic;
      margin-top: var(--space-2xs);
    }

    .btn-new-task {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      background: var(--color-primary);
      color: var(--text-white);
      font-size: var(--font-size-sm);
      font-weight: 700;
      padding: 0.6rem 1.1rem;
      border-radius: var(--radius-md);
      border: none;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: var(--transition-ui);
      box-shadow: 0 2px 6px rgba(0, 121, 107, 0.3);

      &:hover {
        background: var(--color-primary-deeper);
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
      gap: var(--space-md);
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: 0.6rem 0.85rem;
      margin-bottom: var(--space-lg);
      flex-wrap: wrap;
    }

    .search-box {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      flex: 1;
      min-width: 160px;
    }

    .search-icon {
      width: 15px;
      height: 15px;
      color: var(--text-light);
      flex-shrink: 0;
    }

    .search-input {
      border: none;
      outline: none;
      font-size: var(--font-size-sm);
      color: var(--text-dark);
      background: transparent;
      width: 100%;

      &::placeholder {
        color: var(--text-light);
      }
    }

    .filter-controls {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
    }

    .filter-select {
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm);
      font-size: var(--font-size-label);
      padding: 0.3rem 0.6rem;
      color: var(--text-dark);
      background: var(--bg-subtle-gray);
      cursor: pointer;
      outline: none;
    }

    .filter-chip {
      font-size: var(--font-size-xs);
      font-weight: 600;
      padding: 0.3rem var(--space-md);
      border-radius: var(--radius-5xl);
      border: 1px solid var(--border-color);
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
      transition: var(--transition-ui);

      &.active-chip {
        background: var(--color-primary);
        color: white;
        border-color: var(--color-primary);
      }

      &:hover:not(.active-chip) {
        border-color: var(--text-light);
        color: var(--text-dark);
      }
    }

    .view-toggle {
      display: flex;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-base);
      overflow: hidden;
      flex-shrink: 0;
    }

    .view-btn {
      font-size: var(--font-size-label-sm);
      font-weight: 600;
      padding: var(--space-xs) 0.85rem;
      color: var(--text-muted);
      background: transparent;
      border: none;
      cursor: pointer;
      transition: var(--transition-ui);
      white-space: nowrap;

      &.active {
        background: var(--color-primary);
        color: white;
      }

      &:hover:not(.active) {
        background: var(--bg-gray);
      }
    }

    /* ─── List View Grid ─── */
    .list-view-grid {
      display: grid;
      grid-template-columns: 1fr 280px;
      gap: var(--space-lg);
      align-items: start;

      @media (max-width: 1100px) {
        grid-template-columns: 1fr;
      }
    }

    /* ─── Task Table ─── */
    .task-table-wrap {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      overflow: hidden;
    }

    .task-table {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--font-size-sm);

      th {
        padding: var(--space-md) var(--space-lg);
        font-size: var(--font-size-label-sm);
        font-weight: 700;
        color: var(--text-muted);
        background: var(--bg-alt);
        border-bottom: 1px solid var(--border-color);
        text-align: left;
        white-space: nowrap;
      }

      td {
        padding: var(--space-md) var(--space-lg);
        border-bottom: 1px solid var(--bg-gray);
        vertical-align: middle;
        color: var(--text-dark);
      }

      tbody tr:last-child td {
        border-bottom: none;
      }

      tbody tr:hover {
        background: var(--bg-header);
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
      border-radius: var(--radius-circle);
      flex-shrink: 0;

      &.dot-low { background: var(--color-emerald); }
      &.dot-medium { background: var(--status-warning); }
      &.dot-high { background: var(--color-danger-light); }
    }

    .task-name {
      font-weight: 600;
      font-size: var(--font-size-sm);
      color: var(--text-main);
    }

    .task-sub {
      font-size: var(--font-size-caption);
      color: var(--text-light);
      margin-top: 0.1rem;
    }

    .task-date, .task-time {
      font-size: var(--font-size-label-sm);
      color: var(--text-dark);
      white-space: nowrap;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.2rem 0.6rem;
      border-radius: var(--radius-5xl);
      font-size: var(--font-size-mini);
      font-weight: 700;
      white-space: nowrap;

      &.status-completed {
        background: var(--color-success-pale);
        color: var(--color-success-deep);
      }
      &.status-past-due {
        background: var(--status-pending-bg);
        color: var(--status-pending-text);
      }
      &.status-overdue {
        background: var(--color-danger-bg);
        color: var(--status-rejected-text);
      }
      &.status-upcoming {
        background: var(--color-info-pale);
        color: var(--color-info-deep);
      }
    }

    .actions-cell {
      display: flex;
      align-items: center;
      gap: var(--space-2xs);
    }

    .action-btn {
      width: 28px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      border-radius: var(--radius-sm);
      cursor: pointer;
      color: var(--text-light);
      transition: var(--transition-ui);

      svg {
        width: 14px;
        height: 14px;
      }

      &:hover {
        background: var(--bg-gray);
        color: var(--text-dark);
      }

      &.danger:hover {
        background: var(--color-danger-bg);
        color: var(--color-danger-dark);
      }
    }

    .empty-row {
      text-align: center;
      color: var(--text-light);
      font-size: var(--font-size-label);
      padding: var(--space-4xl) !important;
    }

    /* ─── Notification Log ─── */
    .notif-log {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--space-lg);
    }

    .notif-log-title {
      font-size: var(--font-size-sm);
      font-weight: 700;
      color: var(--text-dark);
      margin-bottom: var(--space-md);
    }

    .notif-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .notif-item {
      display: flex;
      align-items: flex-start;
      gap: var(--space-sm);
      padding: 0.6rem var(--space-sm);
      border-radius: var(--radius-base);
      background: var(--bg-alt);
      border: 1px solid var(--bg-gray);
      transition: background 0.12s ease;

      &:hover {
        background: var(--color-primary-subtle);
        border-color: var(--color-primary-ring);
      }
    }

    .notif-icon {
      width: 28px;
      height: 28px;
      background: var(--color-primary-pale);
      border-radius: var(--radius-sm);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      color: var(--color-primary);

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
      font-size: var(--font-size-label-sm);
      font-weight: 600;
      color: var(--text-main);
    }

    .notif-meta {
      font-size: var(--font-size-mini);
      color: var(--text-light);
      margin-top: 0.05rem;
    }

    .notif-badges {
      display: flex;
      gap: 0.3rem;
      margin-top: 0.3rem;
      flex-wrap: wrap;
    }

    .notif-badge {
      display: inline-flex;
      align-items: center;
      padding: 0.1rem var(--space-sm);
      border-radius: var(--radius-5xl);
      font-size: var(--font-size-3xs);
      font-weight: 700;
      letter-spacing: 0.03em;

      &.sms   { background: var(--color-info-pale); color: var(--color-info-cobalt); }
      &.email { background: var(--color-success-pale); color: var(--color-success-deep); }
      &.none  { background: var(--bg-gray); color: var(--text-muted); }
    }

    // Icon tint overrides for different event types
    .notif-icon.cancelled { background: var(--color-danger-bg); color: var(--color-danger-dark); }
    .notif-icon.rescheduled { background: var(--status-pending-bg); color: var(--status-warning-text); }
    .notif-icon.reminder  { background: var(--status-pending-bg); color: var(--status-warning-text); }
    .notif-icon.created   { background: var(--color-primary-pale); color: var(--color-primary); }
    .notif-icon.updated   { background: var(--color-violet-bg); color: var(--color-violet); }

    /* ─── Calendar ─── */
    .calendar-wrap {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--space-lg);
    }

    .cal-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 0;
    }

    .cal-day-header {
      text-align: center;
      font-size: var(--font-size-xs);
      font-weight: 700;
      color: var(--text-muted);
      padding: 0.6rem var(--space-2xs);
      border-bottom: 1px solid var(--border-color);
    }

    .cal-cell {
      min-width: 0;
      min-height: 90px;
      border-right: 1px solid var(--bg-gray);
      border-bottom: 1px solid var(--bg-gray);
      padding: 0.4rem var(--space-sm);
      cursor: pointer;
      transition: background 0.1s ease;

      &:nth-child(7n) {
        border-right: none;
      }

      &:hover:not(.empty) {
        background: var(--color-primary-subtle);
      }

      &.empty {
        background: var(--bg-header);
        cursor: default;
      }

      &.today {
        background: var(--color-primary-pale);

        .cal-date {
          background: var(--color-primary);
          color: white;
          border-radius: var(--radius-circle);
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
      font-size: var(--font-size-label);
      font-weight: 600;
      color: var(--text-dark);
    }

    .cal-task-dots {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
      margin-top: var(--space-xs);
    }

    .cal-task-dot {
      width: 7px;
      height: 7px;
      border-radius: var(--radius-circle);

      &.dot-low { background: var(--color-emerald); }
      &.dot-medium { background: var(--status-warning); }
      &.dot-high { background: var(--color-danger-light); }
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
      border-radius: var(--radius-sm);
      cursor: pointer;
      color: var(--text-light);
      transition: var(--transition-ui);
      flex-shrink: 0;

      svg { width: 14px; height: 14px; }

      &:hover { background: var(--color-danger-bg); color: var(--color-danger-dark); }
    }

    .cal-preview-count {
      font-size: var(--font-size-label-sm);
      color: var(--text-muted);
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
      padding: 0.6rem var(--space-md);
      border-radius: var(--radius-md);
      background: var(--bg-alt);
      border: 1px solid var(--bg-gray);
      transition: background 0.12s ease;

      &:hover { background: var(--color-primary-subtle); border-color: var(--color-primary-ring); }
    }

    .cal-preview-item-body {
      flex: 1;
      min-width: 0;
    }

    /* ─── People Tab ─── */
    .people-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: var(--space-lg);
    }

    .person-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
      transition: box-shadow 0.15s ease, border-color 0.15s ease;

      &:hover {
        border-color: var(--color-primary-ring);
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
      background: linear-gradient(135deg, var(--color-primary), var(--color-primary-light));
      border-radius: var(--radius-circle);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: var(--font-size-base);
      font-weight: 700;
      color: white;
      letter-spacing: -0.02em;
    }

    .person-card-actions {
      display: flex;
      gap: var(--space-3xs);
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
      color: var(--text-light);
      transition: var(--transition-ui);

      svg {
        width: 13px;
        height: 13px;
      }

      &:hover {
        background: var(--bg-gray);
        color: var(--text-dark);
      }

      &.danger:hover {
        background: var(--color-danger-bg);
        color: var(--color-danger-dark);
      }
    }

    .person-info {
      .person-name {
        font-size: var(--font-size-base);
        font-weight: 700;
        color: var(--text-main);
        margin-bottom: 0.2rem;
      }

      .person-detail {
        font-size: var(--font-size-xs);
        color: var(--text-muted);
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
      background: var(--bg-header);

      &:hover {
        background: var(--color-primary-subtle);
        border-color: var(--color-primary);
      }
    }

    .add-person-icon {
      width: 36px;
      height: 36px;
      background: var(--color-primary-pale);
      border-radius: var(--radius-circle);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--color-primary);
      margin-bottom: var(--space-sm);

      svg {
        width: 18px;
        height: 18px;
      }
    }

    .add-person-label {
      font-size: var(--font-size-xs);
      color: var(--text-muted);
      text-align: center;
    }

    /* ─── Settings ─── */
    .settings-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: var(--space-2xl);
      max-width: 560px;
    }

    .settings-section-title {
      font-size: var(--font-size-md);
      font-weight: 700;
      color: var(--text-main);
      margin-bottom: 0.2rem;
    }

    .settings-section-sub {
      font-size: var(--font-size-label);
      color: var(--text-muted);
      margin-bottom: var(--space-xl);
    }

    .settings-field {
      margin-bottom: var(--space-lg);
    }

    .settings-field-row {
      display: flex;
      gap: var(--space-lg);
      flex-wrap: wrap;
    }

    .settings-label {
      display: block;
      font-size: var(--font-size-label);
      font-weight: 600;
      color: var(--text-dark);
      margin-bottom: var(--space-xs);
    }

    .settings-row-inline {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
      gap: var(--space-sm);
      min-width: 0;
      > * { min-width: 0; max-width: 100%; }
      .settings-select { width: 100%; box-sizing: border-box; }
    }

    .settings-input {
      width: 100%;
      min-height: 2.5rem;
      box-sizing: border-box;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-base);
      padding: var(--space-sm) var(--space-md);
      font-size: var(--font-size-sm);
      color: var(--text-dark);
      background: var(--bg-subtle-gray);
      outline: none;
      transition: border-color 0.15s ease;

      &:focus {
        border-color: var(--color-primary);
        background: var(--bg-card);
      }
    }

    .settings-select {
      max-width: 100%;
      min-height: 2.5rem;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-base);
      padding: var(--space-sm) var(--space-md);
      font-size: var(--font-size-sm);
      color: var(--text-dark);
      background: var(--bg-subtle-gray);
      outline: none;
      cursor: pointer;
      flex-shrink: 0;
    }

    .settings-save-row {
      display: flex;
      justify-content: flex-end;
      margin-top: var(--space-xl);
    }

    .btn-save-settings {
      background: var(--color-primary);
      color: white;
      font-size: var(--font-size-label);
      font-weight: 700;
      padding: 0.6rem var(--space-4xl);
      border: none;
      border-radius: var(--radius-base);
      cursor: pointer;
      transition: var(--transition-ui);

      &:hover {
        background: var(--color-primary-deeper);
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
      padding: var(--space-2xl);
      animation: fadeInBd 0.15s ease;
    }

    @keyframes fadeInBd {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .modal-panel {
      background: var(--bg-card);
      border-radius: var(--radius-lg);
      width: 100%;
      max-width: 460px;
      padding: var(--space-3xl);
      box-shadow: var(--shadow-2xl);
      animation: slideUpMd 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      max-height: 90vh;
      overflow-y: auto;
    }

    @keyframes slideUpMd {
      from { opacity: 0; transform: translateY(14px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .modal-title {
      font-size: var(--heading-modal-size);
      font-weight: var(--heading-modal-weight);
      color: var(--text-slate-900);
      margin-bottom: var(--space-xl);
    }

    /* ─── Form ─── */
    .form-field {
      margin-bottom: 0.9rem;
    }

    .form-label {
      display: block;
      font-size: var(--font-size-label);
      font-weight: 600;
      color: var(--text-slate-800);
      margin-bottom: var(--space-xs);
    }

    .form-help {
      font-size: var(--font-size-xs);
      color: var(--text-light);
      margin-bottom: var(--space-sm);
    }

    .form-input {
      width: 100%;
      border: 1px solid var(--border-medium);
      border-radius: var(--radius-md);
      padding: 0.55rem var(--space-md);
      font-size: var(--font-size-sm);
      color: var(--text-primary);
      background: var(--bg-card);
      outline: none;
      font-family: inherit;
      transition: border-color 0.15s ease;

      &:focus {
        border-color: var(--color-primary);
        background: var(--bg-card);
        box-shadow: 0 0 0 2px var(--color-primary-ring);
      }

      &::placeholder {
        color: var(--text-light);
      }
    }

    .form-textarea {
      resize: vertical;
      min-height: 70px;
    }

    .form-row-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-md);
    }

    /* Priority Buttons */
    .priority-group {
      display: flex;
      gap: var(--space-sm);
    }

    .priority-btn {
      flex: 1;
      padding: 0.45rem var(--space-sm);
      border-radius: var(--radius-base);
      font-size: var(--font-size-label-sm);
      font-weight: 700;
      border: 2px solid transparent;
      cursor: pointer;
      transition: var(--transition-ui);

      &.low {
        background: var(--color-primary-mint-light);
        color: var(--status-success-bright);
        border-color: var(--status-active-border);

        &.active, &:hover {
          background: var(--status-success-bright);
          color: white;
          border-color: var(--status-success-bright);
        }
      }

      &.medium {
        background: var(--status-warning-warm);
        color: var(--status-warning-text);
        border-color: var(--status-warning-border);

        &.active, &:hover {
          background: var(--status-warning-text);
          color: white;
          border-color: var(--status-warning-text);
        }
      }

      &.high {
        background: var(--color-danger-subtle);
        color: var(--color-danger);
        border-color: var(--color-danger-border);

        &.active, &:hover {
          background: var(--color-danger);
          color: white;
          border-color: var(--color-danger);
        }
      }
    }

    /* Toggle Switch */
    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-sm) 0;
      border-bottom: 1px solid var(--bg-gray);

      &:last-child {
        border-bottom: none;
      }
    }

    .toggle-label {
      font-size: var(--font-size-sm);
      color: var(--text-dark);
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
      background: var(--border-medium);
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
        border-radius: var(--radius-circle);
        transition: 0.2s ease;
        box-shadow: 0 1px 3px rgba(0,0,0,0.2);
      }
    }

    .toggle-switch input:checked + .toggle-slider {
      background: var(--color-primary);
    }

    .toggle-switch input:checked + .toggle-slider::before {
      transform: translateX(18px);
    }

    .btn-test {
      width: 100%;
      padding: 0.55rem;
      background: var(--color-primary-subtle);
      color: var(--color-primary);
      border: 1px solid var(--color-primary-ring);
      border-radius: var(--radius-base);
      font-size: var(--font-size-label);
      font-weight: 700;
      letter-spacing: 0.04em;
      cursor: pointer;
      margin-top: var(--space-sm);
      transition: var(--transition-ui);

      &:hover {
        background: var(--color-primary-glow);
        border-color: var(--color-primary);
      }
    }

    /* Modal Footer */
    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.65rem;
      margin-top: var(--space-xl);
      padding-top: var(--space-lg);
      border-top: 1px solid var(--border-light);
    }

    .btn-cancel {
      padding: 0.55rem 1.1rem;
      background: transparent;
      color: var(--text-secondary);
      border: 1px solid var(--border-medium);
      border-radius: var(--radius-sm);
      font-size: var(--font-size-label-sm);
      font-weight: var(--font-weight-bold);
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: var(--transition-ui);

      &:hover {
        background: var(--bg-hover);
        color: var(--text-slate-800);
      }
    }

    .btn-save {
      padding: 0.55rem var(--space-xl);
      background: var(--color-primary);
      color: var(--bg-card);
      border: none;
      border-radius: var(--radius-sm);
      font-size: var(--font-size-label-sm);
      font-weight: var(--font-weight-bold);
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: var(--transition-ui);

      &:hover {
        background: var(--color-primary-dark);
        transform: translateY(-1px);
      }
    }

    /* ─── Events ─── */
    .event-highlights {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--space-lg);
      margin-bottom: var(--space-xl);

      @media (max-width: 800px) {
        grid-template-columns: 1fr;
      }
    }

    .event-hl {
      min-width: 0;
      padding: var(--space-lg);
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
    }

    .event-hl-title {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      margin: 0 0 var(--space-sm);
      font-size: var(--font-size-label-sm);
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .event-live-dot {
      width: 8px;
      height: 8px;
      border-radius: var(--radius-circle);
      background: var(--color-emerald);
    }

    .event-hl-item {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--space-md);
      width: 100%;
      padding: var(--space-sm) 0;
      border: 0;
      border-top: 1px solid var(--bg-gray);
      background: transparent;
      font: inherit;
      text-align: left;
      color: inherit;
      cursor: pointer;

      &:hover .event-hl-name { color: var(--color-primary); }
    }

    .event-hl-name {
      min-width: 0;
      font-size: var(--font-size-sm);
      font-weight: 600;
      color: var(--text-main);
      overflow-wrap: anywhere;
    }

    .event-hl-meta {
      flex-shrink: 0;
      font-size: var(--font-size-caption);
      color: var(--text-light);
      white-space: nowrap;
    }

    .event-hl-empty {
      margin: 0;
      font-size: var(--font-size-sm);
      color: var(--text-light);
    }

    .event-groups {
      display: flex;
      flex-direction: column;
      gap: var(--space-xl);
    }

    .event-group-head {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      margin-bottom: var(--space-sm);
    }

    .event-group-date {
      margin: 0;
      font-size: var(--font-size-sm);
      font-weight: 700;
      color: var(--text-dark);
    }

    .status-badge.status-today {
      background: var(--color-success-pale);
      color: var(--color-success-deep);
    }
    .status-badge.status-past {
      background: var(--bg-gray);
      color: var(--text-light);
    }

    .event-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-md);
      padding: var(--space-md) var(--space-lg);
      border-bottom: 1px solid var(--bg-gray);

      &:last-child { border-bottom: 0; }
    }

    .event-row-main { min-width: 0; }

    /* Color tags: every .ev-<color> sets --ev (solid) and --ev-soft (tint) for its children */
    .ev-teal   { --ev: #0f9b8e; --ev-soft: #dff4f1; }
    .ev-blue   { --ev: #2563eb; --ev-soft: #dce8fd; }
    .ev-purple { --ev: #7c3aed; --ev-soft: #eadffc; }
    .ev-amber  { --ev: #d97706; --ev-soft: #fdecc8; }
    .ev-rose   { --ev: #e11d48; --ev-soft: #fde0e7; }
    .ev-slate  { --ev: #64748b; --ev-soft: #e6eaf0; }

    .ev-dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      margin-right: var(--space-sm);
      border-radius: var(--radius-circle);
      background: var(--ev);
    }

    .event-row { border-left: 4px solid var(--ev, transparent); }

    .color-swatches {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-sm);
    }
    .color-swatch {
      width: 28px;
      height: 28px;
      padding: 0;
      border: 2px solid transparent;
      border-radius: var(--radius-circle);
      background: var(--ev);
      cursor: pointer;
      box-shadow: inset 0 0 0 2px var(--bg-card);

      &:hover { transform: scale(1.1); }
      &.selected { border-color: var(--text-dark); }
      &:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
    }

    .cal-event-chip {
      display: block;
      margin-top: 2px;
      padding: 1px 6px;
      border: 1px solid var(--border-color);
      border-left: 3px solid var(--ev);
      border-radius: var(--radius-sm);
      background: var(--ev-soft);
      font-size: var(--font-size-2xs);
      font-weight: 600;
      color: var(--text-dark);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .cal-event-more {
      display: block;
      margin-top: 2px;
      font-size: var(--font-size-2xs);
      color: var(--text-light);
    }

    /* Small screens: dots instead of title chips */
    .cal-event-dots { display: none; }
    .cal-event-dots .cal-task-dot { background: var(--ev); }
    @media (max-width: 700px) {
      .cal-event-chip, .cal-event-more { display: none; }
      .cal-event-dots { display: flex; }
    }

    .event-row-title {
      font-size: var(--font-size-sm);
      font-weight: 600;
      color: var(--text-main);
      overflow-wrap: anywhere;
    }

    .event-row-desc {
      margin: 0.2rem 0 0;
      font-size: var(--font-size-caption);
      line-height: 1.5;
      color: var(--text-light);
      overflow-wrap: anywhere;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
  `]
})
export class SchedulingComponent {
  private readonly router = inject(Router);
  private readonly sections = inject(SectionTransitionService);
  private readonly route = inject(ActivatedRoute);
  private readonly sectionUrl = inject(SectionUrlService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  /* ─── State ─── */
  readonly navItems: NavItem[] = [
    { id: 'schedule', label: 'Schedule & Task', shortLabel: 'Tasks', iconPath: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z', iconPath2: 'M8 2v4M16 2v4M4 10h16M8 14h2M14 14h2' },
    { id: 'events', label: 'Events', shortLabel: 'Events', iconPath: 'm3 11 18-5v12L3 14v-3z', iconPath2: 'M11.6 16.8a3 3 0 1 1-5.8-1.6' },
    { id: 'people', label: 'People', shortLabel: 'People', iconPath: 'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2', iconPath2: 'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
    { id: 'settings', label: 'Settings', shortLabel: 'Settings', iconPath: 'M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3', iconPath2: 'M14 2v4M8 10v4M16 18v4' }
  ];


  activeTab = signal<ActiveTab>('schedule');
  viewMode = signal<ViewMode>('list');
  taskSearch = signal('');
  personSearch = signal('');
  listFilter = signal<'all' | 'upcoming' | 'overdue' | 'completed'>('all');
  calMonth = signal(new Date().getMonth());
  calYear = signal(new Date().getFullYear());
  showNewTask = false;
  showRegisterPerson = false;
  editingTaskId: string | null = null;
  editingPersonId: string | null = null;
  formError = '';
  readonly months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  readonly years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 1 + i);
  readonly dayHeaders = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  /* ─── Helpers ─── */
  private readonly localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  private idSeq = 0;
  private uid(): string { return `${Date.now()}-${++this.idSeq}`; }
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private flash(msg: string, kind: 'success' | 'error' | 'warning' | 'info' = 'success'): void {
    this.toast.show(kind, msg);
  }
  private dateLabel(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  }
  private timeLabel(hhmm: string): string {
    const [h, m] = hhmm.split(':').map(Number);
    if (Number.isNaN(h)) return '';
    return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }
  private dueAt(iso: string, hhmm: string): number {
    const [y, mo, d] = iso.split('-').map(Number);
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(y, mo - 1, d, h || 0, m || 0).getTime();
  }
  private validEmail(v: string): boolean { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
  private validPhone(v: string): boolean { return /^(\+63|63|0)9\d{9}$/.test(v.replace(/[\s\-()]/g, '')); }

  private leadTimeMs(s: { defaultLeadTime: number; leadTimeUnit: string }): number {
    const unit = s.leadTimeUnit;
    const n = s.defaultLeadTime;
    if (unit.includes('minute')) return n * 60_000;
    if (unit.includes('hour'))   return n * 3_600_000;
    if (unit.includes('day'))    return n * 86_400_000;
    return 0;
  }

  private formatLeadLabel(s: { defaultLeadTime: number; leadTimeUnit: string }): string {
    // e.g. "3 minutes", "1 hour", "2 days"
    const unit = s.leadTimeUnit.replace(' before', '').trim();
    return `${s.defaultLeadTime} ${unit}`;
  }

  /** Clock tick so Upcoming → Overdue happens by itself while the page is open. */
  private readonly now = signal(Date.now());
  private readonly _sentReminders = signal<Set<string>>(new Set());

  /* ─── Settings (draft is edited in the form, saved copy is what the app uses) ─── */
  private readonly savedSettings = signal<{ defaultLeadTime: number; leadTimeUnit: string; defaultPriority: TaskPriority }>({
    defaultLeadTime: 0,
    leadTimeUnit: 'minutes before',
    defaultPriority: 'low'
  });
  settings = { ...this.savedSettings() };

  /* ─── Forms ─── */
  newTaskForm: NewTaskForm = this.blankTaskForm();
  blankTaskForm(): NewTaskForm {
    return {
      title: '',
      notes: '',
      date: this.localIso(new Date()),
      time: '09:00',
      assignedToId: '',
      priority: this.savedSettings().defaultPriority
    };
  }
  newPersonForm: NewPersonForm = this.blankPersonForm();
  blankPersonForm(): NewPersonForm {
    return { fullName: '', email: '', phone: '', emailNotifications: true, phoneNotifications: true };
  }

  /* ─── Data ─── */
  // TODO(backend): no API contract exists yet for Scheduling tasks/people (see BACKEND_NOTES / LOOSE_ENDS).
  private _tasks = signal<StoredTask[]>([]);
  private _people = signal<Person[]>([]);
  people = this._people.asReadonly();
  readonly notifLog = signal<NotifLogEntry[]>([]);

  /* ─── Events ─── */
  // TODO(backend): GET /events and GET /events/:id are what the app reads; creating, editing and deleting here
  // need POST /events, PUT /events/:id and DELETE /events/:id (see BACKEND_NEEDS.md, section 3).
  private _events = signal<EventRecord[]>([]);
  readonly events = this._events.asReadonly();
  eventSearch = signal('');
  eventFilter = signal<EventFilter>('all');
  eventView = signal<'list' | 'calendar'>('list');
  /** The date whose events are open in the calendar day preview (yyyy-mm-dd), or null when closed. */
  eventDayIso = signal<string | null>(null);
  showEventModal = false;
  editingEventId: string | null = null;
  eventFormError = '';
  eventForm: NewEventForm = this.blankEventForm();
  readonly eventColors = EVENT_COLORS;
  /** New events cycle through the palette, so a fresh calendar is colorful without any extra clicks. */
  blankEventForm(): NewEventForm {
    const color = EVENT_COLORS[this._events().length % EVENT_COLORS.length].id;
    return { headerTitle: '', description: '', date: this.localIso(new Date()), color };
  }

  /** Today's date, kept current by the same clock that drives task status. */
  private readonly todayIso = computed(() => this.localIso(new Date(this.now())));

  private eventStatus(iso: string, today: string): EventStatus {
    return iso === today ? 'today' : iso > today ? 'upcoming' : 'past';
  }
  eventStatusLabel(s: EventStatus): string {
    return s === 'today' ? 'Today' : s === 'upcoming' ? 'Upcoming' : 'Past';
  }
  eventDateShort(iso: string): string { return this.dateLabel(iso); }
  private eventDayLabelFor(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }
  private readonly byTitle = (a: EventRecord, b: EventRecord) => a.headerTitle.localeCompare(b.headerTitle);

  /** Events on today's date (the app's `currentEvent`). */
  readonly currentEvents = computed(() => this._events().filter(e => e.date === this.todayIso()).sort(this.byTitle));
  /** The next few events after today (the app's `upcomingEvent`). */
  readonly upcomingEvents = computed(() =>
    this._events()
      .filter(e => e.date > this.todayIso())
      .sort((a, b) => a.date.localeCompare(b.date) || this.byTitle(a, b))
      .slice(0, 3)
  );
  /** Events that match the search box (used by both the list and the calendar). */
  private readonly searchedEvents = computed(() => {
    const q = this.eventSearch().trim().toLowerCase();
    return this._events().filter(e => !q || e.headerTitle.toLowerCase().includes(q) || e.description.toLowerCase().includes(q));
  });
  /** Search + filter result grouped by date: today and later first (soonest on top), then past dates (latest on top). */
  readonly eventGroups = computed<EventGroup[]>(() => {
    const f = this.eventFilter();
    const today = this.todayIso();
    const byDate = new Map<string, EventRecord[]>();
    for (const e of this.searchedEvents()) {
      if (f !== 'all' && this.eventStatus(e.date, today) !== f) continue;
      const list = byDate.get(e.date);
      if (list) list.push(e); else byDate.set(e.date, [e]);
    }
    const dates = [...byDate.keys()];
    const ahead = dates.filter(d => d >= today).sort();
    const behind = dates.filter(d => d < today).sort().reverse();
    return [...ahead, ...behind].map(d => ({
      dateIso: d,
      label: this.eventDayLabelFor(d),
      status: this.eventStatus(d, today),
      events: [...byDate.get(d)!].sort(this.byTitle)
    }));
  });

  /** Month grid for the calendar view (same month / year as the task calendar). */
  readonly eventCalendarCells = computed(() => {
    const year = this.calYear();
    const month = this.calMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = this.todayIso();
    const all = this.searchedEvents();
    const cells: { day: number | null; iso: string; isToday: boolean; events: EventRecord[] }[] = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, iso: '', isToday: false, events: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso, isToday: iso === today, events: all.filter(e => e.date === iso).sort(this.byTitle) });
    }
    return cells;
  });
  eventCalToday(): void {
    const d = new Date(this.now());
    this.calMonth.set(d.getMonth());
    this.calYear.set(d.getFullYear());
  }
  /** A day with events opens its preview; an empty day starts a new event on that date. */
  openEventCell(cell: { day: number | null; iso: string; events: EventRecord[] }): void {
    if (!cell.day) return;
    if (cell.events.length) this.eventDayIso.set(cell.iso);
    else this.openNewEvent(cell.iso);
  }
  readonly eventDayList = computed(() => {
    const iso = this.eventDayIso();
    return iso ? this._events().filter(e => e.date === iso).sort(this.byTitle) : [];
  });
  readonly eventDayLabel = computed(() => {
    const iso = this.eventDayIso();
    return iso ? this.eventDayLabelFor(iso) : '';
  });
  closeEventDay(event: MouseEvent | null): void {
    if (!event || (event.target as HTMLElement).classList.contains('modal-backdrop')) this.eventDayIso.set(null);
  }
  editEventFromDay(e: EventRecord): void {
    this.eventDayIso.set(null);
    this.editEvent(e);
  }
  addEventOnDay(): void {
    const iso = this.eventDayIso();
    this.eventDayIso.set(null);
    this.openNewEvent(iso ?? undefined);
  }

  openNewEvent(dateIso?: string): void {
    this.eventForm = this.blankEventForm();
    if (dateIso) this.eventForm.date = dateIso;
    this.editingEventId = null;
    this.eventFormError = '';
    this.showEventModal = true;
  }
  editEvent(e: EventRecord): void {
    this.editingEventId = e.id;
    this.eventFormError = '';
    this.eventForm = { headerTitle: e.headerTitle, description: e.description, date: e.date, color: e.color };
    this.showEventModal = true;
  }
  closeEventModal(event: MouseEvent | null): void {
    if (!event || (event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.showEventModal = false;
    }
  }
  saveEvent(): void {
    const f = this.eventForm;
    const data = { headerTitle: f.headerTitle.trim(), description: f.description.trim(), date: f.date, color: f.color };
    if (!data.headerTitle) { this.eventFormError = 'Please enter an event title.'; return; }
    if (!data.date) { this.eventFormError = 'Please select a date.'; return; }

    if (this.editingEventId) {
      const id = this.editingEventId;
      this._events.update(list => list.map(e => (e.id === id ? { ...e, ...data } : e)));
      this.flash(`"${data.headerTitle}" was updated.`);
    } else {
      this._events.update(list => [{ id: this.uid(), ...data }, ...list]);
      this.flash(`"${data.headerTitle}" was added to the calendar.`);
    }
    this.showEventModal = false;
    this.editingEventId = null;
  }
  async deleteEvent(e: EventRecord): Promise<void> {
    const ok = await this.confirm.danger({
      title: 'Delete event?',
      message: `Delete "${e.headerTitle}"? It will no longer appear in the app.`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete event'
    });
    if (!ok) return;
    this._events.update(list => list.filter(x => x.id !== e.id));
    if (this.eventDayIso() && !this._events().some(x => x.date === this.eventDayIso())) this.eventDayIso.set(null);
    this.flash(`"${e.headerTitle}" was deleted.`);
  }

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    effect(() => {
      const now = this.now();                        // reactive dependency
      const settings = this.savedSettings();
      const tasks = this._tasks();
      const people = new Map(this._people().map(p => [p.id, p]));
      const sent = this._sentReminders();

      const leadMs = this.leadTimeMs(settings);      // helper below
      if (leadMs <= 0) return;

      for (const task of tasks) {
        if (task.done) continue;
        const dueAt = this.dueAt(task.dateIso, task.time);
        const timeUntil = dueAt - now;
        if (timeUntil > 0 && timeUntil <= leadMs && !sent.has(task.id)) {
          const person = people.get(task.assignedToId);
          const smsSent  = !!person?.phoneNotifications && !!person?.phone;
          const emailSent = !!person?.emailNotifications && !!person?.email;
          const label = this.formatLeadLabel(settings);  // e.g. "3 minutes"
          const datetime = new Date().toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
          this.notifLog.update(l => [{
            id: this.uid(),
            taskId: task.id,
            title: task.title,
            person: person?.name ?? 'Unassigned',
            datetime,
            event: 'reminder',
            smsSent,
            emailSent,
            reminderLabel: label    // store for display
          }, ...l]);
          this._sentReminders.update(s => new Set([...s, task.id]));
        }
      }
    });
  }

  /* ─── Computed ─── */
  tasks = computed<ScheduleTask[]>(() => {
    const now = this.now();
    const names = new Map(this._people().map(p => [p.id, p.name]));
    return this._tasks()
      .map(t => {
        const dueAt = this.dueAt(t.dateIso, t.time);
        const status: TaskStatus = t.done ? 'completed' : dueAt < now ? 'overdue' : 'upcoming';
        return {
          id: t.id, title: t.title, notes: t.notes, dateIso: t.dateIso, date: this.dateLabel(t.dateIso),
          time: t.time, timeLabel: this.timeLabel(t.time), dueAt, status, priority: t.priority,
          assignedToId: t.assignedToId, assignedTo: names.get(t.assignedToId) ?? 'Unassigned'
        };
      })
      .sort((a, b) => a.dueAt - b.dueAt);
  });
  filteredTasks = computed(() => {
    let tasks = this.tasks();
    const q = this.taskSearch().trim().toLowerCase();
    if (q) {
      tasks = tasks.filter(t => t.title.toLowerCase().includes(q) || t.assignedTo.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q));
    }
    const filter = this.listFilter();
    if (filter !== 'all') tasks = tasks.filter(t => t.status === filter);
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
    const all = this.tasks();
    const cells: { day: number | null; isToday: boolean; hasTasks: boolean; tasks: ScheduleTask[] }[] = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, isToday: false, hasTasks: false, tasks: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === d;
      const dayTasks = all.filter(t => t.dateIso === iso);
      cells.push({ day: d, isToday, hasTasks: dayTasks.length > 0, tasks: dayTasks });
    }
    return cells;
  });

  /* ─── Methods ─── */
  setTab(tab: ActiveTab): void {
    this.sectionUrl.go(this.route, tab, 'schedule');
  }

  private firstTab = true;
  /** Follows ?section= so refresh, Back / Forward and shared links all open the right tab. */
  private readonly followUrl = this.sectionUrl
    .watch(this.route, TAB_ORDER, 'schedule')
    .pipe(takeUntilDestroyed())
    .subscribe((t) => {
      const tab = t as ActiveTab;
      this.sectionUrl.setTitle(this.navItems.find((n) => n.id === tab)?.label ?? 'Scheduling');
      if (this.firstTab) {
        this.firstTab = false;
        this.activeTab.set(tab);
        return;
      }
      if (tab !== this.activeTab()) this.sections.switch(TAB_ORDER, this.activeTab(), tab, () => this.activeTab.set(tab));
    });

  /** On the first tab the module itself is the current page; elsewhere "Scheduling" links back to that first tab. */
  readonly crumbs = computed<Crumb[]>(() => {
    const trail: Crumb[] = [{ label: 'Dashboards', route: '/portal' }];
    if (this.activeTab() === 'schedule') return [...trail, { label: 'Scheduling' }];
    return [...trail, { label: 'Scheduling', action: () => this.setTab('schedule') }, { label: this.navItems.find((n) => n.id === this.activeTab())?.label ?? '' }];
  });

  setView(v: ViewMode): void {
    this.viewMode.set(v);
  }
  getStatusLabel(status: TaskStatus): string {
    const map: Record<TaskStatus, string> = { completed: 'Completed', overdue: 'Overdue', upcoming: 'Upcoming' };
    return map[status];
  }

  /* Task Actions */
  openNewTask(): void {
    this.newTaskForm = this.blankTaskForm();
    this.editingTaskId = null;
    this.formError = '';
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
    const f = this.newTaskForm;
    if (!f.title.trim()) { this.formError = 'Please enter a task title.'; return; }
    if (!f.date) { this.formError = 'Please select a date.'; return; }
    if (!f.time) { this.formError = 'Please select a time.'; return; }
    if (!f.assignedToId) {
      this.formError = this._people().length
        ? 'Please choose who this task is assigned to.'
        : 'Register a person in the People tab first, then assign the task to them.';
      return;
    }
    const data = { title: f.title.trim(), notes: f.notes.trim(), dateIso: f.date, time: f.time, assignedToId: f.assignedToId, priority: f.priority };
    const assignedName = this._people().find(p => p.id === data.assignedToId)?.name ?? 'Unassigned';
    const now = new Date().toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });

    if (this.editingTaskId) {
      const id = this.editingTaskId;
      const existing = this._tasks().find(t => t.id === id);
      const isRescheduled = existing ? (existing.time !== data.time || existing.dateIso !== data.dateIso) : false;

      this._tasks.update(ts => ts.map(t => (t.id === id ? { ...t, ...data } : t)));

      if (isRescheduled) {
        this._sentReminders.update(s => { const n = new Set(s); n.delete(id); return n; });
        this.notifLog.update(l => [{ id: this.uid(), taskId: id, title: data.title, person: assignedName, datetime: now, event: 'rescheduled' }, ...l]);
      } else {
        this.notifLog.update(l => [{ id: this.uid(), taskId: id, title: data.title, person: assignedName, datetime: now, event: 'updated' }, ...l]);
      }
    } else {
      const newId = this.uid();
      this._tasks.update(ts => [{ id: newId, ...data, done: false }, ...ts]);
      this.notifLog.update(l => [{ id: this.uid(), taskId: newId, title: data.title, person: assignedName, datetime: now, event: 'created' }, ...l]);
    }
    this.flash(this.editingTaskId ? `"${data.title}" was updated.` : `"${data.title}" was added to the schedule.`);
    this.showNewTask = false;
    this.editingTaskId = null;
  }
  editTask(task: ScheduleTask): void {
    this.editingTaskId = task.id;
    this.formError = '';
    this.newTaskForm = {
      title: task.title,
      notes: task.notes,
      date: task.dateIso,
      time: task.time,
      assignedToId: task.assignedToId,
      priority: task.priority
    };
    this.showNewTask = true;
  }
  async deleteTask(task: ScheduleTask): Promise<void> {
    const ok = await this.confirm.danger({
      title: 'Delete task?',
      message: `Delete "${task.title}"? Its reminder will be cancelled.`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete task'
    });
    if (!ok) return;
    const person = this._people().find(p => p.id === task.assignedToId)?.name ?? 'Unassigned';
    const now = new Date().toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    this.notifLog.update(l => [{ id: this.uid(), taskId: task.id, title: task.title, person, datetime: now, event: 'cancelled' }, ...l]);
    this._sentReminders.update(s => { const n = new Set(s); n.delete(task.id); return n; });
    this._tasks.update(ts => ts.filter(t => t.id !== task.id));
    this.flash(`"${task.title}" was deleted.`);
  }
  /** Marks a task done, or reopens it if it was already completed. The task stays in the list. */
  toggleComplete(task: ScheduleTask): void {
    this._tasks.update(ts => ts.map(t => (t.id === task.id ? { ...t, done: !t.done } : t)));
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
    this.editingPersonId = null;
    this.formError = '';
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
    const f = this.newPersonForm;
    const name = f.fullName.trim();
    const email = f.email.trim();
    const phone = f.phone.trim();
    if (!name) { this.formError = 'Please enter the person\'s full name.'; return; }
    if (email && !this.validEmail(email)) { this.formError = 'Please enter a valid email address.'; return; }
    if (phone && !this.validPhone(phone)) { this.formError = 'Please enter a valid mobile number, e.g. 09171234567 or +639171234567.'; return; }
    if (f.emailNotifications && !email) { this.formError = 'Add an email address, or turn off email notifications.'; return; }
    if (f.phoneNotifications && !phone) { this.formError = 'Add a mobile number, or turn off phone notifications.'; return; }
    if (email && this._people().some(p => p.id !== this.editingPersonId && p.email.toLowerCase() === email.toLowerCase())) {
      this.formError = 'A person with this email is already registered.'; return;
    }
    const parts = name.split(/\s+/);
    const initials = parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : name.slice(0, 2).toUpperCase();
    const data = { name, email, phone, initials, emailNotifications: f.emailNotifications, phoneNotifications: f.phoneNotifications };
    if (this.editingPersonId) {
      this._people.update(ps => ps.map(p => (p.id === this.editingPersonId ? { ...p, ...data } : p)));
    } else {
      this._people.update(ps => [...ps, { id: this.uid(), ...data }]);
    }
    this.flash(this.editingPersonId ? `${name} was updated.` : `${name} was registered.`);
    this.showRegisterPerson = false;
    this.editingPersonId = null;
  }
  editPerson(person: Person): void {
    this.editingPersonId = person.id;
    this.formError = '';
    this.newPersonForm = {
      fullName: person.name,
      email: person.email,
      phone: person.phone,
      emailNotifications: person.emailNotifications,
      phoneNotifications: person.phoneNotifications
    };
    this.showRegisterPerson = true;
  }
  async removePerson(person: Person): Promise<void> {
    const used = this._tasks().filter(t => t.assignedToId === person.id).length;
    if (used > 0) {
      this.flash(`Can't remove ${person.name}: ${used} task${used > 1 ? 's are' : ' is'} assigned to them. Reassign or delete those first.`, 'warning');
      return;
    }
    const ok = await this.confirm.danger({
      title: 'Remove person?',
      message: `Remove ${person.name} from the people list?`,
      detail: 'This cannot be undone.',
      confirmText: 'Remove'
    });
    if (!ok) return;
    this._people.update(p => p.filter(pr => pr.id !== person.id));
    this.flash(`${person.name} was removed.`);
  }
  testNotifications(): void {
    const f = this.newPersonForm;
    const channels: string[] = [];
    if (f.emailNotifications && this.validEmail(f.email.trim())) channels.push('email');
    if (f.phoneNotifications && this.validPhone(f.phone.trim())) channels.push('phone');
    if (!channels.length) {
      this.formError = 'Turn on a channel and enter a valid email or mobile number to send a test.';
      return;
    }
    this.formError = '';
    const datetime = new Date().toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    this.notifLog.update(l => [{ id: this.uid(), title: 'Test notification', person: f.fullName.trim() || 'New person', datetime, event: 'test' }, ...l]);
    this.flash(`Test notification logged for ${channels.join(' & ')}. Real delivery needs the backend.`, 'info');
  }

  /* Settings */
  saveSettings(): void {
    const lead = Number(this.settings.defaultLeadTime);
    if (!Number.isInteger(lead) || lead < 0) { this.flash('Lead time must be a whole number, 0 or more.', 'error'); return; }
    this.savedSettings.set({ ...this.settings, defaultLeadTime: lead });
    this.settings = { ...this.savedSettings() };
    this.flash('Settings saved. New tasks will start with this default priority.');
  }

  logout(): void {
    void this.authService.signOut();
  }

  goToPortal(): void {
    this.router.navigate(['/portal']);
  }
}
