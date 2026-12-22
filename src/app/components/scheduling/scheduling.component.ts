import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject, signal, computed, effect, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { finalize, take } from 'rxjs/operators';
import { StackTableDirective } from '../shared/table/stack-table.directive';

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
import { BusyDirective } from '../shared/feedback/busy.directive';
import { ErrorStateComponent } from '../shared/feedback/error-state.component';
import { SkeletonComponent } from '../shared/feedback/skeleton.component';
import { PaginationComponent } from '../shared/pagination/pagination.component';
import { SchedulingApiService } from '../../services/scheduling-api.service';
import { NotificationApiService } from '../../services/notification-api.service';
import { createLoader } from '../../api/resource-loader';
import { bindUrlState, readEnumParam, readPage, readParam, toPage } from '../../api/url-state';
import { debounced } from '../../api/debounced';
import { toApiError } from '../../api/api-error';
import { ApiError, FieldErrors, MutationResult, PageQuery } from '../../models/api.models';
import {
  EMAIL_RE,
  EventColor,
  EventHighlights,
  EventRecord,
  EventStatus,
  Person,
  SCHED_LIMITS,
  StoredTask,
  TaskPriority,
  TaskStatus,
  isValidPhone,
} from '../../models/scheduling.models';
import { CanWriteDirective } from '../../guards/role.directives';

/* ─── Models ─── */
export type { TaskPriority, TaskStatus, StoredTask, Person, EventRecord, EventColor, EventStatus } from '../../models/scheduling.models';
export type ActiveTab = 'schedule' | 'events' | 'people' | 'settings';
export type ViewMode = 'list' | 'calendar';

export type NotifEvent =
  | 'created'
  | 'updated'
  | 'rescheduled'
  | 'cancelled'
  | 'reminder' // fired N mins/hours/days before
  | 'test';

export interface NotifLogEntry {
  id: string; // uid() — needed to track dedup
  taskId?: string; // which task this is about
  title: string; // task title or "Test notification"
  person: string; // assigned person name
  datetime: string; // human-readable timestamp
  event: NotifEvent;
  // Only for 'reminder' entries:
  smsSent?: boolean;
  emailSent?: boolean;
  reminderLabel?: string;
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

export interface NewEventForm {
  headerTitle: string;
  description: string;
  date: string;
  color: EventColor;
}

export const EVENT_COLORS: readonly { id: EventColor; label: string }[] = [
  { id: 'teal', label: 'Teal' },
  { id: 'blue', label: 'Blue' },
  { id: 'purple', label: 'Purple' },
  { id: 'amber', label: 'Amber' },
  { id: 'rose', label: 'Rose' },
  { id: 'slate', label: 'Slate' },
];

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

import { RecordHistoryComponent } from '../shared/record-history/record-history.component';
import { AUDIT_ENTITY, HistoryTarget } from '../../services/audit-log-api.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-scheduling',
  standalone: true,
  imports: [RecordHistoryComponent, CanWriteDirective, 
    AccountBarComponent,
    StackTableDirective,
    DateTimeEnhanceDirective,
    SelectEnhanceDirective,
    SidebarComponent,
    BreadcrumbsComponent,
    DialogDirective,
    EmptyStateComponent,
    ErrorStateComponent,
    SkeletonComponent,
    PaginationComponent,
    BusyDirective,
    FormsModule,
  ],
  template: `
    <div class="sched-shell">
      <!-- ══ Left Sidebar ══ -->
      <app-sidebar
        [items]="navItems"
        eyebrow="Scheduling"
        [activeSection]="activeTab()"
        (sectionChanged)="setTab($event)"
      ></app-sidebar>

      <!-- ══ Main Content ══ -->
      <main class="sched-main" id="main-content" tabindex="-1">
        <app-record-history [target]="historyTarget()" (closed)="historyTarget.set(null)" />
        @if (notifyEvent(); as ne) {
          <div class="notif-backdrop" (click)="closeNotify()">
            <section class="notif-dialog" role="dialog" aria-modal="true" aria-labelledby="notif-title" (click)="$event.stopPropagation()">
              <h2 id="notif-title" class="notif-h">Notify residents</h2>
              <p class="notif-sub">
                Sends a push notification about “{{ ne.headerTitle }}” to everyone with the mobile app
                @if (notifyDevices() !== null) { ({{ notifyDevices() }} registered devices) }.
              </p>
              <label class="form-label" for="notif-t">Title</label>
              <input id="notif-t" class="form-input" type="text" maxlength="100" [(ngModel)]="notifyTitle" />
              <label class="form-label" for="notif-m">Message</label>
              <textarea id="notif-m" class="form-input" rows="4" maxlength="500" [(ngModel)]="notifyMessage"></textarea>
              @if (notifyError()) { <p class="form-error" role="alert">{{ notifyError() }}</p> }
              <div class="modal-footer">
                <button type="button" class="btn-cancel" (click)="closeNotify()" [disabled]="notifySending()">CANCEL</button>
                <button type="button" class="btn-save" (click)="sendNotify()" [appBusy]="notifySending()" [disabled]="notifySending()">SEND</button>
              </div>
            </section>
          </div>
        }
        <app-breadcrumbs style="margin-bottom: 1.25rem" [items]="crumbs()"></app-breadcrumbs>

        <!-- ─── Schedule & Task Tab ─── -->
        @if (activeTab() === 'schedule') {
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Schedule &amp; Tasks</h1>
              <p class="page-subtitle">Create schedules and tasks</p>
            </div>
            <button *appCanWrite class="btn-new-task" (click)="openNewTask()">
              <svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon">
                <path
                  fill-rule="evenodd"
                  d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                  clip-rule="evenodd"
                />
              </svg>
              New Task
            </button>
            <app-account-bar></app-account-bar>
          </div>
          <!-- Filter Bar -->
          <div class="filter-bar">
            <div class="search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon">
                <path
                  fill-rule="evenodd"
                  d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                  clip-rule="evenodd"
                />
              </svg>
              <input
                type="text"
                placeholder="Search for task..."
                [ngModel]="taskSearch()"
                (ngModelChange)="taskSearch.set($event)"
                class="search-input"
                id="task-search"
              />
            </div>
            <div class="filter-controls">
              @if (viewMode() === 'calendar') {
                <select
                  class="filter-select"
                  [ngModel]="calMonth()"
                  (ngModelChange)="calMonth.set(+$event)"
                  id="cal-month"
                >
                  @for (m of months; track m; let i = $index) {
                    <option [value]="i">{{ m }}</option>
                  }
                </select>
                <select
                  class="filter-select"
                  [ngModel]="calYear()"
                  (ngModelChange)="calYear.set(+$event)"
                  id="cal-year"
                >
                  @for (y of years; track y) {
                    <option [value]="y">{{ y }}</option>
                  }
                </select>
              }
              @if (viewMode() === 'list') {
                <button
                  class="filter-chip"
                  [class.active-chip]="listFilter() === 'all'"
                  (click)="listFilter.set('all')"
                >
                  All
                </button>
                <button
                  class="filter-chip"
                  [class.active-chip]="listFilter() === 'upcoming'"
                  (click)="listFilter.set('upcoming')"
                >
                  Upcoming
                </button>
                <button
                  class="filter-chip"
                  [class.active-chip]="listFilter() === 'overdue'"
                  (click)="listFilter.set('overdue')"
                >
                  Overdue
                </button>
                <button
                  class="filter-chip"
                  [class.active-chip]="listFilter() === 'completed'"
                  (click)="listFilter.set('completed')"
                >
                  Completed
                </button>
              }
            </div>
            <div class="view-toggle">
              <button
                class="view-btn"
                [class.active]="viewMode() === 'list'"
                (click)="setView('list')"
                id="view-list"
              >
                List View
              </button>
              <button
                class="view-btn"
                [class.active]="viewMode() === 'calendar'"
                (click)="setView('calendar')"
                id="view-calendar"
              >
                Calendar View
              </button>
            </div>
          </div>
          <!-- ── LIST VIEW ── -->
          @if (viewMode() === 'list') {
            <div class="list-view-grid">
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
                    @if (listLoader.state() === 'error') {
                      <tr>
                        <td colspan="5">
                          <app-error-state
                            [title]="errorTitle(listLoader.error())"
                            [message]="listLoader.error()?.message ?? ''"
                            [retrying]="listLoader.state() === 'loading'"
                            (retry)="listLoader.reload()"
                          ></app-error-state>
                        </td>
                      </tr>
                    } @else if (listLoader.state() === 'loading' && listTasks().length === 0) {
                      <tr>
                        <td colspan="5"><app-skeleton [rows]="5" [cols]="4"></app-skeleton></td>
                      </tr>
                    }
                    @for (task of listTasks(); track task.id) {
                      <tr class="task-row">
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
                          <button *appCanWrite
                            class="action-btn"
                            title="Edit"
                            (click)="editTask(task)"
                            aria-label="Edit"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor">
                              <path
                                d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                              />
                            </svg>
                          </button>
                          <button *appCanWrite
                            class="action-btn"
                            [title]="task.status === 'completed' ? 'Reopen' : 'Mark Complete'"
                            (click)="toggleComplete(task)"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor">
                              <path
                                fill-rule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clip-rule="evenodd"
                              />
                            </svg>
                          </button>
                          <button *appCanWrite
                            class="action-btn danger"
                            title="Delete"
                            (click)="deleteTask(task)"
                            aria-label="Delete"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor">
                              <path
                                fill-rule="evenodd"
                                d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                                clip-rule="evenodd"
                              />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    }
                    @if (listTasks().length === 0 && listLoader.state() === 'ready') {
                      <tr>
                        <td colspan="5">
                          @if (listFilter() === 'all' && !taskSearchQ().trim()) {
                            <app-empty-state
                              icon="calendar"
                              title="No tasks yet"
                              description="Add a task and assign it to someone to start scheduling reminders."
                            >
                              <button *appCanWrite class="btn-new-task" (click)="openNewTask()">
                                + New Task
                              </button>
                            </app-empty-state>
                          }
                          @if (listFilter() !== 'all' || taskSearchQ().trim()) {
                            <app-empty-state
                              icon="search"
                              [title]="listFilter() === 'all' ? 'No matching tasks' : 'No ' + listFilter() + ' tasks'"
                              description="Nothing matches this filter right now."
                            >
                              <button class="filter-chip" (click)="clearTaskFilters()">
                                Show all tasks
                              </button>
                            </app-empty-state>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
                <app-pagination
                  [total]="tasksTotal()"
                  [page]="taskPage()"
                  [pageSize]="PAGE_SIZE"
                  (pageChange)="taskPage.set($event)"
                ></app-pagination>
              </div>
              <!-- Notification Log -->
              <div class="notif-log">
                <h3 class="notif-log-title">Notification log</h3>
                <div class="notif-list">
                  @if (notifLog().length === 0) {
                    <app-empty-state
                      icon="list"
                      title="No notifications yet"
                      description="Reminders and changes are logged here."
                      [compact]="true"
                    ></app-empty-state>
                  }
                  @for (n of notifLog(); track n) {
                    <div class="notif-item">
                      <div [class]="'notif-icon ' + n.event">
                        @if (n.event === 'updated') {
                          <svg viewBox="0 0 20 20" fill="currentColor">
                            <path
                              d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                            />
                          </svg>
                        }
                        @if (n.event === 'rescheduled') {
                          <svg viewBox="0 0 20 20" fill="currentColor">
                            <path
                              fill-rule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                              clip-rule="evenodd"
                            />
                          </svg>
                        }
                        @if (n.event === 'cancelled') {
                          <svg viewBox="0 0 20 20" fill="currentColor">
                            <path
                              fill-rule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                              clip-rule="evenodd"
                            />
                          </svg>
                        }
                        @if (
                          n.event === 'created' ||
                          n.event === 'reminder' ||
                          n.event === 'test' ||
                          !n.event
                        ) {
                          <svg viewBox="0 0 20 20" fill="currentColor">
                            <path
                              d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z"
                            />
                          </svg>
                        }
                      </div>
                      <div class="notif-content">
                        <div class="notif-name">
                          @switch (n.event) {
                            @case ('created') {
                              <span>{{ n.title }} — Scheduled</span>
                            }
                            @case ('updated') {
                              <span>{{ n.title }} — Updated</span>
                            }
                            @case ('rescheduled') {
                              <span>{{ n.title }} — Meeting Rescheduled</span>
                            }
                            @case ('cancelled') {
                              <span>{{ n.title }} — Event Cancelled</span>
                            }
                            @case ('reminder') {
                              <span
                                >{{ n.title }} — Event starting within {{ n.reminderLabel }}</span
                              >
                            }
                            @case ('test') {
                              <span>Test notification</span>
                            }
                            @default {
                              <span>{{ n.title }}</span>
                            }
                          }
                        </div>
                        <div class="notif-meta">{{ n.person }}</div>
                        <div class="notif-meta">{{ n.datetime }}</div>
                        @if (n.event === 'reminder') {
                          <div class="notif-badges">
                            @if (n.smsSent) {
                              <span class="notif-badge sms">SMS Sent</span>
                            }
                            @if (n.emailSent) {
                              <span class="notif-badge email">Email Sent</span>
                            }
                            @if (!n.smsSent && !n.emailSent) {
                              <span class="notif-badge none">No delivery (no channels set)</span>
                            }
                          </div>
                        }
                      </div>
                    </div>
                  }
                </div>
              </div>
            </div>
          }
          <!-- ── CALENDAR VIEW ── -->
          @if (viewMode() === 'calendar') {
            @if (monthTasksLoader.state() === 'error') {
              <app-error-state
                [title]="errorTitle(monthTasksLoader.error())"
                [message]="monthTasksLoader.error()?.message ?? ''"
                [retrying]="monthTasksLoader.state() === 'loading'"
                (retry)="monthTasksLoader.reload()"
              ></app-error-state>
            } @else if (monthTasksLoader.state() === 'loading' && monthTasks().length === 0) {
              <app-skeleton [rows]="5" [cols]="7"></app-skeleton>
            } @else {
            <div class="calendar-wrap">
              <div class="cal-grid">
                @for (d of dayHeaders; track d) {
                  <div class="cal-day-header" [attr.title]="d">
                    <span class="d-full">{{ d }}</span
                    ><span class="d-short">{{ d.slice(0, 3) }}</span>
                  </div>
                }
                @for (cell of calendarCells(); track cell) {
                  <div
                    class="cal-cell"
                    [class.empty]="!cell.day"
                    [class.today]="cell.isToday"
                    [class.has-task]="cell.hasTasks"
                    (click)="cell.day && cell.hasTasks ? openCalDayPreview(cell) : null"
                  >
                    @if (cell.day) {
                      <span class="cal-date">{{ cell.day }}</span>
                    }
                    @if (cell.hasTasks) {
                      <div class="cal-task-dots">
                        @for (t of cell.tasks; track t) {
                          <span
                            class="cal-task-dot"
                            [class]="'dot-' + t.priority"
                            [title]="t.title"
                          ></span>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
            }
          }
        }

        <!-- ─── Events Tab ─── -->
        @if (activeTab() === 'events') {
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Events</h1>
              <p class="page-subtitle">
                Create the events shown on the calendar and in the event details of the app.
              </p>
            </div>
            <button *appCanWrite class="btn-new-task" (click)="openNewEvent()" id="new-event-btn">
              <svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon">
                <path
                  fill-rule="evenodd"
                  d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                  clip-rule="evenodd"
                />
              </svg>
              New Event
            </button>
            <app-account-bar></app-account-bar>
          </div>
          <!-- Happening now / Up next -->
          <div class="event-highlights">
            <section class="event-hl" aria-labelledby="event-now-title">
              <h2 class="event-hl-title" id="event-now-title">
                <span class="event-live-dot" aria-hidden="true"></span>Happening now
              </h2>
              @for (e of currentEvents(); track e) {
                <button *appCanWrite
                  type="button"
                  class="event-hl-item"
                  [class]="'event-hl-item ev-' + e.color"
                  (click)="editEvent(e)"
                >
                  <span class="event-hl-name"
                    ><span class="ev-dot" aria-hidden="true"></span>{{ e.headerTitle }}</span
                  >
                  <span class="event-hl-meta">Today</span>
                </button>
              }
              @if (currentEvents().length === 0) {
                <p class="event-hl-empty">No event today.</p>
              }
            </section>
            <section class="event-hl" aria-labelledby="event-next-title">
              <h2 class="event-hl-title" id="event-next-title">Up next</h2>
              @for (e of upcomingEvents(); track e) {
                <button *appCanWrite
                  type="button"
                  class="event-hl-item"
                  [class]="'event-hl-item ev-' + e.color"
                  (click)="editEvent(e)"
                >
                  <span class="event-hl-name"
                    ><span class="ev-dot" aria-hidden="true"></span>{{ e.headerTitle }}</span
                  >
                  <span class="event-hl-meta">{{ eventDateShort(e.date) }}</span>
                </button>
              }
              @if (upcomingEvents().length === 0) {
                <p class="event-hl-empty">No upcoming events.</p>
              }
            </section>
          </div>
          <div class="filter-bar">
            <div class="search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon">
                <path
                  fill-rule="evenodd"
                  d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                  clip-rule="evenodd"
                />
              </svg>
              <input
                type="text"
                placeholder="Search events..."
                [ngModel]="eventSearch()"
                (ngModelChange)="eventSearch.set($event)"
                class="search-input"
                id="event-search"
              />
            </div>
            <div class="filter-controls">
              @if (eventView() === 'calendar') {
                <select
                  class="filter-select"
                  [ngModel]="calMonth()"
                  (ngModelChange)="calMonth.set(+$event)"
                  id="event-cal-month"
                >
                  @for (m of months; track m; let i = $index) {
                    <option [value]="i">{{ m }}</option>
                  }
                </select>
                <select
                  class="filter-select"
                  [ngModel]="calYear()"
                  (ngModelChange)="calYear.set(+$event)"
                  id="event-cal-year"
                >
                  @for (y of years; track y) {
                    <option [value]="y">{{ y }}</option>
                  }
                </select>
                <button class="filter-chip" (click)="eventCalToday()">Today</button>
              }
              @if (eventView() === 'list') {
                <button
                  class="filter-chip"
                  [class.active-chip]="eventFilter() === 'all'"
                  (click)="eventFilter.set('all')"
                >
                  All
                </button>
                <button
                  class="filter-chip"
                  [class.active-chip]="eventFilter() === 'today'"
                  (click)="eventFilter.set('today')"
                >
                  Today
                </button>
                <button
                  class="filter-chip"
                  [class.active-chip]="eventFilter() === 'upcoming'"
                  (click)="eventFilter.set('upcoming')"
                >
                  Upcoming
                </button>
                <button
                  class="filter-chip"
                  [class.active-chip]="eventFilter() === 'past'"
                  (click)="eventFilter.set('past')"
                >
                  Past
                </button>
              }
            </div>
            <div class="view-toggle">
              <button
                class="view-btn"
                [class.active]="eventView() === 'list'"
                (click)="eventView.set('list')"
                id="event-view-list"
              >
                List View
              </button>
              <button
                class="view-btn"
                [class.active]="eventView() === 'calendar'"
                (click)="eventView.set('calendar')"
                id="event-view-calendar"
              >
                Calendar View
              </button>
            </div>
          </div>
          <!-- Events grouped by date -->
          @if (eventView() === 'list') {
            @if (eventsLoader.state() === 'error') {
              <app-error-state
                [title]="errorTitle(eventsLoader.error())"
                [message]="eventsLoader.error()?.message ?? ''"
                [retrying]="eventsLoader.state() === 'loading'"
                (retry)="eventsLoader.reload()"
              ></app-error-state>
            } @else if (eventsLoader.state() === 'loading' && events().length === 0) {
              <app-skeleton [rows]="4" [cols]="3"></app-skeleton>
            } @else {
            <div class="event-groups">
              @for (g of eventGroups(); track g.dateIso) {
                <section class="event-group">
                  <header class="event-group-head">
                    <h3 class="event-group-date">{{ g.label }}</h3>
                    <span class="status-badge" [class]="'status-' + g.status">{{
                      eventStatusLabel(g.status)
                    }}</span>
                  </header>
                  <div class="task-table-wrap">
                    @for (e of g.events; track e) {
                      <div class="event-row" [class]="'event-row ev-' + e.color">
                        <div class="event-row-main">
                          <div class="event-row-title">{{ e.headerTitle }}@if (e.isActive === false) { <span class="ev-off">Hidden</span> }</div>
                          @if (e.description) {
                            <p class="event-row-desc">{{ e.description }}</p>
                          }
                        </div>
                        <div class="actions-cell">
                          <button *appCanWrite
                            class="action-btn"
                            title="Edit"
                            (click)="editEvent(e)"
                            aria-label="Edit"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor">
                              <path
                                d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                              />
                            </svg>
                          </button>
                          @if (e.isActive !== false) {
                            <button *appCanWrite type="button" class="action-btn" title="Notify residents" aria-label="Notify residents" (click)="openNotify(e)">
                              <svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-2.83-2h5.66A3 3 0 0110 18z" /></svg>
                            </button>
                          }
                          <button type="button" class="action-btn" title="History" aria-label="History" (click)="historyTarget.set({ type: AUDIT.event, id: e.id, title: e.headerTitle })">
                            <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.5 2.5a1 1 0 001.414-1.414L11 9.586V6z" clip-rule="evenodd" /></svg>
                          </button>
                          <button *appCanWrite
                            class="action-btn"
                            [title]="e.isActive === false ? 'Show in app' : 'Hide from app'"
                            [attr.aria-label]="e.isActive === false ? 'Show in app' : 'Hide from app'"
                            [attr.aria-pressed]="e.isActive !== false"
                            (click)="toggleEvent(e)"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 2a1 1 0 011 1v6a1 1 0 11-2 0V3a1 1 0 011-1zM5.05 5.05a1 1 0 011.414 1.414 5 5 0 107.072 0 1 1 0 011.414-1.414 7 7 0 11-9.9 0z" clip-rule="evenodd" /></svg>
                          </button>
                          <button *appCanWrite
                            class="action-btn danger"
                            title="Delete"
                            (click)="deleteEvent(e)"
                            aria-label="Delete"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor">
                              <path
                                fill-rule="evenodd"
                                d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                                clip-rule="evenodd"
                              />
                            </svg>
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                </section>
              }
              @if (events().length === 0 && !eventSearchQ().trim() && eventFilter() === 'all') {
                <app-empty-state
                  icon="calendar"
                  title="No events yet"
                  description="Create an event and it will show up on the calendar in the app."
                >
                  <button *appCanWrite class="btn-new-task" (click)="openNewEvent()">+ New Event</button>
                </app-empty-state>
              }
              @if (events().length === 0 && (eventSearchQ().trim() || eventFilter() !== 'all')) {
                <app-empty-state
                  icon="search"
                  title="No events found"
                  description="Nothing matches this search or filter right now."
                >
                  <button class="filter-chip" (click)="eventSearch.set(''); eventFilter.set('all')">
                    Show all events
                  </button>
                </app-empty-state>
              }
            </div>
            <app-pagination
              [total]="eventsTotal()"
              [page]="eventPage()"
              [pageSize]="PAGE_SIZE"
              (pageChange)="eventPage.set($event)"
            ></app-pagination>
            }
          }
          <!-- Calendar view -->
          @if (eventView() === 'calendar') {
            @if (monthEventsLoader.state() === 'error') {
              <app-error-state
                [title]="errorTitle(monthEventsLoader.error())"
                [message]="monthEventsLoader.error()?.message ?? ''"
                [retrying]="monthEventsLoader.state() === 'loading'"
                (retry)="monthEventsLoader.reload()"
              ></app-error-state>
            } @else if (monthEventsLoader.state() === 'loading' && monthEvents().length === 0) {
              <app-skeleton [rows]="5" [cols]="7"></app-skeleton>
            } @else {
            <div class="calendar-wrap">
              <div class="cal-grid">
                @for (d of dayHeaders; track d) {
                  <div class="cal-day-header" [attr.title]="d">
                    <span class="d-full">{{ d }}</span
                    ><span class="d-short">{{ d.slice(0, 3) }}</span>
                  </div>
                }
                @for (cell of eventCalendarCells(); track cell) {
                  <div
                    class="cal-cell"
                    [class.empty]="!cell.day"
                    [class.today]="cell.isToday"
                    [attr.role]="cell.day ? 'button' : null"
                    [attr.tabindex]="cell.day ? 0 : null"
                    [attr.aria-label]="
                      cell.day
                        ? months[calMonth()] +
                          ' ' +
                          cell.day +
                          ', ' +
                          cell.events.length +
                          (cell.events.length === 1 ? ' event' : ' events')
                        : null
                    "
                    (click)="openEventCell(cell)"
                    (keydown.enter)="openEventCell(cell)"
                  >
                    @if (cell.day) {
                      <span class="cal-date">{{ cell.day }}</span>
                    }
                    @for (e of cell.events.slice(0, 2); track e) {
                      <span class="cal-event-chip" [class]="'cal-event-chip ev-' + e.color">{{
                        e.headerTitle
                      }}</span>
                    }
                    @if (cell.events.length > 2) {
                      <span class="cal-event-more">+{{ cell.events.length - 2 }} more</span>
                    }
                    @if (cell.events.length) {
                      <div class="cal-task-dots cal-event-dots">
                        @for (e of cell.events; track e) {
                          <span
                            class="cal-task-dot"
                            [class]="'cal-task-dot ev-' + e.color"
                            [title]="e.headerTitle"
                          ></span>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
            }
          }
        }

        <!-- ─── People Tab ─── -->
        @if (activeTab() === 'people') {
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">People</h1>
              <p class="page-subtitle">
                Register the people who can be assigned tasks and notified.
              </p>
            </div>
            <app-account-bar></app-account-bar>
          </div>
          <div class="filter-bar" style="margin-bottom:1.5rem;">
            <div class="search-box" style="flex:1;max-width:480px;">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon">
                <path
                  fill-rule="evenodd"
                  d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                  clip-rule="evenodd"
                />
              </svg>
              <input
                type="text"
                placeholder="Search people by name, email, or phone number"
                [ngModel]="personSearch()"
                (ngModelChange)="personSearch.set($event)"
                class="search-input"
                id="person-search"
              />
            </div>
          </div>
          @if (peopleLoader.state() === 'error') {
            <app-error-state
              [title]="errorTitle(peopleLoader.error())"
              [message]="peopleLoader.error()?.message ?? ''"
              [retrying]="peopleLoader.state() === 'loading'"
              (retry)="peopleLoader.reload()"
            ></app-error-state>
          } @else if (peopleLoader.state() === 'loading' && peoplePage().length === 0) {
            <app-skeleton [rows]="4" [cols]="3"></app-skeleton>
          } @else {
          <div class="people-grid">
            @for (p of peoplePage(); track p.id) {
              <div class="person-card">
                <div class="person-card-top">
                  <div class="person-avatar">{{ p.initials }}</div>
                  <div class="person-card-actions">
                    <button *appCanWrite
                      class="person-action-btn"
                      title="Edit"
                      (click)="editPerson(p)"
                      aria-label="Edit"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                        />
                      </svg>
                    </button>
                    <button *appCanWrite
                      class="person-action-btn danger"
                      title="Remove"
                      (click)="removePerson(p)"
                      aria-label="Remove"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fill-rule="evenodd"
                          d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                          clip-rule="evenodd"
                        />
                      </svg>
                    </button>
                  </div>
                </div>
                <div class="person-info">
                  <div class="person-name">{{ p.name }}</div>
                  <div class="person-detail">{{ p.email }}</div>
                  <div class="person-detail">{{ p.phone }}</div>
                </div>
              </div>
            }
            <!-- Add Person placeholder card -->
            @if (peoplePage().length === 0 && personSearchQ().trim()) {
              <app-empty-state icon="search" title="No people found" description="Nothing matches your search." [compact]="true"></app-empty-state>
            }
            <div *appCanWrite
              class="person-card add-person-card"
              role="button"
              tabindex="0"
              (click)="openRegisterPerson()"
              (keydown.enter)="openRegisterPerson()"
              (keydown.space)="$event.preventDefault(); openRegisterPerson()"
            >
              <div class="add-person-icon">
                <svg viewBox="0 0 20 20" fill="currentColor">
                  <path
                    d="M8 9a3 3 0 100-6 3 3 0 000 6zM8 11a6 6 0 016 6H2a6 6 0 016-6zM16 7a1 1 0 10-2 0v1h-1a1 1 0 100 2h1v1a1 1 0 102 0v-1h1a1 1 0 100-2h-1V7z"
                  />
                </svg>
              </div>
              <span class="add-person-label">Click to Register Person</span>
            </div>
          </div>
          <app-pagination
            [total]="peopleTotal()"
            [page]="personPage()"
            [pageSize]="PEOPLE_PAGE_SIZE"
            (pageChange)="personPage.set($event)"
          ></app-pagination>
          }
        }

        <!-- ─── Settings Tab ─── -->
        @if (activeTab() === 'settings') {
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Settings</h1>
              <p class="page-subtitle">General preferences and notification delivery</p>
            </div>
            <app-account-bar></app-account-bar>
          </div>
          @if (settingsLoader.state() === 'error') {
            <app-error-state
              [title]="errorTitle(settingsLoader.error())"
              [message]="settingsLoader.error()?.message ?? ''"
              [retrying]="settingsLoader.state() === 'loading'"
              (retry)="settingsLoader.reload()"
            ></app-error-state>
          }
          <div class="settings-card">
            <h3 class="settings-section-title">Reminder Defaults</h3>
            <p class="settings-section-sub">Specify the reminder defaults that you'd like to use</p>
            <div class="settings-field-row">
              <div class="settings-field">
                <label class="settings-label" for="default-lead-time">Default lead time</label>
                <div class="settings-row-inline">
                  <input
                    type="number"
                    class="settings-input"
                    id="default-lead-time"
                    [(ngModel)]="settings.defaultLeadTime"
                    min="0"
                  
                [class.invalid]="fieldErrors()['defaultLeadTime']"/>
              @if (fieldErrors()['defaultLeadTime']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
                  <select
                    class="settings-select"
                    [(ngModel)]="settings.leadTimeUnit"
                    id="lead-time-unit"
                  >
                    <option value="minutes before">minutes before</option>
                    <option value="hours before">hours before</option>
                    <option value="days before">days before</option>
                  </select>
                </div>
              </div>
            </div>
            <div class="settings-field">
              <label class="settings-label" for="default-priority">Default Priority</label>
              <select
                class="settings-input"
                id="default-priority"
                [(ngModel)]="settings.defaultPriority"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div class="settings-save-row">
              <button *appCanWrite class="btn-save-settings" (click)="saveSettings()" [appBusy]="saving()" [disabled]="saving()">Save</button>
            </div>
          </div>
        }
      </main>
    </div>

    <!-- ══════════════════════════════════════
    EVENT DAY PREVIEW MODAL
    ══════════════════════════════════════ -->
    @if (eventDayIso()) {
      <div class="modal-backdrop" (click)="closeEventDay($event)">
        <div class="modal-panel" id="event-day-modal" appDialog (dialogClose)="closeEventDay(null)">
          <div class="cal-preview-header">
            <h2 class="modal-title" style="margin-bottom:0">{{ eventDayLabel() }}</h2>
            <button
              class="cal-preview-close"
              (click)="closeEventDay(null)"
              title="Close"
              aria-label="Close"
            >
              <svg viewBox="0 0 20 20" fill="currentColor">
                <path
                  fill-rule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L10 8.586 4.293 5.707a1 1 0 010-1.414z"
                  clip-rule="evenodd"
                />
              </svg>
            </button>
          </div>
          <p class="cal-preview-count">
            {{ eventDayList().length }} event{{ eventDayList().length !== 1 ? 's' : '' }}
          </p>
          <div class="cal-preview-list">
            @for (e of eventDayList(); track e) {
              <div class="event-row" [class]="'event-row ev-' + e.color">
                <div class="event-row-main">
                  <div class="event-row-title">{{ e.headerTitle }}@if (e.isActive === false) { <span class="ev-off">Hidden</span> }</div>
                  @if (e.description) {
                    <p class="event-row-desc">{{ e.description }}</p>
                  }
                </div>
                <div class="actions-cell">
                  <button *appCanWrite
                    class="action-btn"
                    title="Edit"
                    (click)="editEventFromDay(e)"
                    aria-label="Edit"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor">
                      <path
                        d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                      />
                    </svg>
                  </button>
                  @if (e.isActive !== false) {
                    <button *appCanWrite type="button" class="action-btn" title="Notify residents" aria-label="Notify residents" (click)="openNotify(e)">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-2.83-2h5.66A3 3 0 0110 18z" /></svg>
                    </button>
                  }
                  <button type="button" class="action-btn" title="History" aria-label="History" (click)="historyTarget.set({ type: AUDIT.event, id: e.id, title: e.headerTitle })">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.5 2.5a1 1 0 001.414-1.414L11 9.586V6z" clip-rule="evenodd" /></svg>
                  </button>
                  <button *appCanWrite
                    class="action-btn"
                    [title]="e.isActive === false ? 'Show in app' : 'Hide from app'"
                    [attr.aria-label]="e.isActive === false ? 'Show in app' : 'Hide from app'"
                    [attr.aria-pressed]="e.isActive !== false"
                    (click)="toggleEvent(e)"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 2a1 1 0 011 1v6a1 1 0 11-2 0V3a1 1 0 011-1zM5.05 5.05a1 1 0 011.414 1.414 5 5 0 107.072 0 1 1 0 011.414-1.414 7 7 0 11-9.9 0z" clip-rule="evenodd" /></svg>
                  </button>
                  <button *appCanWrite
                    class="action-btn danger"
                    title="Delete"
                    (click)="deleteEvent(e)"
                    aria-label="Delete"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fill-rule="evenodd"
                        d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                        clip-rule="evenodd"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            }
          </div>
          <div class="modal-footer">
            <button *appCanWrite class="btn-save" (click)="addEventOnDay()" id="add-event-day-btn">
              ADD EVENT
            </button>
          </div>
        </div>
      </div>
    }

    <!-- ══════════════════════════════════════
    EVENT MODAL
    ══════════════════════════════════════ -->
    @if (showEventModal) {
      <div class="modal-backdrop" (click)="closeEventModal($event)">
        <div class="modal-panel" id="event-modal" appDialog (dialogClose)="closeEventModal(null)">
          <h2 class="modal-title">{{ editingEventId ? 'Edit Event' : 'New Event' }}</h2>
          <div class="form-field">
            <label class="form-label" for="event-title-input">Event title</label>
            <input
              type="text"
              id="event-title-input"
              class="form-input"
              maxlength="100"
              placeholder="e.g. Scholars Orientation"
              [(ngModel)]="eventForm.headerTitle"
            
                [class.invalid]="fieldErrors()['headerTitle']"
                [maxlength]="limits.eventTitle"/>
              @if (fieldErrors()['headerTitle']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <label class="form-label" for="event-date-input">Date</label>
            <input
              type="date"
              id="event-date-input"
              class="form-input"
              [(ngModel)]="eventForm.date"
            
                [class.invalid]="fieldErrors()['date']"/>
              @if (fieldErrors()['date']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <label class="form-label" for="event-desc-input">Description</label>
            <textarea
              id="event-desc-input"
              class="form-input form-textarea"
              maxlength="500"
              placeholder="What is this event about?"
              [(ngModel)]="eventForm.description"
            
                [class.invalid]="fieldErrors()['description']"
                [maxlength]="limits.eventDescription"></textarea>
              @if (fieldErrors()['description']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <span class="form-label" id="event-color-label">Color tag</span>
            <div class="color-swatches" role="radiogroup" aria-labelledby="event-color-label">
              @for (c of eventColors; track c) {
                <button
                  type="button"
                  class="color-swatch"
                  [class]="'color-swatch ev-' + c.id"
                  [class.selected]="eventForm.color === c.id"
                  role="radio"
                  [attr.aria-checked]="eventForm.color === c.id"
                  [attr.aria-label]="c.label"
                  [title]="c.label"
                  (click)="eventForm.color = c.id"
                ></button>
              }
            </div>
          </div>
          @if (formError()) {
            <p class="form-error">{{ formError() }}</p>
          }
          <div class="modal-footer">
            <button class="btn-cancel" (click)="closeEventModal(null)" id="cancel-event-btn" [disabled]="saving()">
              CANCEL
            </button>
            <button class="btn-save" (click)="saveEvent()" id="save-event-btn" [appBusy]="saving()" [disabled]="saving()">
              {{ editingEventId ? 'SAVE CHANGES' : 'SAVE EVENT' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- ══════════════════════════════════════
    NEW TASK MODAL
    ══════════════════════════════════════ -->
    @if (showNewTask) {
      <div class="modal-backdrop" (click)="closeNewTask($event)">
        <div class="modal-panel" id="new-task-modal" appDialog (dialogClose)="closeNewTask(null)">
          <h2 class="modal-title">{{ editingTaskId ? 'Edit Task' : 'New Task' }}</h2>
          <div class="form-field">
            <label class="form-label" for="task-title-input">Task title</label>
            <input
              type="text"
              id="task-title-input"
              class="form-input"
              placeholder="e.g. Follow up Meeting"
              [(ngModel)]="newTaskForm.title"
            
                [class.invalid]="fieldErrors()['title']"
                [maxlength]="limits.taskTitle"/>
              @if (fieldErrors()['title']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <label class="form-label" for="task-notes-input">Notes</label>
            <textarea
              id="task-notes-input"
              class="form-input form-textarea"
              placeholder="Task description"
              [(ngModel)]="newTaskForm.notes"
            
                [class.invalid]="fieldErrors()['notes']"
                [maxlength]="limits.taskNotes"></textarea>
              @if (fieldErrors()['notes']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="task-date-input">Date</label>
              <input
                type="date"
                id="task-date-input"
                class="form-input"
                [(ngModel)]="newTaskForm.date"
              
                [class.invalid]="fieldErrors()['dateIso']"/>
              @if (fieldErrors()['dateIso']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
            <div class="form-field">
              <label class="form-label" for="task-time-input">Time</label>
              <input
                type="time"
                id="task-time-input"
                class="form-input"
                [(ngModel)]="newTaskForm.time"
              
                [class.invalid]="fieldErrors()['time']"/>
              @if (fieldErrors()['time']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="task-assign-input">Assigned to</label>
            <select
              id="task-assign-input"
              class="form-input"
              [(ngModel)]="newTaskForm.assignedToId"
            
                [class.invalid]="fieldErrors()['assignedToId']">
              <option value="">Select person...</option>
              @for (p of people(); track p) {
                <option [value]="p.id">{{ p.name }}</option>
              }
            </select>
              @if (fieldErrors()['assignedToId']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <label class="form-label">Priority</label>
            <div class="priority-group">
              <button
                type="button"
                class="priority-btn low"
                [class.active]="newTaskForm.priority === 'low'"
                (click)="newTaskForm.priority = 'low'"
                id="priority-low"
              >
                Low
              </button>
              <button
                type="button"
                class="priority-btn medium"
                [class.active]="newTaskForm.priority === 'medium'"
                (click)="newTaskForm.priority = 'medium'"
                id="priority-medium"
              >
                Medium
              </button>
              <button
                type="button"
                class="priority-btn high"
                [class.active]="newTaskForm.priority === 'high'"
                (click)="newTaskForm.priority = 'high'"
                id="priority-high"
              >
                High
              </button>
            </div>
          </div>
          @if (formError()) {
            <p class="form-error">{{ formError() }}</p>
          }
          <div class="modal-footer">
            <button class="btn-cancel" (click)="closeNewTask(null)" id="cancel-task-btn" [disabled]="saving()">
              CANCEL
            </button>
            <button class="btn-save" (click)="saveTask()" id="save-task-btn" [appBusy]="saving()" [disabled]="saving()">
              {{ editingTaskId ? 'SAVE CHANGES' : 'SAVE TASK' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- ══════════════════════════════════════
    REGISTER PERSON MODAL
    ══════════════════════════════════════ -->
    @if (showRegisterPerson) {
      <div class="modal-backdrop" (click)="closeRegisterPerson($event)">
        <div
          class="modal-panel"
          id="register-person-modal"
          appDialog
          (dialogClose)="closeRegisterPerson(null)"
        >
          <h2 class="modal-title">{{ editingPersonId ? 'Edit Person' : 'Register Person' }}</h2>
          <div class="form-field">
            <label class="form-label" for="person-fullname">Full name</label>
            <input
              type="text"
              id="person-fullname"
              class="form-input"
              placeholder="e.g. Juan Dela Cruz"
              [(ngModel)]="newPersonForm.fullName"
            
                [class.invalid]="fieldErrors()['name']"
                [maxlength]="limits.personName"/>
              @if (fieldErrors()['name']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <label class="form-label" for="person-email">Email</label>
            <input
              type="email"
              id="person-email"
              class="form-input"
              placeholder="name@email.com"
              [(ngModel)]="newPersonForm.email"
            
                [class.invalid]="fieldErrors()['email']"
                [maxlength]="limits.email"/>
              @if (fieldErrors()['email']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <label class="form-label" for="person-phone">Phone number</label>
            <input
              type="tel"
              id="person-phone"
              class="form-input"
              placeholder="+639xxxxxxxxx"
              [(ngModel)]="newPersonForm.phone"
            
                [class.invalid]="fieldErrors()['phone']"/>
              @if (fieldErrors()['phone']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          <div class="form-field">
            <label class="form-label">Delivery settings</label>
            <p class="form-help">Enable/disable items</p>
            <div class="toggle-row">
              <span class="toggle-label">Email Push Notifications</span>
              <label class="toggle-switch">
                <input
                  type="checkbox"
                  [(ngModel)]="newPersonForm.emailNotifications"
                  id="email-notif-toggle"
                />
                <span class="toggle-slider"></span>
              </label>
            </div>
            <div class="toggle-row">
              <span class="toggle-label">Phone Push Notifications</span>
              <label class="toggle-switch">
                <input
                  type="checkbox"
                  [(ngModel)]="newPersonForm.phoneNotifications"
                  id="phone-notif-toggle"
                />
                <span class="toggle-slider"></span>
              </label>
            </div>
          </div>
          <button *appCanWrite class="btn-test" (click)="testNotifications()" id="test-notif-btn">TEST</button>
          <p class="form-help" style="text-align:center;margin-top:0.4rem;">
            Remember: Test Notifications before Registration
          </p>
          @if (formError()) {
            <p class="form-error">{{ formError() }}</p>
          }
          <div class="modal-footer">
            <button class="btn-cancel" (click)="closeRegisterPerson(null)" id="cancel-person-btn" [disabled]="saving()">
              CANCEL
            </button>
            <button class="btn-save" (click)="savePerson()" id="register-person-btn" [appBusy]="saving()" [disabled]="saving()">
              {{ editingPersonId ? 'SAVE CHANGES' : 'REGISTER' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- ══════════════════════════════════════
    CALENDAR DAY PREVIEW MODAL
    ══════════════════════════════════════ -->
    @if (showCalDayPreview) {
      <div class="modal-backdrop" (click)="closeCalDayPreview($event)">
        <div
          class="modal-panel"
          id="cal-day-preview-modal"
          appDialog
          (dialogClose)="closeCalDayPreview(null)"
        >
          <div class="cal-preview-header">
            <h2 class="modal-title" style="margin-bottom:0">{{ calPreviewLabel }}</h2>
            <button
              class="cal-preview-close"
              (click)="closeCalDayPreview(null)"
              title="Close"
              aria-label="Close"
            >
              <svg viewBox="0 0 20 20" fill="currentColor">
                <path
                  fill-rule="evenodd"
                  d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                  clip-rule="evenodd"
                />
              </svg>
            </button>
          </div>
          <p class="cal-preview-count">
            {{ calPreviewTasks.length }} task{{ calPreviewTasks.length !== 1 ? 's' : '' }} scheduled
          </p>
          <div class="cal-preview-list">
            @for (t of calPreviewTasks; track t) {
              <div class="cal-preview-item">
                <div class="task-dot" [class]="'dot-' + t.priority" style="flex-shrink:0"></div>
                <div class="cal-preview-item-body">
                  <div class="task-name">{{ t.title }}</div>
                  <div class="task-sub">{{ t.timeLabel }} · {{ t.assignedTo }}</div>
                </div>
                <span class="status-badge" [class]="'status-' + t.status">{{
                  getStatusLabel(t.status)
                }}</span>
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
  styleUrl: './scheduling.component.scss',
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
    {
      id: 'schedule',
      label: 'Schedule & Task',
      shortLabel: 'Tasks',
      iconPath: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
      iconPath2: 'M8 2v4M16 2v4M4 10h16M8 14h2M14 14h2',
    },
    {
      id: 'events',
      label: 'Events',
      shortLabel: 'Events',
      iconPath: 'm3 11 18-5v12L3 14v-3z',
      iconPath2: 'M11.6 16.8a3 3 0 1 1-5.8-1.6',
    },
    {
      id: 'people',
      label: 'People',
      shortLabel: 'People',
      iconPath: 'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2',
      iconPath2:
        'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM21 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    },
    {
      id: 'settings',
      label: 'Settings',
      shortLabel: 'Settings',
      iconPath: 'M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3',
      iconPath2: 'M14 2v4M8 10v4M16 18v4',
    },
  ];

  activeTab = signal<ActiveTab>('schedule');
  viewMode = signal<ViewMode>(readEnumParam(this.route, 'view', ['list', 'calendar'] as const, 'list'));
  taskSearch = signal(readParam(this.route, 'q') ?? '');
  personSearch = signal(readParam(this.route, 'pq') ?? '');
  listFilter = signal<'all' | 'upcoming' | 'overdue' | 'completed'>(
    readEnumParam(this.route, 'status', ['all', 'upcoming', 'overdue', 'completed'] as const, 'all'),
  );
  calMonth = signal(new Date().getMonth());
  calYear = signal(new Date().getFullYear());
  showNewTask = false;
  showRegisterPerson = false;
  editingTaskId: string | null = null;
  editingPersonId: string | null = null;
  readonly formError = signal('');
  readonly fieldErrors = signal<FieldErrors>({});
  readonly saving = signal(false);
  /** The record whose change history is open. */
  readonly historyTarget = signal<HistoryTarget | null>(null);
  readonly AUDIT = AUDIT_ENTITY;

  /* Notify residents about an event (push to the mobile app) */
  private readonly notifications = inject(NotificationApiService);
  readonly notifyEvent = signal<EventRecord | null>(null);
  readonly notifyDevices = signal<number | null>(null);
  readonly notifySending = signal(false);
  readonly notifyError = signal('');
  notifyTitle = '';
  notifyMessage = '';
  openNotify(e: EventRecord): void {
    const when = e.date ? new Date(`${e.date}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
    this.notifyTitle = e.headerTitle;
    this.notifyMessage = [when, e.description].filter(Boolean).join(' — ');
    this.notifyError.set('');
    this.notifyDevices.set(null);
    this.notifyEvent.set(e);
    this.notifications.deviceCount().pipe(take(1)).subscribe((n) => { this.notifyDevices.set(n); this.cdr.markForCheck(); });
  }
  closeNotify(): void {
    if (!this.notifySending()) this.notifyEvent.set(null);
  }
  sendNotify(): void {
    const e = this.notifyEvent();
    const title = this.notifyTitle.trim();
    const message = this.notifyMessage.trim();
    if (!e || this.notifySending()) return;
    if (!title || !message) { this.notifyError.set('Add a title and a message.'); return; }
    if (title.length > 100) { this.notifyError.set('Keep the title under 100 characters.'); return; }
    if (message.length > 500) { this.notifyError.set('Keep the message under 500 characters.'); return; }
    this.notifySending.set(true);
    this.notifyError.set('');
    this.notifications.broadcast({ title, message, data: { eventId: e.id } }).pipe(
      take(1),
      finalize(() => { this.notifySending.set(false); this.cdr.markForCheck(); })
    ).subscribe({
      next: () => { this.notifyEvent.set(null); this.flash('Notification sent.'); },
      error: (err) => this.notifyError.set(toApiError(err).message),
    });
  }

  readonly limits = SCHED_LIMITS;
  readonly months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  readonly years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 1 + i);
  readonly dayHeaders = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];

  /* ─── Helpers ─── */
  private readonly localIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  private idSeq = 0;
  private uid(): string {
    return `${Date.now()}-${++this.idSeq}`;
  }
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private flash(msg: string, kind: 'success' | 'error' | 'warning' | 'info' = 'success'): void {
    this.toast.show(kind, msg);
  }
  private dateLabel(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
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
  private validEmail(v: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }
  private validPhone(v: string): boolean {
    return /^(\+63|63|0)9\d{9}$/.test(v.replace(/[\s\-()]/g, ''));
  }

  private leadTimeMs(s: { defaultLeadTime: number; leadTimeUnit: string }): number {
    const unit = s.leadTimeUnit;
    const n = s.defaultLeadTime;
    if (unit.includes('minute')) return n * 60_000;
    if (unit.includes('hour')) return n * 3_600_000;
    if (unit.includes('day')) return n * 86_400_000;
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
  private readonly savedSettings = signal<{
    defaultLeadTime: number;
    leadTimeUnit: string;
    defaultPriority: TaskPriority;
  }>({
    defaultLeadTime: 0,
    leadTimeUnit: 'minutes before',
    defaultPriority: 'low',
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
      priority: this.savedSettings().defaultPriority,
    };
  }
  newPersonForm: NewPersonForm = this.blankPersonForm();
  blankPersonForm(): NewPersonForm {
    return {
      fullName: '',
      email: '',
      phone: '',
      emailNotifications: true,
      phoneNotifications: true,
    };
  }

  /* ─── Data ─── */
  // TODO(backend): no API contract exists yet for Scheduling tasks/people (see BACKEND_NOTES / LOOSE_ENDS).
  readonly notifLog = signal<NotifLogEntry[]>([]);

  /* ─── Events ─── */
  // TODO(backend): GET /events and GET /events/:id are what the app reads; creating, editing and deleting here
  // need POST /events, PUT /events/:id and DELETE /events/:id (see BACKEND_NEEDS.md, section 3).
  /** One page of events for the list view (the calendar and highlights load their own data). */
  readonly events = signal<EventRecord[]>([]);
  readonly eventsTotal = signal(0);
  eventSearch = signal(readParam(this.route, 'eq') ?? '');
  eventFilter = signal<EventFilter>(readEnumParam(this.route, 'estatus', ['all', 'today', 'upcoming', 'past'] as const, 'all'));
  eventView = signal<'list' | 'calendar'>(readEnumParam(this.route, 'eview', ['list', 'calendar'] as const, 'list'));
  /** The date whose events are open in the calendar day preview (yyyy-mm-dd), or null when closed. */
  eventDayIso = signal<string | null>(null);
  showEventModal = false;
  editingEventId: string | null = null;
  eventForm: NewEventForm = this.blankEventForm();
  readonly eventColors = EVENT_COLORS;
  /** New events cycle through the palette, so a fresh calendar is colorful without any extra clicks. */
  blankEventForm(): NewEventForm {
    const color = EVENT_COLORS[this.eventsTotal() % EVENT_COLORS.length].id;
    return { headerTitle: '', description: '', date: this.localIso(new Date()), color };
  }

  /* ─── Data (all of it comes from SchedulingApiService) ─── */
  private readonly api = inject(SchedulingApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly PAGE_SIZE = 10;
  readonly PEOPLE_PAGE_SIZE = 12;

  /** Search boxes wait 300ms after typing stops before asking the server. */
  readonly taskSearchQ = debounced(this.taskSearch);
  readonly personSearchQ = debounced(this.personSearch);
  readonly eventSearchQ = debounced(this.eventSearch);

  readonly taskPage = signal(readPage(this.route, 'page'));
  readonly personPage = signal(readPage(this.route, 'pp'));
  readonly eventPage = signal(readPage(this.route, 'ep'));
  /** Back to page 1 whenever a search or filter changes (but not on first load, and not when the URL itself changed the list). */
  private firstReset = { tasks: true, people: true, events: true };
  private resetPage(list: 'tasks' | 'people' | 'events', page: { set(n: number): void }): void {
    if (this.firstReset[list]) {
      this.firstReset[list] = false;
      return;
    }
    if (this.urlTasks.restoring || this.urlPeople.restoring || this.urlEvents.restoring) return;
    page.set(1);
  }
  private readonly resetTaskPage = effect(() => {
    this.taskSearchQ();
    this.listFilter();
    untracked(() => this.resetPage('tasks', this.taskPage));
  });
  private readonly resetPersonPage = effect(() => {
    this.personSearchQ();
    untracked(() => this.resetPage('people', this.personPage));
  });
  private readonly resetEventPage = effect(() => {
    this.eventSearchQ();
    this.eventFilter();
    untracked(() => this.resetPage('events', this.eventPage));
  });

  /** Search, page, filters and list/calendar view live in the address bar: refresh, Back and shared links keep the view. */
  private readonly urlTasks = bindUrlState(
    this.route,
    [
      { key: 'view', get: () => this.viewMode(), set: (v) => this.viewMode.set(v === 'calendar' ? 'calendar' : 'list'), default: 'list' },
      { key: 'q', get: () => this.taskSearchQ(), set: (v) => this.taskSearch.set(v ?? ''), default: '' },
      { key: 'page', get: () => this.taskPage(), set: (v) => this.taskPage.set(toPage(v)), default: 1 },
      {
        key: 'status',
        get: () => this.listFilter(),
        set: (v) => this.listFilter.set(v === 'upcoming' || v === 'overdue' || v === 'completed' ? v : 'all'),
        default: 'all',
      },
    ],
    () => this.activeTab() === 'schedule',
  );
  private readonly urlEvents = bindUrlState(
    this.route,
    [
      { key: 'eview', get: () => this.eventView(), set: (v) => this.eventView.set(v === 'calendar' ? 'calendar' : 'list'), default: 'list' },
      { key: 'eq', get: () => this.eventSearchQ(), set: (v) => this.eventSearch.set(v ?? ''), default: '' },
      { key: 'ep', get: () => this.eventPage(), set: (v) => this.eventPage.set(toPage(v)), default: 1 },
      {
        key: 'estatus',
        get: () => this.eventFilter(),
        set: (v) => this.eventFilter.set(v === 'today' || v === 'upcoming' || v === 'past' ? v : 'all'),
        default: 'all',
      },
    ],
    () => this.activeTab() === 'events',
  );
  private readonly urlPeople = bindUrlState(
    this.route,
    [
      { key: 'pq', get: () => this.personSearchQ(), set: (v) => this.personSearch.set(v ?? ''), default: '' },
      { key: 'pp', get: () => this.personPage(), set: (v) => this.personPage.set(toPage(v)), default: 1 },
    ],
    () => this.activeTab() === 'people',
  );

  /** First and last day of the month shown on the calendars. */
  private readonly monthWindow = computed(() => {
    const y = this.calYear();
    const m = this.calMonth();
    const mm = String(m + 1).padStart(2, '0');
    const last = new Date(y, m + 1, 0).getDate();
    return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(last).padStart(2, '0')}` };
  });

  // People: one page for the cards, and everyone for the "assign to" list and task names
  readonly people = signal<Person[]>([]);
  readonly peoplePage = signal<Person[]>([]);
  readonly peopleTotal = signal(0);
  readonly peopleLoader = createLoader(
    computed<PageQuery>(() => ({
      page: this.personPage(),
      pageSize: this.PEOPLE_PAGE_SIZE,
      search: this.personSearchQ().trim(),
    })),
    (q) => this.api.listPeople(q),
    (r) => {
      this.peoplePage.set(r.items);
      this.peopleTotal.set(r.total);
      if (r.items.length === 0 && r.total > 0 && this.personPage() > 1) this.personPage.set(r.totalPages);
    },
  );
  private readonly peopleAllLoader = createLoader(
    signal<PageQuery>({ page: 1, pageSize: 100 }),
    (q) => this.api.listPeople(q),
    (r) => this.people.set(r.items),
  );

  // Tasks: a page for the list view, the visible month for the calendar, and what is coming up for reminders
  private readonly rawListTasks = signal<StoredTask[]>([]);
  readonly tasksTotal = signal(0);
  readonly listLoader = createLoader(
    computed<PageQuery>(() => ({
      page: this.taskPage(),
      pageSize: this.PAGE_SIZE,
      search: this.taskSearchQ().trim(),
      filters: { status: this.listFilter() === 'all' ? '' : this.listFilter() },
    })),
    (q) => this.api.listTasks(q),
    (r) => {
      this.rawListTasks.set(r.items);
      this.tasksTotal.set(r.total);
      if (r.items.length === 0 && r.total > 0 && this.taskPage() > 1) this.taskPage.set(r.totalPages);
    },
  );
  private readonly rawMonthTasks = signal<StoredTask[]>([]);
  readonly monthTasksLoader = createLoader(
    computed<PageQuery>(() => ({ page: 1, pageSize: 100, filters: this.monthWindow() })),
    (q) => this.api.listTasks(q),
    (r) => this.rawMonthTasks.set(r.items),
  );
  private readonly rawUpcomingTasks = signal<StoredTask[]>([]);
  private readonly upcomingLoader = createLoader(
    signal<PageQuery>({ page: 1, pageSize: 100, filters: { status: 'upcoming' } }),
    (q) => this.api.listTasks(q),
    (r) => this.rawUpcomingTasks.set(r.items),
  );

  // Events: a page for the list, the visible month for the calendar, and the "today / up next" cards
  readonly eventsLoader = createLoader(
    computed<PageQuery>(() => ({
      page: this.eventPage(),
      pageSize: this.PAGE_SIZE,
      search: this.eventSearchQ().trim(),
      filters: { status: this.eventFilter() === 'all' ? '' : this.eventFilter() },
    })),
    (q) => this.api.listEvents(q),
    (r) => {
      this.events.set(r.items);
      this.eventsTotal.set(r.total);
      if (r.items.length === 0 && r.total > 0 && this.eventPage() > 1) this.eventPage.set(r.totalPages);
    },
  );
  readonly monthEvents = signal<EventRecord[]>([]);
  readonly monthEventsLoader = createLoader(
    computed<PageQuery>(() => ({
      page: 1,
      pageSize: 100,
      search: this.eventSearchQ().trim(),
      filters: this.monthWindow(),
    })),
    (q) => this.api.listEvents(q),
    (r) => this.monthEvents.set(r.items),
  );
  readonly currentEvents = signal<EventRecord[]>([]);
  readonly upcomingEvents = signal<EventRecord[]>([]);
  private readonly highlightsLoader = createLoader(
    signal(0),
    () => this.api.eventHighlights(),
    (h: EventHighlights) => {
      this.currentEvents.set(h.today);
      this.upcomingEvents.set(h.upcoming);
    },
  );

  // Settings
  readonly settingsLoader = createLoader(
    signal(0),
    () => this.api.getSettings(),
    (v) => {
      this.savedSettings.set(v);
      this.settings = { ...v };
      this.cdr.markForCheck();
    },
  );

  errorTitle(e: ApiError | null): string {
    switch (e?.kind) {
      case 'offline': return "You're offline";
      case 'timeout': return 'Taking too long';
      case 'unauthorized': return 'Session expired';
      case 'forbidden': return 'Access denied';
      case 'not-found': return 'Not found';
      case 'server': return 'Server error';
      default: return "Couldn't load this";
    }
  }
  clearTaskFilters(): void {
    this.taskSearch.set('');
    this.listFilter.set('all');
  }

  private refreshTasks(): void {
    this.listLoader.reload();
    this.monthTasksLoader.reload();
    this.upcomingLoader.reload();
    this.peopleLoader.reload();
    this.peopleAllLoader.reload();
  }
  private refreshPeople(): void {
    this.peopleLoader.reload();
    this.peopleAllLoader.reload();
  }
  private refreshEvents(): void {
    this.eventsLoader.reload();
    this.monthEventsLoader.reload();
    this.highlightsLoader.reload();
  }

  /**
   * One save path for every form and delete: locks the buttons while the request runs (no double
   * posts), puts server field errors on their inputs, and toasts everything else.
   */
  private submit<T>(call: Observable<MutationResult<T>>, onOk: (r: MutationResult<T>) => void): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.formError.set('');
    this.fieldErrors.set({});
    this.fieldErrors.set({});
    call.pipe(take(1), finalize(() => { this.saving.set(false); this.cdr.markForCheck(); })).subscribe({
      next: (r) => {
        onOk(r);
        this.flash(r.message);
      },
      error: (e) => {
        const err = toApiError(e);
        if (err.kind === 'validation') {
          this.fieldErrors.set(err.fieldErrors);
          if (!Object.keys(err.fieldErrors).length) this.formError.set(err.message);
        } else {
          this.flash(err.message, 'error');
        }
      },
    });
  }

  private logNotif(event: NotifEvent, title: string, person: string, taskId?: string): void {
    const datetime = new Date().toLocaleString('en-US', {
      month: 'short', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit',
    });
    this.notifLog.update((l) => [{ id: this.uid(), taskId, title, person, datetime, event }, ...l]);
  }

  /** Today's date, kept current by the same clock that drives task status. */
  private readonly todayIso = computed(() => this.localIso(new Date(this.now())));

  private eventStatus(iso: string, today: string): EventStatus {
    return iso === today ? 'today' : iso > today ? 'upcoming' : 'past';
  }
  eventStatusLabel(s: EventStatus): string {
    return s === 'today' ? 'Today' : s === 'upcoming' ? 'Upcoming' : 'Past';
  }
  eventDateShort(iso: string): string {
    return this.dateLabel(iso);
  }
  private eventDayLabelFor(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
  private readonly byTitle = (a: EventRecord, b: EventRecord) =>
    a.headerTitle.localeCompare(b.headerTitle);

  /** Search + filter result grouped by date: today and later first (soonest on top), then past dates (latest on top). */
  readonly eventGroups = computed<EventGroup[]>(() => {
    const f = this.eventFilter();
    const today = this.todayIso();
    const byDate = new Map<string, EventRecord[]>();
    for (const e of this.events()) {
      if (f !== 'all' && this.eventStatus(e.date, today) !== f) continue;
      const list = byDate.get(e.date);
      if (list) list.push(e);
      else byDate.set(e.date, [e]);
    }
    const dates = [...byDate.keys()];
    const ahead = dates.filter((d) => d >= today).sort();
    const behind = dates
      .filter((d) => d < today)
      .sort()
      .reverse();
    return [...ahead, ...behind].map((d) => ({
      dateIso: d,
      label: this.eventDayLabelFor(d),
      status: this.eventStatus(d, today),
      events: [...byDate.get(d)!].sort(this.byTitle),
    }));
  });

  /** Month grid for the calendar view (same month / year as the task calendar). */
  readonly eventCalendarCells = computed(() => {
    const year = this.calYear();
    const month = this.calMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = this.todayIso();
    const all = this.monthEvents();
    const cells: { day: number | null; iso: string; isToday: boolean; events: EventRecord[] }[] =
      [];
    for (let i = 0; i < firstDay; i++)
      cells.push({ day: null, iso: '', isToday: false, events: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({
        day: d,
        iso,
        isToday: iso === today,
        events: all.filter((e) => e.date === iso).sort(this.byTitle),
      });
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
    return iso
      ? this.monthEvents()
          .filter((e) => e.date === iso)
          .sort(this.byTitle)
      : [];
  });
  readonly eventDayLabel = computed(() => {
    const iso = this.eventDayIso();
    return iso ? this.eventDayLabelFor(iso) : '';
  });
  closeEventDay(event: MouseEvent | null): void {
    if (!event || (event.target as HTMLElement).classList.contains('modal-backdrop'))
      this.eventDayIso.set(null);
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
    this.formError.set('');
    this.fieldErrors.set({});
    this.showEventModal = true;
  }
  editEvent(e: EventRecord): void {
    this.editingEventId = e.id;
    this.formError.set('');
    this.fieldErrors.set({});
    this.eventForm = {
      headerTitle: e.headerTitle,
      description: e.description,
      date: e.date,
      color: e.color,
    };
    this.showEventModal = true;
  }
  closeEventModal(event: MouseEvent | null): void {
    if (this.saving()) return;
    if (!event || (event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.showEventModal = false;
    }
  }
  saveEvent(): void {
    const f = this.eventForm;
    const title = f.headerTitle.trim();
    const errors: FieldErrors = {};
    if (!title) errors['headerTitle'] = ['Please enter an event title.'];
    else if (title.length > SCHED_LIMITS.eventTitle)
      errors['headerTitle'] = [`Keep this under ${SCHED_LIMITS.eventTitle} characters.`];
    if (f.description.length > SCHED_LIMITS.eventDescription)
      errors['description'] = [`Keep this under ${SCHED_LIMITS.eventDescription} characters.`];
    if (!f.date) errors['date'] = ['Please select a date.'];
    if (Object.keys(errors).length) {
      this.fieldErrors.set(errors);
      return;
    }
    const data = { headerTitle: title, description: f.description.trim(), date: f.date, color: f.color };
    const id = this.editingEventId;
    this.submit(id ? this.api.updateEvent(id, data) : this.api.createEvent(data), () => {
      this.showEventModal = false;
      this.editingEventId = null;
      if (!id) this.eventPage.set(1);
      this.refreshEvents();
    });
  }
  toggleEvent(e: EventRecord): void {
    this.submit(this.api.setEventActive(e, e.isActive === false), () => this.refreshEvents());
  }
  async deleteEvent(e: EventRecord): Promise<void> {
    const ok = await this.confirm.danger({
      title: 'Delete event?',
      message: `Delete "${e.headerTitle}"? It will no longer appear in the app.`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete event',
    });
    if (!ok) return;
    this.submit(this.api.deleteEvent(e.id), () => {
      const day = this.eventDayIso();
      if (day && !this.monthEvents().some((x) => x.id !== e.id && x.date === day)) this.eventDayIso.set(null);
      this.refreshEvents();
    });
  }

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    effect(() => {
      const now = this.now(); // reactive dependency
      const settings = this.savedSettings();
      const tasks = this.rawUpcomingTasks();
      const people = new Map(this.people().map((p) => [p.id, p]));
      const sent = this._sentReminders();

      const leadMs = this.leadTimeMs(settings); // helper below
      if (leadMs <= 0) return;

      for (const task of tasks) {
        if (task.done) continue;
        const dueAt = this.dueAt(task.dateIso, task.time);
        const timeUntil = dueAt - now;
        if (timeUntil > 0 && timeUntil <= leadMs && !sent.has(task.id)) {
          const person = people.get(task.assignedToId);
          const smsSent = !!person?.phoneNotifications && !!person?.phone;
          const emailSent = !!person?.emailNotifications && !!person?.email;
          const label = this.formatLeadLabel(settings); // e.g. "3 minutes"
          const datetime = new Date().toLocaleString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          });
          this.notifLog.update((l) => [
            {
              id: this.uid(),
              taskId: task.id,
              title: task.title,
              person: person?.name ?? 'Unassigned',
              datetime,
              event: 'reminder',
              smsSent,
              emailSent,
              reminderLabel: label, // store for display
            },
            ...l,
          ]);
          this._sentReminders.update((s) => new Set([...s, task.id]));
        }
      }
    });
  }

  /* ─── Computed ─── */
  private toScheduleTask(t: StoredTask, names: Map<string, string>, now: number): ScheduleTask {
    const dueAt = this.dueAt(t.dateIso, t.time);
    const status: TaskStatus = t.done ? 'completed' : dueAt < now ? 'overdue' : 'upcoming';
    return {
      id: t.id,
      title: t.title,
      notes: t.notes,
      dateIso: t.dateIso,
      date: this.dateLabel(t.dateIso),
      time: t.time,
      timeLabel: this.timeLabel(t.time),
      dueAt,
      status,
      priority: t.priority,
      assignedToId: t.assignedToId,
      assignedTo: names.get(t.assignedToId) ?? 'Unassigned',
    };
  }
  private readonly personNames = computed(() => new Map(this.people().map((p) => [p.id, p.name])));
  /** The current page of the task list (already searched, filtered and sorted by the server). */
  readonly listTasks = computed<ScheduleTask[]>(() => {
    const now = this.now();
    const names = this.personNames();
    return this.rawListTasks().map((t) => this.toScheduleTask(t, names, now));
  });
  /** Tasks in the month shown on the calendar. */
  readonly monthTasks = computed<ScheduleTask[]>(() => {
    const now = this.now();
    const names = this.personNames();
    return this.rawMonthTasks().map((t) => this.toScheduleTask(t, names, now));
  });
  calendarCells = computed(() => {
    const year = this.calYear();
    const month = this.calMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    const all = this.monthTasks();
    const cells: {
      day: number | null;
      isToday: boolean;
      hasTasks: boolean;
      tasks: ScheduleTask[];
    }[] = [];
    for (let i = 0; i < firstDay; i++)
      cells.push({ day: null, isToday: false, hasTasks: false, tasks: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isToday =
        today.getFullYear() === year && today.getMonth() === month && today.getDate() === d;
      const dayTasks = all.filter((t) => t.dateIso === iso);
      cells.push({ day: d, isToday, hasTasks: dayTasks.length > 0, tasks: dayTasks });
    }
    return cells;
  });

  /* ─── Methods ─── */
  setTab(tab: string): void {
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
      if (tab !== this.activeTab())
        this.sections.switch(TAB_ORDER, this.activeTab(), tab, () => this.activeTab.set(tab));
    });

  /** On the first tab the module itself is the current page; elsewhere "Scheduling" links back to that first tab. */
  readonly crumbs = computed<Crumb[]>(() => {
    const trail: Crumb[] = [{ label: 'Dashboards', route: '/portal' }];
    if (this.activeTab() === 'schedule') return [...trail, { label: 'Scheduling' }];
    return [
      ...trail,
      { label: 'Scheduling', action: () => this.setTab('schedule') },
      { label: this.navItems.find((n) => n.id === this.activeTab())?.label ?? '' },
    ];
  });

  setView(v: ViewMode): void {
    this.viewMode.set(v);
  }
  getStatusLabel(status: TaskStatus): string {
    const map: Record<TaskStatus, string> = {
      completed: 'Completed',
      overdue: 'Overdue',
      upcoming: 'Upcoming',
    };
    return map[status];
  }

  /* Task Actions */
  openNewTask(): void {
    this.newTaskForm = this.blankTaskForm();
    this.editingTaskId = null;
    this.formError.set('');
    this.fieldErrors.set({});
    this.showNewTask = true;
  }
  closeNewTask(event: MouseEvent | null): void {
    if (this.saving()) return;
    if (event && (event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.showNewTask = false;
    } else if (!event) {
      this.showNewTask = false;
    }
  }
  saveTask(): void {
    const f = this.newTaskForm;
    const title = f.title.trim();
    const errors: FieldErrors = {};
    if (!title) errors['title'] = ['Please enter a task title.'];
    else if (title.length > SCHED_LIMITS.taskTitle) errors['title'] = [`Keep this under ${SCHED_LIMITS.taskTitle} characters.`];
    if (f.notes.length > SCHED_LIMITS.taskNotes) errors['notes'] = [`Keep this under ${SCHED_LIMITS.taskNotes} characters.`];
    if (!f.date) errors['dateIso'] = ['Please select a date.'];
    if (!f.time) errors['time'] = ['Please select a time.'];
    if (!f.assignedToId)
      errors['assignedToId'] = [
        this.people().length
          ? 'Please choose who this task is assigned to.'
          : 'Register a person in the People tab first, then assign the task to them.',
      ];
    if (Object.keys(errors).length) {
      this.fieldErrors.set(errors);
      return;
    }
    const data = {
      title,
      notes: f.notes.trim(),
      dateIso: f.date,
      time: f.time,
      assignedToId: f.assignedToId,
      priority: f.priority,
    };
    const assignedName = this.personNames().get(data.assignedToId) ?? 'Unassigned';
    const id = this.editingTaskId;
    const existing = id ? this.findTask(id) : undefined;
    this.submit(id ? this.api.updateTask(id, data) : this.api.createTask(data), (r) => {
      if (id) {
        const rescheduled = !!existing && (existing.time !== data.time || existing.dateIso !== data.dateIso);
        if (rescheduled) {
          this._sentReminders.update((s) => {
            const n = new Set(s);
            n.delete(id);
            return n;
          });
        }
        this.logNotif(rescheduled ? 'rescheduled' : 'updated', data.title, assignedName, id);
      } else {
        this.logNotif('created', data.title, assignedName, r.item.id);
        this.taskPage.set(1);
      }
      this.showNewTask = false;
      this.editingTaskId = null;
      this.refreshTasks();
    });
  }
  private findTask(id: string): StoredTask | undefined {
    return [...this.rawListTasks(), ...this.rawMonthTasks(), ...this.rawUpcomingTasks()].find((t) => t.id === id);
  }
  editTask(task: ScheduleTask): void {
    this.editingTaskId = task.id;
    this.formError.set('');
    this.fieldErrors.set({});
    this.fieldErrors.set({});
    this.newTaskForm = {
      title: task.title,
      notes: task.notes,
      date: task.dateIso,
      time: task.time,
      assignedToId: task.assignedToId,
      priority: task.priority,
    };
    this.showNewTask = true;
  }
  async deleteTask(task: ScheduleTask): Promise<void> {
    const ok = await this.confirm.danger({
      title: 'Delete task?',
      message: `Delete "${task.title}"? Its reminder will be cancelled.`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete task',
    });
    if (!ok) return;
    const person = this.personNames().get(task.assignedToId) ?? 'Unassigned';
    this.submit(this.api.deleteTask(task.id), () => {
      this.logNotif('cancelled', task.title, person, task.id);
      this._sentReminders.update((s) => {
        const n = new Set(s);
        n.delete(task.id);
        return n;
      });
      this.calPreviewTasks = this.calPreviewTasks.filter((t) => t.id !== task.id);
      if (this.showCalDayPreview && this.calPreviewTasks.length === 0) this.showCalDayPreview = false;
      this.refreshTasks();
    });
  }
  /** Marks a task done, or reopens it if it was already completed. The task stays in the list. */
  toggleComplete(task: ScheduleTask): void {
    this.submit(this.api.setTaskDone(task.id, task.status !== 'completed'), () => this.refreshTasks());
  }

  /* ─── Calendar Day Preview ─── */
  showCalDayPreview = false;
  calPreviewTasks: ScheduleTask[] = [];
  calPreviewLabel = '';
  openCalDayPreview(cell: {
    day: number | null;
    isToday: boolean;
    hasTasks: boolean;
    tasks: ScheduleTask[];
  }): void {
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
    this.formError.set('');
    this.fieldErrors.set({});
    this.showRegisterPerson = true;
  }
  closeRegisterPerson(event: MouseEvent | null): void {
    if (this.saving()) return;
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
    const errors: FieldErrors = {};
    if (!name) errors['name'] = ["Please enter the person's full name."];
    else if (name.length > SCHED_LIMITS.personName) errors['name'] = [`Keep this under ${SCHED_LIMITS.personName} characters.`];
    if (email && (!EMAIL_RE.test(email) || email.length > SCHED_LIMITS.email)) errors['email'] = ['Please enter a valid email address.'];
    else if (f.emailNotifications && !email) errors['email'] = ['Add an email address, or turn off email notifications.'];
    if (phone && !isValidPhone(phone)) errors['phone'] = ['Please enter a valid mobile number, e.g. 09171234567 or +639171234567.'];
    else if (f.phoneNotifications && !phone) errors['phone'] = ['Add a mobile number, or turn off phone notifications.'];
    if (Object.keys(errors).length) {
      this.fieldErrors.set(errors);
      return;
    }
    const data = { name, email, phone, emailNotifications: f.emailNotifications, phoneNotifications: f.phoneNotifications };
    const id = this.editingPersonId;
    // a duplicate email is checked by the server and shown on the Email field
    this.submit(id ? this.api.updatePerson(id, data) : this.api.createPerson(data), () => {
      this.showRegisterPerson = false;
      this.editingPersonId = null;
      this.refreshPeople();
    });
  }
  editPerson(person: Person): void {
    this.editingPersonId = person.id;
    this.formError.set('');
    this.fieldErrors.set({});
    this.fieldErrors.set({});
    this.newPersonForm = {
      fullName: person.name,
      email: person.email,
      phone: person.phone,
      emailNotifications: person.emailNotifications,
      phoneNotifications: person.phoneNotifications,
    };
    this.showRegisterPerson = true;
  }
  async removePerson(person: Person): Promise<void> {
    const used = person.taskCount;
    if (used > 0) {
      this.flash(
        `Can't remove ${person.name}: ${used} task${used > 1 ? 's are' : ' is'} assigned to them. Reassign or delete those first.`,
        'warning',
      );
      return;
    }
    const ok = await this.confirm.danger({
      title: 'Remove person?',
      message: `Remove ${person.name} from the people list?`,
      detail: 'This cannot be undone.',
      confirmText: 'Remove',
    });
    if (!ok) return;
    this.submit(this.api.deletePerson(person.id), () => this.refreshPeople());
  }
  testNotifications(): void {
    const f = this.newPersonForm;
    const channels: string[] = [];
    if (f.emailNotifications && this.validEmail(f.email.trim())) channels.push('email');
    if (f.phoneNotifications && this.validPhone(f.phone.trim())) channels.push('phone');
    if (!channels.length) {
      this.formError.set('Turn on a channel and enter a valid email or mobile number to send a test.');
      return;
    }
    this.formError.set('');
    this.fieldErrors.set({});
    const datetime = new Date().toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    this.notifLog.update((l) => [
      {
        id: this.uid(),
        title: 'Test notification',
        person: f.fullName.trim() || 'New person',
        datetime,
        event: 'test',
      },
      ...l,
    ]);
    this.flash(
      `Test notification logged for ${channels.join(' & ')}. Real delivery needs the backend.`,
      'info',
    );
  }

  /* Settings */
  saveSettings(): void {
    const lead = Number(this.settings.defaultLeadTime);
    if (!Number.isInteger(lead) || lead < 0 || lead > SCHED_LIMITS.maxLeadTime) {
      this.fieldErrors.set({ defaultLeadTime: [`Enter a whole number from 0 to ${SCHED_LIMITS.maxLeadTime}.`] });
      return;
    }
    this.submit(this.api.saveSettings({ ...this.settings, defaultLeadTime: lead }), (r) => {
      this.savedSettings.set(r.item);
      this.settings = { ...r.item };
    });
  }

  logout(): void {
    void this.authService.signOut();
  }

  goToPortal(): void {
    this.router.navigate(['/portal']);
  }
}
