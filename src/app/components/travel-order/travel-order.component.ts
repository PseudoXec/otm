import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { finalize, take } from 'rxjs/operators';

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
import { BARANGAYS } from '../../models/barangays';
import { TravelOrderApiService } from '../../services/travel-order-api.service';
import { createLoader } from '../../api/resource-loader';
import { bindUrlState, readPage, readParam, toPage } from '../../api/url-state';
import { debounced } from '../../api/debounced';
import { toApiError } from '../../api/api-error';
import { ApiError, FieldErrors, MutationResult, PageQuery } from '../../models/api.models';
import {
  DaySummary,
  Driver,
  TRAVEL_LIMITS,
  TravelOrderTab,
  TravelTicket,
  Vehicle,
  VehicleType,
} from '../../models/travel-order.models';
import { CanWriteDirective } from '../../guards/role.directives';

/* Models live in models/travel-order.models.ts; re-exported so older imports keep working */
export type { Driver, Vehicle, VehicleType, TravelTicket, TravelOrderTab } from '../../models/travel-order.models';

/* ─── Component ─── */
/** Sidebar order: decides whether a tab rises from below or drops from above */
const TAB_ORDER: readonly TravelOrderTab[] = [
  'travel-records',
  'driver-registry',
  'vehicle-registry',
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-travel-order',
  standalone: true,
  imports: [CanWriteDirective, NgOptimizedImage,
    AccountBarComponent,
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
    <div class="to-shell">
      <!-- ══ Left Sidebar ══ -->
      <app-sidebar
        [items]="navItems"
        eyebrow="Travel Order"
        [activeSection]="activeTab()"
        (sectionChanged)="setTab($event)"
      ></app-sidebar>

      <!-- ══ Main Content ══ -->
      <main class="to-main" id="main-content" tabindex="-1">
        <app-breadcrumbs style="margin-bottom: 1.25rem" [items]="crumbs()"></app-breadcrumbs>

        <!-- ─── Travel Records Tab ─── -->
        @if (activeTab() === 'travel-records') {
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Travel Records</h1>
              <p class="page-subtitle">Official Driver's Travel Ticket &amp; Purchase Order</p>
            </div>
            <button *appCanWrite class="btn-create" (click)="openCreateTO()" id="create-to-btn">
              <svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon">
                <path
                  fill-rule="evenodd"
                  d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                  clip-rule="evenodd"
                />
              </svg>
              Create Travel Order
            </button>
            <app-account-bar></app-account-bar>
          </div>
          <div class="records-layout">
            <!-- Left Column: Daily Widget + Travel Log -->
            <div class="left-column">
              <!-- Daily Summary Widget Card -->
              <div class="summary-card">
                <div class="summary-header">
                  <!-- Left: label + date -->
                  <div class="summary-header-left">
                    <div class="summary-date-label">
                      {{ logDateFilter() ? 'FILTERED DATE' : 'TODAY' }}
                    </div>
                    <div class="summary-date">{{ activeDateLabel }}</div>
                  </div>
                  <!-- Right: clear + calendar icon (opens the calendar directly, no input field) -->
                  <div class="summary-header-actions">
                    @if (logDateFilter()) {
                      <button
                        class="summary-clear-btn"
                        (click)="logDateFilter.set('')"
                        title="Clear date filter"
                        aria-label="Clear date filter"
                      >
                        <svg viewBox="0 0 20 20" fill="currentColor" width="13" height="13">
                          <path
                            fill-rule="evenodd"
                            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                            clip-rule="evenodd"
                          />
                        </svg>
                      </button>
                    }
                    <div class="summary-cal-picker" title="Filter by date">
                      <input
                        type="date"
                        aria-label="Filter by date"
                        [ngModel]="logDateFilter()"
                        (ngModelChange)="logDateFilter.set($event)"
                      />
                    </div>
                  </div>
                </div>
                <div class="summary-row">
                  <span class="summary-label">Trips logged</span>
                  <span class="summary-value">{{ daySummary().tripsLogged }}</span>
                </div>
                <div class="summary-row">
                  <span class="summary-label">Fuel Issued</span>
                  <span class="summary-value">{{ daySummary().fuelLiters }} L</span>
                </div>
              </div>
              <!-- Travel Log List -->
              <div class="log-panel">
                <div class="log-panel-header">
                  <h3 class="log-panel-title">Travel Logs</h3>
                </div>
                <div class="log-filter-bar">
                  <div class="log-filter-top">
                    <div class="search-box-framed">
                      <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon">
                        <path
                          fill-rule="evenodd"
                          d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      <input
                        type="text"
                        placeholder="Search records..."
                        [ngModel]="logSearch()"
                        (ngModelChange)="logSearch.set($event)"
                        class="search-input"
                        id="log-search"
                      />
                    </div>
                    <button
                      class="btn-clear-filter"
                      (click)="clearFilters()"
                      id="clear-filter-btn"
                      [class.active]="logSearch() || vehicleFilter() !== 'all' || logDateFilter()"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fill-rule="evenodd"
                          d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      Clear
                    </button>
                  </div>
                  <select
                    class="filter-select"
                    [ngModel]="vehicleFilter()"
                    (ngModelChange)="vehicleFilter.set($event)"
                    id="vehicle-filter"
                  >
                    <option value="all">Filter by vehicle type</option>
                    <option value="SUV">SUV</option>
                    <option value="Pickup">Pickup</option>
                    <option value="Van">Van</option>
                    <option value="Sedan">Sedan</option>
                    <option value="Bus">Bus</option>
                    <option value="Truck">Truck</option>
                    <option value="EBike Service">EBike Service</option>
                  </select>
                </div>
                <div class="log-list">
                  @if (ticketsLoader.state() === 'error') {
                    <app-error-state
                      [title]="errorTitle(ticketsLoader.error())"
                      [message]="ticketsLoader.error()?.message ?? ''"
                      [retrying]="ticketsLoader.state() === 'loading'"
                      (retry)="ticketsLoader.reload()"
                    ></app-error-state>
                  } @else if (ticketsLoader.state() === 'loading' && tickets().length === 0) {
                    <app-skeleton [rows]="5" [cols]="2"></app-skeleton>
                  } @else {
                  @for (t of tickets(); track t.id) {
                    <div
                      class="log-item"
                      [class.selected]="selectedTicket()?.id === t.id"
                      (click)="selectTicket(t)"
                    >
                      <div class="log-item-top">
                        <span class="log-ref">{{ t.ttNo }} &amp; {{ t.poNo }}</span>
                        <div class="log-item-right">
                          <button *appCanWrite
                            class="log-delete-btn"
                            title="Delete"
                            (click)="deleteTicket(t, $event)"
                            id="delete-ticket-{{ t.id }}"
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
                      <div class="log-driver">{{ t.driverName }}</div>
                      <div class="log-meta">{{ t.destination }}</div>
                      <div class="log-meta">{{ t.date }}</div>
                    </div>
                  }
                  @if (tickets().length === 0) {
                    @if (hasTicketFilters()) {
                      <app-empty-state
                        icon="search"
                        title="No matching records"
                        description="Nothing matches your search or filters. Try clearing them."
                        [compact]="true"
                      >
                        <button type="button" class="btn-secondary" (click)="clearFilters()">Clear filters</button>
                      </app-empty-state>
                    } @else {
                      <app-empty-state
                        icon="car"
                        title="No travel records"
                        description="Nothing logged yet. Create a travel order to see it here."
                        [compact]="true"
                      ></app-empty-state>
                    }
                  }
                  }
                </div>
                <app-pagination
                  [total]="ticketsTotal()"
                  [page]="ticketPage()"
                  [pageSize]="PAGE_SIZE"
                  (pageChange)="ticketPage.set($event)"
                ></app-pagination>
              </div>
            </div>
            <!-- Document Preview Panel -->
            <div class="preview-panel">
              @if (selectedTicket(); as ticket) {
                <div class="preview-toolbar">
                  <span class="preview-ref">{{ ticket.ttNo }} &amp; {{ ticket.poNo }}</span>
                  <div class="preview-toolbar-actions">
                    <button *appCanWrite
                      class="preview-btn danger-btn"
                      (click)="deleteTicket(ticket, null)"
                      id="delete-selected-btn"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fill-rule="evenodd"
                          d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      Delete
                    </button>
                    <button class="preview-btn" (click)="requestPrint('po')">
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fill-rule="evenodd"
                          d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      Print PO Slip Only
                    </button>
                    <button class="preview-btn primary" (click)="requestPrint('all')">
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          fill-rule="evenodd"
                          d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      Print Ticket + PO
                    </button>
                  </div>
                </div>
                <!-- TT-001 -->
                <div class="doc-card">
                  <div class="doc-header-row">
                    <span class="doc-no">{{ ticket.ttNo }}</span>
                    <h3 class="doc-title">Official Driver's Trip Ticket</h3>
                  </div>
                  <div class="doc-field-grid">
                    <div class="doc-field">
                      <label class="doc-label">Date</label>
                      <div class="doc-value">{{ ticket.date }}</div>
                    </div>
                    <div class="doc-field">
                      <label class="doc-label">Government vehicle to be used</label>
                      <div class="doc-value">
                        {{ ticket.vehiclePlate }} – {{ ticket.vehicleType }}
                      </div>
                    </div>
                    <div class="doc-field">
                      <label class="doc-label">Name of Driver</label>
                      <div class="doc-value">{{ ticket.driverName }}</div>
                    </div>
                    <div class="doc-field">
                      <label class="doc-label">Place to be visited</label>
                      <div class="doc-value">{{ ticket.destination }}</div>
                    </div>
                    <div class="doc-field doc-field-full">
                      <label class="doc-label">Purpose of travel</label>
                      <div class="doc-value">{{ ticket.purpose }}</div>
                    </div>
                    <div class="doc-field doc-field-full">
                      <label class="doc-label">Issued gasoline or other articles</label>
                      <div class="doc-value">{{ ticket.gasoline }}L</div>
                    </div>
                  </div>
                  <div class="doc-cert">
                    I HEREBY CERTIFY to the correctness of the above statement of records of travel
                  </div>
                  <div class="doc-sig-row">
                    <div class="doc-sig">
                      <div class="doc-sig-line">JOHN PHILIP R. LIM</div>
                      <div class="doc-sig-sub">
                        Signee over Printed Name of Elective Official/Department Head
                      </div>
                    </div>
                    <div class="doc-sig">
                      <div class="doc-sig-line">Signature</div>
                    </div>
                  </div>
                </div>
                <!-- PO-001 -->
                <div class="doc-card" style="margin-top:1rem">
                  <div class="doc-header-row">
                    <span class="doc-no">{{ ticket.poNo }}</span>
                    <h3 class="doc-title">Purchase Order</h3>
                  </div>
                  <div class="doc-field-grid">
                    <div class="doc-field">
                      <label class="doc-label">Date</label>
                      <div class="doc-value">{{ ticket.date }}</div>
                    </div>
                    <div class="doc-field">
                      <label class="doc-label">Liters</label>
                      <div class="doc-value">{{ ticket.gasoline }}L</div>
                    </div>
                    <div class="doc-field">
                      <label class="doc-label">Type of Gasoline</label>
                      <div class="doc-value">{{ ticket.vehicleFuelType || 'Diesel' }}</div>
                    </div>
                    <div class="doc-field">
                      <label class="doc-label">Vehicle Plate Number</label>
                      <div class="doc-value">
                        {{ ticket.vehiclePlate }} – {{ ticket.vehicleType }}
                      </div>
                    </div>
                  </div>
                  <div class="po-foot">
                    <div class="doc-sig">
                      <div class="doc-sig-line">JOHN PHILIP R. LIM</div>
                      <div class="doc-sig-sub">
                        Signee over Printed Name of Elective Official/Department Head
                      </div>
                    </div>
                    <div class="po-stamp">
                      <img ngSrc="images/petron-logo.png" width="457" height="546" alt="Petron" class="po-stamp-logo" />
                      <div class="po-stamp-brand">PETRON</div>
                      <div class="po-stamp-name">AMMNAJ CORP.</div>
                      <div class="po-stamp-addr">San Fernando Victoria, Tarlac</div>
                    </div>
                  </div>
                </div>
              } @else {
                <div class="no-selection">
                  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect
                      x="6"
                      y="4"
                      width="36"
                      height="40"
                      rx="3"
                      fill="#e8f5f2"
                      stroke="#00796b"
                      stroke-width="2"
                    />
                    <line
                      x1="14"
                      y1="14"
                      x2="34"
                      y2="14"
                      stroke="#00796b"
                      stroke-width="2"
                      stroke-linecap="round"
                    />
                    <line
                      x1="14"
                      y1="20"
                      x2="34"
                      y2="20"
                      stroke="#a7f3d0"
                      stroke-width="2"
                      stroke-linecap="round"
                    />
                    <line
                      x1="14"
                      y1="26"
                      x2="28"
                      y2="26"
                      stroke="#a7f3d0"
                      stroke-width="2"
                      stroke-linecap="round"
                    />
                  </svg>
                  <p>Select a travel record to preview the document</p>
                </div>
              }
            </div>
          </div>
        }

        <!-- ─── Driver Registry Tab ─── -->
        @if (activeTab() === 'driver-registry') {
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Driver Registry</h1>
              <p class="page-subtitle">
                Registered drivers appear as a dropdown on every trip ticket
              </p>
            </div>
            <app-account-bar></app-account-bar>
          </div>
          <div class="filter-bar" style="margin-bottom:1.5rem">
            <div class="registry-search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon">
                <path
                  fill-rule="evenodd"
                  d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                  clip-rule="evenodd"
                />
              </svg>
              <input
                type="text"
                placeholder="Search drivers..."
                [ngModel]="driverSearch()"
                (ngModelChange)="driverSearch.set($event)"
                class="search-input"
                id="driver-search"
              />
            </div>
          </div>
          @if (driversLoader.state() === 'error') {
            <app-error-state
              [title]="errorTitle(driversLoader.error())"
              [message]="driversLoader.error()?.message ?? ''"
              [retrying]="driversLoader.state() === 'loading'"
              (retry)="driversLoader.reload()"
            ></app-error-state>
          } @else if (driversLoader.state() === 'loading' && drivers().length === 0) {
            <app-skeleton [rows]="4" [cols]="3"></app-skeleton>
          } @else {
          <div class="registry-grid">
            @for (d of drivers(); track d.id) {
              <div class="reg-card">
                <div class="reg-card-top">
                  <div class="reg-avatar">{{ d.initials }}</div>
                  <div class="reg-card-actions">
                    <button *appCanWrite
                      class="reg-action-btn"
                      title="Edit"
                      (click)="editDriver(d)"
                      aria-label="Edit"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                        />
                      </svg>
                    </button>
                    <button *appCanWrite
                      class="reg-action-btn danger"
                      title="Remove"
                      (click)="removeDriver(d)"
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
                <div class="reg-info">
                  <div class="reg-name">{{ d.name }}</div>
                  <div class="reg-detail">{{ d.barangay }}</div>
                </div>
                <div class="reg-badge">{{ d.tripCount }} assignments</div>
              </div>
            }
            @if (drivers().length === 0 && driverSearchQ().trim()) {
              <app-empty-state icon="search" title="No drivers found" description="Nothing matches your search." [compact]="true"></app-empty-state>
            }
            <div *appCanWrite
              class="reg-card add-card"
              role="button"
              tabindex="0"
              (click)="openAddDriver()"
              (keydown.enter)="openAddDriver()"
              (keydown.space)="$event.preventDefault(); openAddDriver()"
            >
              <div class="add-icon">
                <svg viewBox="0 0 20 20" fill="currentColor">
                  <path
                    d="M8 9a3 3 0 100-6 3 3 0 000 6zM8 11a6 6 0 016 6H2a6 6 0 016-6zM16 7a1 1 0 10-2 0v1h-1a1 1 0 100 2h1v1a1 1 0 102 0v-1h1a1 1 0 100-2h-1V7z"
                  />
                </svg>
              </div>
              <span class="add-label">Click to Register Driver</span>
            </div>
          </div>
          <app-pagination
            [total]="driversTotal()"
            [page]="driverPage()"
            [pageSize]="REGISTRY_PAGE_SIZE"
            (pageChange)="driverPage.set($event)"
          ></app-pagination>
          }
        }

        <!-- ─── Vehicle Registry Tab ─── -->
        @if (activeTab() === 'vehicle-registry') {
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Vehicle Registry</h1>
              <p class="page-subtitle">
                Registered vehicles appear as a dropdown, showing plate number and type
              </p>
            </div>
            <app-account-bar></app-account-bar>
          </div>
          <div class="filter-bar" style="margin-bottom:1.5rem">
            <div class="registry-search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon">
                <path
                  fill-rule="evenodd"
                  d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                  clip-rule="evenodd"
                />
              </svg>
              <input
                type="text"
                placeholder="Search vehicles by plate, type or model..."
                [ngModel]="vehicleSearch()"
                (ngModelChange)="vehicleSearch.set($event)"
                class="search-input"
                id="vehicle-search-input"
              />
            </div>
          </div>
          @if (vehiclesLoader.state() === 'error') {
            <app-error-state
              [title]="errorTitle(vehiclesLoader.error())"
              [message]="vehiclesLoader.error()?.message ?? ''"
              [retrying]="vehiclesLoader.state() === 'loading'"
              (retry)="vehiclesLoader.reload()"
            ></app-error-state>
          } @else if (vehiclesLoader.state() === 'loading' && vehicles().length === 0) {
            <app-skeleton [rows]="4" [cols]="3"></app-skeleton>
          } @else {
          <div class="registry-grid">
            @for (v of vehicles(); track v.id) {
              <div class="reg-card vehicle-card">
                <div class="reg-card-top">
                  <div class="vehicle-plate-badge">{{ v.plateNo }}</div>
                  <div class="reg-card-actions">
                    <button *appCanWrite
                      class="reg-action-btn"
                      title="Edit"
                      (click)="editVehicle(v)"
                      aria-label="Edit"
                    >
                      <svg viewBox="0 0 20 20" fill="currentColor">
                        <path
                          d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"
                        />
                      </svg>
                    </button>
                    <button *appCanWrite
                      class="reg-action-btn danger"
                      title="Remove"
                      (click)="removeVehicle(v)"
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
                <div class="reg-info">
                  <div class="reg-name">{{ v.type }}</div>
                  <div class="reg-detail">{{ v.makeModel }}</div>
                </div>
                <div class="reg-badge">{{ v.tripCount }} assignments</div>
              </div>
            }
            @if (vehicles().length === 0 && vehicleSearchQ().trim()) {
              <app-empty-state icon="search" title="No vehicles found" description="Nothing matches your search." [compact]="true"></app-empty-state>
            }
            <div *appCanWrite
              class="reg-card add-card"
              role="button"
              tabindex="0"
              (click)="openAddVehicle()"
              (keydown.enter)="openAddVehicle()"
              (keydown.space)="$event.preventDefault(); openAddVehicle()"
            >
              <div class="add-icon">
                <svg viewBox="0 0 20 20" fill="currentColor">
                  <path
                    d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"
                  />
                  <path
                    d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1v-1h3a1 1 0 00.8-.4l3-4a1 1 0 00.2-.6V8a1 1 0 00-1-1h-3.5l-1.276-3.19A1 1 0 0011.315 3H4a1 1 0 00-1 1zm1 1h6.315l1.2 3H14v1.5l-2.4 3.2H11V9H4V5z"
                  />
                </svg>
              </div>
              <span class="add-label">Click to Register Vehicle</span>
            </div>
          </div>
          <app-pagination
            [total]="vehiclesTotal()"
            [page]="vehiclePage()"
            [pageSize]="REGISTRY_PAGE_SIZE"
            (pageChange)="vehiclePage.set($event)"
          ></app-pagination>
          }
        }
      </main>
    </div>

    <!-- CREATE TRAVEL ORDER MODAL -->
    @if (showCreateTO) {
      <div class="modal-backdrop" (click)="closeCreateTO($event)">
        <div
          class="modal-panel wide-modal"
          id="create-to-modal"
          appDialog
          (dialogClose)="closeCreateTO(null)"
        >
          <h2 class="modal-title">Create Travel Order</h2>
          <div class="modal-section-label">
            New travel order &mdash; Official Driver's Trip Ticket
          </div>
          <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="to-office">Requesting office</label>
            <input type="text" id="to-office" class="form-input" [class.invalid]="fieldErrors()['requestingOffice']" maxlength="150" [(ngModel)]="toForm.requestingOffice" />
            @if (fieldErrors()['requestingOffice']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          <div class="form-field">
            <label class="form-label" for="to-employee">Requesting employee</label>
            <input type="text" id="to-employee" class="form-input" [class.invalid]="fieldErrors()['requestingEmployee']" maxlength="150" [(ngModel)]="toForm.requestingEmployee" />
            @if (fieldErrors()['requestingEmployee']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="to-date">Date</label>
              <input type="date" id="to-date" class="form-input" [class.invalid]="fieldErrors()['date']" [(ngModel)]="toForm.date" />
              @if (fieldErrors()['date']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
            <div class="form-field">
              <label class="form-label" for="to-driver">Name of Driver</label>
              <select id="to-driver" class="form-input" [class.invalid]="fieldErrors()['driverId']" [(ngModel)]="toForm.driverId">
                <option value="">Select driver...</option>
                @for (d of driverOptions(); track d.id) {
                  <option [value]="d.id">{{ d.name }}</option>
                }
              </select>
              @if (fieldErrors()['driverId']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="to-vehicle">Government vehicle to be used</label>
              <select
                id="to-vehicle"
                class="form-input"
                [class.invalid]="fieldErrors()['vehicleId']"
                [(ngModel)]="toForm.vehicleId"
                (ngModelChange)="onVehicleChange($event)"
              >
                <option value="">Select vehicle...</option>
                @for (v of vehicleOptions(); track v.id) {
                  <option [value]="v.id">{{ v.plateNo }} – {{ v.type }}</option>
                }
              </select>
              @if (fieldErrors()['vehicleId']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
            <div class="form-field">
              <label class="form-label" for="to-destination">Place to be visited</label>
              <input
                type="text"
                id="to-destination"
                class="form-input"
                placeholder="e.g. Barangay Hall, Sta. Maria"
                [class.invalid]="fieldErrors()['destination']"
                [maxlength]="limits.destination"
                [(ngModel)]="toForm.destination"
              />
              @if (fieldErrors()['destination']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="to-fuel-type">Type of Gasoline</label>
              <input
                type="text"
                id="to-fuel-type"
                class="form-input"
                [value]="toForm.fuelType || '—'"
                readonly
                style="background:#f3f4f6;color:#6b7280;cursor:default"
              />
            </div>
            <div class="form-field">
              <label class="form-label" for="to-gasoline">Issued gasoline (liters)</label>
              <input
                type="number"
                id="to-gasoline"
                class="form-input"
                placeholder="e.g. 20"
                [class.invalid]="fieldErrors()['gasoline']"
                [(ngModel)]="toForm.gasoline"
                min="0"
                [max]="limits.maxLiters"
              />
              @if (fieldErrors()['gasoline']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="to-purpose">Purpose of travel</label>
            <textarea
              id="to-purpose"
              class="form-input form-textarea"
              placeholder="State the official purpose..."
              [class.invalid]="fieldErrors()['purpose']"
              [maxlength]="limits.purpose"
              [(ngModel)]="toForm.purpose"
            ></textarea>
              @if (fieldErrors()['purpose']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
          </div>
          @if (formError()) {
            <p class="form-error">{{ formError() }}</p>
          }
          <div class="modal-footer">
            <button class="btn-cancel" (click)="closeCreateTO(null)" id="cancel-to-btn" [disabled]="saving()">
              CANCEL
            </button>
            <button class="btn-save" (click)="saveTO()" id="save-to-btn" [appBusy]="saving()" [disabled]="saving()">
              {{ saving() ? 'SAVING…' : 'SAVE TRAVEL ORDER' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- ADD DRIVER MODAL -->
    @if (showAddDriver) {
      <div class="modal-backdrop" (click)="closeAddDriver($event)">
        <div
          class="modal-panel"
          id="add-driver-modal"
          appDialog
          (dialogClose)="closeAddDriver(null)"
        >
          <h2 class="modal-title">{{ editingDriverId ? 'Edit Driver' : 'Add Driver' }}</h2>
          <p class="modal-sub">They'll appear as a dropdown option on every trip ticket</p>
          <div class="form-field">
            <label class="form-label" for="driver-first">First name</label>
            <input type="text" id="driver-first" class="form-input" [class.invalid]="fieldErrors()['firstName']" maxlength="100" [(ngModel)]="driverForm.firstName" />
            @if (fieldErrors()['firstName']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          <div class="form-field">
            <label class="form-label" for="driver-middle">Middle name (optional)</label>
            <input type="text" id="driver-middle" class="form-input" [class.invalid]="fieldErrors()['middleName']" maxlength="100" [(ngModel)]="driverForm.middleName" />
            @if (fieldErrors()['middleName']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          <div class="form-field">
            <label class="form-label" for="driver-last">Last name</label>
            <input type="text" id="driver-last" class="form-input" [class.invalid]="fieldErrors()['lastName']" maxlength="100" [(ngModel)]="driverForm.lastName" />
            @if (fieldErrors()['lastName']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          <div class="form-field">
            <label class="form-label" for="driver-suffix">Suffix (optional)</label>
            <input type="text" id="driver-suffix" class="form-input" [class.invalid]="fieldErrors()['suffix']" maxlength="32" [(ngModel)]="driverForm.suffix" />
            @if (fieldErrors()['suffix']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          <div class="form-field">
            <label class="form-label" for="driver-barangay">Barangay</label>
            <select id="driver-barangay" class="form-input" [class.invalid]="fieldErrors()['barangay']" [(ngModel)]="driverForm.barangay">
              <option value="">Select barangay...</option>
              @for (b of barangays; track b) {
                <option [value]="b">{{ b }}</option>
              }
            </select>
            @if (fieldErrors()['barangay']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          <div class="form-field">
            <label class="form-label" for="driver-birth">Birthdate</label>
            <input type="date" id="driver-birth" class="form-input" [class.invalid]="fieldErrors()['birthdate']" [(ngModel)]="driverForm.birthdate" />
            @if (fieldErrors()['birthdate']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          @if (formError()) {
            <p class="form-error">{{ formError() }}</p>
          }
          <div class="modal-footer">
            <button class="btn-cancel" (click)="closeAddDriver(null)" id="cancel-driver-btn" [disabled]="saving()">
              CANCEL
            </button>
            <button class="btn-save" (click)="saveDriver()" id="save-driver-btn" [appBusy]="saving()" [disabled]="saving()">
              {{ saving() ? 'SAVING…' : editingDriverId ? 'SAVE CHANGES' : 'SAVE DRIVER' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- ADD VEHICLE MODAL -->
    @if (showAddVehicle) {
      <div class="modal-backdrop" (click)="closeAddVehicle($event)">
        <div
          class="modal-panel"
          id="add-vehicle-modal"
          appDialog
          (dialogClose)="closeAddVehicle(null)"
        >
          <h2 class="modal-title">{{ editingVehicleId ? 'Edit Vehicle' : 'Add Vehicle' }}</h2>
          <p class="modal-sub">They'll appear as a dropdown option on every trip ticket</p>
          <div class="form-field">
            <label class="form-label" for="vehicle-plate">Plate no.</label>
            <input
              type="text"
              id="vehicle-plate"
              class="form-input"
              placeholder="e.g. ABC 123"
              [class.invalid]="fieldErrors()['plateNo']"
              [maxlength]="limits.plateNo"
              [(ngModel)]="vehicleForm.plateNo"
            />
            @if (fieldErrors()['plateNo']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          <div class="form-row-2">
            <div class="form-field">
              <label class="form-label" for="vehicle-type-sel">Vehicle type</label>
              <select id="vehicle-type-sel" class="form-input" [class.invalid]="fieldErrors()['type']" [(ngModel)]="vehicleForm.type">
                <option value="">Select Vehicle Type</option>
                <option value="SUV">SUV</option>
                <option value="Pickup">Pickup</option>
                <option value="Van">Van</option>
                <option value="Sedan">Sedan</option>
                <option value="Bus">Bus</option>
                <option value="Truck">Truck</option>
                <option value="EBike Service">EBike Service</option>
              </select>
              @if (fieldErrors()['type']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
            <div class="form-field">
              <label class="form-label" for="vehicle-fuel-type">Type of Gasoline</label>
              <select id="vehicle-fuel-type" class="form-input" [(ngModel)]="vehicleForm.fuelType">
                <option value="">Select fuel type</option>
                <option value="Diesel">Diesel</option>
                <option value="Gasoline">Gasoline</option>
                <option value="Unleaded">Unleaded</option>
              </select>
              @if (fieldErrors()['fuelType']; as e) {
                <span class="field-error" role="alert">{{ e[0] }}</span>
              }
            </div>
          </div>
          <div class="form-field">
            <label class="form-label" for="vehicle-make">Make / model</label>
            <input
              type="text"
              id="vehicle-make"
              class="form-input"
              placeholder="e.g. Toyota Hilux"
              [class.invalid]="fieldErrors()['makeModel']"
              [maxlength]="limits.makeModel"
              [(ngModel)]="vehicleForm.makeModel"
            />
            @if (fieldErrors()['makeModel']; as e) {
              <span class="field-error" role="alert">{{ e[0] }}</span>
            }
          </div>
          @if (formError()) {
            <p class="form-error">{{ formError() }}</p>
          }
          <div class="modal-footer">
            <button class="btn-cancel" (click)="closeAddVehicle(null)" id="cancel-vehicle-btn" [disabled]="saving()">
              CANCEL
            </button>
            <button class="btn-save" (click)="saveVehicle()" id="save-vehicle-btn" [appBusy]="saving()" [disabled]="saving()">
              {{ saving() ? 'SAVING…' : editingVehicleId ? 'SAVE CHANGES' : 'SAVE VEHICLE' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- PRINT CONFIRM MODAL -->
    @if (showPrintConfirm) {
      <div class="modal-backdrop" (click)="cancelPrint()">
        <div
          class="modal-panel print-confirm-panel"
          (click)="$event.stopPropagation()"
          appDialog
          (dialogClose)="cancelPrint()"
        >
          <div class="print-confirm-icon">
            <svg viewBox="0 0 20 20" fill="currentColor">
              <path
                fill-rule="evenodd"
                d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z"
                clip-rule="evenodd"
              />
            </svg>
          </div>
          <h2 class="modal-title">Ready to Print?</h2>
          <p class="print-confirm-body">
            Make sure all information is correct before proceeding.
          </p>
          @if (selectedTicket(); as t) {
            <div class="print-confirm-fields">
              <div class="pcf-row">
                <span class="pcf-label">Ticket No.</span><span class="pcf-value">{{ t.ttNo }}</span>
              </div>
              <div class="pcf-row">
                <span class="pcf-label">PO No.</span><span class="pcf-value">{{ t.poNo }}</span>
              </div>
              <div class="pcf-row">
                <span class="pcf-label">Driver</span
                ><span class="pcf-value">{{ t.driverName }}</span>
              </div>
              <div class="pcf-row">
                <span class="pcf-label">Destination</span
                ><span class="pcf-value">{{ t.destination }}</span>
              </div>
              <div class="pcf-row">
                <span class="pcf-label">Date</span><span class="pcf-value">{{ t.date }}</span>
              </div>
              <div class="pcf-row">
                <span class="pcf-label">Gasoline</span
                ><span class="pcf-value">{{ t.gasoline }} L</span>
              </div>
            </div>
          }
          <div class="modal-footer">
            <button class="btn-cancel" (click)="cancelPrint()">CANCEL</button>
            <button class="btn-save primary" (click)="confirmPrint()" [appBusy]="saving()" [disabled]="saving()">
              <svg viewBox="0 0 20 20" fill="currentColor" style="width:14px;height:14px">
                <path
                  fill-rule="evenodd"
                  d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z"
                  clip-rule="evenodd"
                />
              </svg>
              PROCEED &amp; PRINT
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styleUrl: './travel-order.component.scss',
})
export class TravelOrderComponent {
  private readonly router = inject(Router);
  private readonly sections = inject(SectionTransitionService);
  private readonly route = inject(ActivatedRoute);
  private readonly sectionUrl = inject(SectionUrlService);
  private readonly authService = inject(AuthService);

  /* ─── Tab ─── */
  readonly navItems: NavItem[] = [
    {
      id: 'travel-records',
      label: 'Travel Records',
      shortLabel: 'Records',
      iconPath: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z',
      iconPath2: 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    },
    {
      id: 'driver-registry',
      label: 'Driver Registry',
      shortLabel: 'Drivers',
      iconPath: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2',
      iconPath2: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    },
    {
      id: 'vehicle-registry',
      label: 'Vehicle Registry',
      shortLabel: 'Vehicles',
      iconPath:
        'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2',
      iconPath2: 'M7 17h10M9 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM19 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    },
  ];

  activeTab = signal<TravelOrderTab>('travel-records');
  setTab(t: string): void {
    this.sectionUrl.go(this.route, t, 'travel-records');
  }

  private firstTab = true;
  /** Follows ?section= so refresh, Back / Forward and shared links all open the right tab. */
  private readonly followUrl = this.sectionUrl
    .watch(this.route, TAB_ORDER, 'travel-records')
    .pipe(takeUntilDestroyed())
    .subscribe((s) => {
      const t = s as TravelOrderTab;
      this.sectionUrl.setTitle(this.navItems.find((n) => n.id === t)?.label ?? 'Travel Order');
      if (this.firstTab) {
        this.firstTab = false;
        this.activeTab.set(t);
        return;
      }
      if (t !== this.activeTab())
        this.sections.switch(TAB_ORDER, this.activeTab(), t, () => this.activeTab.set(t));
    });

  /** On the first tab the module itself is the current page; elsewhere "Travel Order" links back to that first tab. */
  readonly crumbs = computed<Crumb[]>(() => {
    const trail: Crumb[] = [{ label: 'Dashboards', route: '/portal' }];
    if (this.activeTab() === 'travel-records') return [...trail, { label: 'Travel Order' }];
    return [
      ...trail,
      { label: 'Travel Order', action: () => this.setTab('travel-records') },
      { label: this.navItems.find((n) => n.id === this.activeTab())?.label ?? '' },
    ];
  });

  /* ─── Today ─── */
  private readonly localIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  readonly todayIso = this.localIso(new Date());
  readonly todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  readonly formError = signal('');
  readonly fieldErrors = signal<FieldErrors>({});
  readonly saving = signal(false);
  readonly limits = TRAVEL_LIMITS;
  readonly barangays = BARANGAYS;
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private flash(msg: string, kind: 'success' | 'error' | 'warning' | 'info' = 'success'): void {
    this.toast.show(kind, msg);
  }

  /* ─── Filters ─── */
  logSearch = signal(readParam(this.route, 'q') ?? '');
  logFilter = signal<'all'>('all');
  vehicleFilter = signal(readParam(this.route, 'type') ?? 'all');
  driverSearch = signal(readParam(this.route, 'dq') ?? '');
  vehicleSearch = signal(readParam(this.route, 'vq') ?? '');
  logDateFilter = signal(this.isoOrEmpty(readParam(this.route, 'date'))); // ISO "YYYY-MM-DD", empty = all dates

  clearFilters(): void {
    this.logSearch.set('');
    this.vehicleFilter.set('all');
    this.logDateFilter.set('');
  }

  /* ─── Selected Ticket ─── */
  selectedTicket = signal<TravelTicket | null>(null);
  selectTicket(t: TravelTicket): void {
    this.selectedTicket.set(t);
  }

  /* ─── Data (all of it comes from TravelOrderApiService) ─── */
  private readonly api = inject(TravelOrderApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly PAGE_SIZE = 10;
  readonly REGISTRY_PAGE_SIZE = 12;

  /** Search boxes wait 300ms after typing stops before asking the server. */
  private readonly logSearchQ = debounced(this.logSearch);
  readonly driverSearchQ = debounced(this.driverSearch);
  readonly vehicleSearchQ = debounced(this.vehicleSearch);

  /** Back to page 1 whenever a filter changes (but not on first load, and not when the URL itself changed the list). */
  private firstReset = { logs: true, drivers: true, vehicles: true };
  private resetPage(list: 'logs' | 'drivers' | 'vehicles', page: { set(n: number): void }): void {
    if (this.firstReset[list]) {
      this.firstReset[list] = false;
      return;
    }
    if (this.urlLogs.restoring || this.urlDrivers.restoring || this.urlVehicles.restoring) return;
    page.set(1);
  }
  private readonly resetPages = effect(() => {
    this.logSearchQ();
    this.vehicleFilter();
    this.logDateFilter();
    untracked(() => this.resetPage('logs', this.ticketPage));
  });
  private readonly resetDriverPage = effect(() => {
    this.driverSearchQ();
    untracked(() => this.resetPage('drivers', this.driverPage));
  });
  private readonly resetVehiclePage = effect(() => {
    this.vehicleSearchQ();
    untracked(() => this.resetPage('vehicles', this.vehiclePage));
  });

  /** Search, page and filters live in the address bar: refresh, Back and shared links keep the view. */
  private readonly urlLogs = bindUrlState(
    this.route,
    [
      { key: 'q', get: () => this.logSearchQ(), set: (v) => this.logSearch.set(v ?? ''), default: '' },
      { key: 'page', get: () => this.ticketPage(), set: (v) => this.ticketPage.set(toPage(v)), default: 1 },
      { key: 'date', get: () => this.logDateFilter(), set: (v) => this.logDateFilter.set(this.isoOrEmpty(v)), default: '' },
      { key: 'type', get: () => this.vehicleFilter(), set: (v) => this.vehicleFilter.set(v ?? 'all'), default: 'all' },
    ],
    () => this.activeTab() === 'travel-records',
  );
  private readonly urlDrivers = bindUrlState(
    this.route,
    [
      { key: 'dq', get: () => this.driverSearchQ(), set: (v) => this.driverSearch.set(v ?? ''), default: '' },
      { key: 'dp', get: () => this.driverPage(), set: (v) => this.driverPage.set(toPage(v)), default: 1 },
    ],
    () => this.activeTab() === 'driver-registry',
  );
  private readonly urlVehicles = bindUrlState(
    this.route,
    [
      { key: 'vq', get: () => this.vehicleSearchQ(), set: (v) => this.vehicleSearch.set(v ?? ''), default: '' },
      { key: 'vp', get: () => this.vehiclePage(), set: (v) => this.vehiclePage.set(toPage(v)), default: 1 },
    ],
    () => this.activeTab() === 'vehicle-registry',
  );
  private isoOrEmpty(v: string | null): string {
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  }

  // Tickets
  readonly tickets = signal<TravelTicket[]>([]);
  readonly ticketsTotal = signal(0);
  readonly ticketPage = signal(readPage(this.route, 'page'));
  private readonly ticketQuery = computed<PageQuery>(() => ({
    page: this.ticketPage(),
    pageSize: this.PAGE_SIZE,
    search: this.logSearchQ().trim(),
    filters: {
      dateIso: this.logDateFilter(),
      vehicleType: this.vehicleFilter() === 'all' ? '' : this.vehicleFilter(),
    },
  }));
  readonly ticketsLoader = createLoader(
    this.ticketQuery,
    (q) => this.api.listTickets(q),
    (r) => {
      this.tickets.set(r.items);
      this.ticketsTotal.set(r.total);
      // deleted the last row of the last page: step back one page
      if (r.items.length === 0 && r.total > 0 && this.ticketPage() > 1) this.ticketPage.set(r.totalPages);
    },
  );
  readonly hasTicketFilters = computed(
    () => !!this.logSearchQ().trim() || this.vehicleFilter() !== 'all' || !!this.logDateFilter(),
  );

  // Day summary card
  readonly daySummary = signal<DaySummary>({ tripsLogged: 0, fuelLiters: 0 });
  private readonly summaryDate = computed(() => this.logDateFilter() || this.todayIso);
  private readonly summaryLoader = createLoader(
    this.summaryDate,
    (d) => this.api.daySummary(d),
    (r) => this.daySummary.set(r),
  );

  // Driver registry
  readonly drivers = signal<Driver[]>([]);
  readonly driversTotal = signal(0);
  readonly driverPage = signal(readPage(this.route, 'dp'));
  readonly driversLoader = createLoader(
    computed<PageQuery>(() => ({
      page: this.driverPage(),
      pageSize: this.REGISTRY_PAGE_SIZE,
      search: this.driverSearchQ().trim(),
    })),
    (q) => this.api.listDrivers(q),
    (r) => {
      this.drivers.set(r.items);
      this.driversTotal.set(r.total);
      if (r.items.length === 0 && r.total > 0 && this.driverPage() > 1) this.driverPage.set(r.totalPages);
    },
  );

  // Vehicle registry
  readonly vehicles = signal<Vehicle[]>([]);
  readonly vehiclesTotal = signal(0);
  readonly vehiclePage = signal(readPage(this.route, 'vp'));
  readonly vehiclesLoader = createLoader(
    computed<PageQuery>(() => ({
      page: this.vehiclePage(),
      pageSize: this.REGISTRY_PAGE_SIZE,
      search: this.vehicleSearchQ().trim(),
    })),
    (q) => this.api.listVehicles(q),
    (r) => {
      this.vehicles.set(r.items);
      this.vehiclesTotal.set(r.total);
      if (r.items.length === 0 && r.total > 0 && this.vehiclePage() > 1) this.vehiclePage.set(r.totalPages);
    },
  );

  // Dropdown choices on the Create Travel Order form (everything, not one page)
  readonly driverOptions = signal<Driver[]>([]);
  readonly vehicleOptions = signal<Vehicle[]>([]);
  private readonly allQuery = signal(0);
  private readonly driverOptionsLoader = createLoader(
    this.allQuery,
    () => this.api.allDrivers(),
    (r) => this.driverOptions.set(r),
  );
  private readonly vehicleOptionsLoader = createLoader(
    this.allQuery,
    () => this.api.allVehicles(),
    (r) => this.vehicleOptions.set(r),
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

  /** Re-fetch everything a change can affect (lists, counts, dropdowns). */
  private refreshAll(): void {
    this.ticketsLoader.reload();
    this.summaryLoader.reload();
    this.driversLoader.reload();
    this.vehiclesLoader.reload();
    this.driverOptionsLoader.reload();
    this.vehicleOptionsLoader.reload();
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

  get activeDateLabel(): string {
    const d = this.logDateFilter();
    if (!d) return this.todayLabel;
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  /* ─── Create Travel Order ─── */
  showCreateTO = false;
  toForm = this.blankToForm();

  blankToForm() {
    return {
      date: this.localIso(new Date()),
      driverId: '',
      vehicleId: '',
      fuelType: '',
      destination: '',
      purpose: '',
      gasoline: 20,
      requestingOffice: '',
      requestingEmployee: '',
    };
  }
  openCreateTO(): void {
    this.toForm = this.blankToForm();
    this.formError.set('');
    this.fieldErrors.set({});
    this.showCreateTO = true;
  }
  onVehicleChange(vehicleId: string): void {
    const vehicle = this.vehicleOptions().find((v) => v.id === vehicleId);
    this.toForm.fuelType = vehicle?.fuelType ?? '';
  }
  closeCreateTO(e: MouseEvent | null): void {
    if (this.saving()) return;
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop'))
      this.showCreateTO = false;
    else if (!e) this.showCreateTO = false;
  }
  private validateTO(): FieldErrors {
    const f = this.toForm;
    const e: FieldErrors = {};
    if (!f.date) e['date'] = ['Please select a date.'];
    if (!f.driverId) e['driverId'] = ['Please select a driver. Add one in the Driver Registry first if the list is empty.'];
    if (!f.vehicleId) e['vehicleId'] = ['Please select a vehicle. Add one in the Vehicle Registry first if the list is empty.'];
    if (!f.destination.trim()) e['destination'] = ['Please enter the place to be visited.'];
    else if (f.destination.trim().length > TRAVEL_LIMITS.destination)
      e['destination'] = [`Keep this under ${TRAVEL_LIMITS.destination} characters.`];
    if (f.purpose.length > TRAVEL_LIMITS.purpose) e['purpose'] = [`Keep this under ${TRAVEL_LIMITS.purpose} characters.`];
    if (!f.requestingOffice.trim()) e['requestingOffice'] = ['Please enter the requesting office.'];
    if (!f.requestingEmployee.trim()) e['requestingEmployee'] = ['Please enter the requesting employee.'];
    if (!f.purpose.trim()) e['purpose'] = ['Please enter the purpose.'];
    const liters = Number(f.gasoline);
    if (!Number.isInteger(liters) || liters < 0 || liters > TRAVEL_LIMITS.maxLiters)
      e['gasoline'] = [`Enter 0 to ${TRAVEL_LIMITS.maxLiters} whole liters.`];
    return e;
  }
  saveTO(): void {
    const errors = this.validateTO();
    if (Object.keys(errors).length) {
      this.fieldErrors.set(errors);
      return;
    }
    const f = this.toForm;
    this.submit(
      this.api.createTicket({
        date: f.date,
        driverId: f.driverId,
        vehicleId: f.vehicleId,
        destination: f.destination.trim(),
        purpose: f.purpose.trim(),
        gasoline: Number(f.gasoline),
        requestingOffice: f.requestingOffice.trim(),
        requestingEmployee: f.requestingEmployee.trim(),
      }),
      (r) => {
        this.showCreateTO = false;
        this.selectedTicket.set(r.item);
        this.ticketPage.set(1);
        this.refreshAll();
      },
    );
  }

  /* ─── Delete Travel Order ─── */
  async deleteTicket(ticket: TravelTicket, e: MouseEvent | null): Promise<void> {
    if (e) {
      e.stopPropagation();
    }
    const ok = await this.confirm.danger({
      title: 'Delete travel order?',
      message:
        `Delete ${ticket.ttNo} for ${ticket.driverName}?`,
      detail: 'This cannot be undone.',
      confirmText: 'Delete travel order',
    });
    if (!ok) return;
    this.submit(this.api.deleteTicket(ticket), () => {
      if (this.selectedTicket()?.id === ticket.id) this.selectedTicket.set(null);
      this.refreshAll();
    });
  }

  /* ─── Driver CRUD ─── */
  showAddDriver = false;
  editingDriverId: string | null = null;
  driverForm = { firstName: '', middleName: '', lastName: '', suffix: '', barangay: '', birthdate: '', isActive: true };
  openAddDriver(): void {
    this.driverForm = { firstName: '', middleName: '', lastName: '', suffix: '', barangay: '', birthdate: '', isActive: true };
    this.editingDriverId = null;
    this.formError.set('');
    this.fieldErrors.set({});
    this.showAddDriver = true;
  }
  closeAddDriver(e: MouseEvent | null): void {
    if (this.saving()) return;
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop'))
      this.showAddDriver = false;
    else if (!e) this.showAddDriver = false;
  }
  saveDriver(): void {
    const f = this.driverForm;
    const data = { ...f, firstName: f.firstName.trim(), middleName: f.middleName.trim(), lastName: f.lastName.trim(), suffix: f.suffix.trim() };
    const errors: FieldErrors = {};
    if (!data.firstName) errors['firstName'] = ['Please enter the first name.'];
    if (!data.lastName) errors['lastName'] = ['Please enter the last name.'];
    if (!data.barangay) errors['barangay'] = ['Please select a barangay.'];
    if (!data.birthdate) errors['birthdate'] = ['Please select the birthdate.'];
    if (Object.keys(errors).length) {
      this.fieldErrors.set(errors);
      return;
    }
    const id = this.editingDriverId;
    this.submit(id ? this.api.updateDriver(id, data) : this.api.createDriver(data), () => {
      this.showAddDriver = false;
      this.editingDriverId = null;
      this.refreshAll();
    });
  }
  editDriver(d: Driver): void {
    const { firstName, middleName, lastName, suffix, barangay, birthdate, isActive } = d;
    this.driverForm = { firstName, middleName, lastName, suffix, barangay, birthdate, isActive };
    this.editingDriverId = d.id;
    this.formError.set('');
    this.fieldErrors.set({});
    this.showAddDriver = true;
  }
  async removeDriver(d: Driver): Promise<void> {
    if (d.tripCount > 0) {
      this.flash(
        `Can't remove ${d.name}: used on ${d.tripCount} travel record${d.tripCount > 1 ? 's' : ''}. Delete those records first.`,
        'warning',
      );
      return;
    }
    const ok = await this.confirm.danger({
      title: 'Remove driver?',
      message: `Remove ${d.name} from the driver registry?`,
      detail: 'This cannot be undone.',
      confirmText: 'Remove',
    });
    if (!ok) return;
    this.submit(this.api.deleteDriver(d.id), () => this.refreshAll());
  }

  /* ─── Vehicle CRUD ─── */
  showAddVehicle = false;
  editingVehicleId: string | null = null;
  vehicleForm: { plateNo: string; type: VehicleType | ''; makeModel: string; fuelType: string } = {
    plateNo: '',
    type: '',
    makeModel: '',
    fuelType: '',
  };
  openAddVehicle(): void {
    this.vehicleForm = { plateNo: '', type: '', makeModel: '', fuelType: '' };
    this.editingVehicleId = null;
    this.formError.set('');
    this.fieldErrors.set({});
    this.showAddVehicle = true;
  }
  closeAddVehicle(e: MouseEvent | null): void {
    if (this.saving()) return;
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop'))
      this.showAddVehicle = false;
    else if (!e) this.showAddVehicle = false;
  }
  saveVehicle(): void {
    const plateNo = this.vehicleForm.plateNo.trim();
    const makeModel = this.vehicleForm.makeModel.trim();
    const errors: FieldErrors = {};
    if (!plateNo) errors['plateNo'] = ['Please enter the plate number.'];
    else if (plateNo.length > TRAVEL_LIMITS.plateNo) errors['plateNo'] = [`Keep this under ${TRAVEL_LIMITS.plateNo} characters.`];
    if (!this.vehicleForm.type) errors['type'] = ['Please select a vehicle type.'];
    if (!makeModel) errors['makeModel'] = ['Please enter the make and model.'];
    if (!this.vehicleForm.fuelType) errors['fuelType'] = ['Please select a fuel type.'];
    if (makeModel.length > TRAVEL_LIMITS.makeModel) errors['makeModel'] = [`Keep this under ${TRAVEL_LIMITS.makeModel} characters.`];
    if (Object.keys(errors).length) {
      this.fieldErrors.set(errors);
      return;
    }
    const data = { plateNo, type: this.vehicleForm.type as VehicleType, makeModel, fuelType: this.vehicleForm.fuelType,
      isActive: this.vehicles().find((v) => v.id === this.editingVehicleId)?.isActive ?? true };
    const id = this.editingVehicleId;
    // duplicate plate numbers are checked by the server and shown on the Plate no. field
    this.submit(id ? this.api.updateVehicle(id, data) : this.api.createVehicle(data), () => {
      this.showAddVehicle = false;
      this.editingVehicleId = null;
      this.refreshAll();
    });
  }
  editVehicle(v: Vehicle): void {
    this.vehicleForm = {
      plateNo: v.plateNo,
      type: v.type,
      makeModel: v.makeModel,
      fuelType: v.fuelType,
    };
    this.editingVehicleId = v.id;
    this.formError.set('');
    this.fieldErrors.set({});
    this.showAddVehicle = true;
  }
  async removeVehicle(v: Vehicle): Promise<void> {
    if (v.tripCount > 0) {
      this.flash(
        `Can't remove ${v.plateNo}: used on ${v.tripCount} travel record${v.tripCount > 1 ? 's' : ''}. Delete those records first.`,
        'warning',
      );
      return;
    }
    const ok = await this.confirm.danger({
      title: 'Remove vehicle?',
      message: `Remove ${v.plateNo} from the vehicle registry?`,
      detail: 'This cannot be undone.',
      confirmText: 'Remove',
    });
    if (!ok) return;
    this.submit(this.api.deleteVehicle(v.id), () => this.refreshAll());
  }

  /* ─── Print ─── */
  showPrintConfirm = false;
  pendingPrintMode: 'all' | 'po' | null = null;

  requestPrint(mode: 'all' | 'po'): void {
    this.pendingPrintMode = mode;
    this.showPrintConfirm = true;
  }

  confirmPrint(): void {
    const mode = this.pendingPrintMode;
    if (!mode || !this.selectedTicket()) return;
    this.cancelPrint();
    this.printSlips(mode);
  }

  cancelPrint(): void {
    this.showPrintConfirm = false;
    this.pendingPrintMode = null;
  }

  printPO(): void {
    this.requestPrint('po');
  }
  printAll(): void {
    this.requestPrint('all');
  }

  /**
   * Prints the Trip Ticket (top half) and Purchase Order (bottom half) on one A4 sheet,
   * separated by a dashed cut line. "po" prints only the PO slip in the bottom half.
   * Runs in an isolated hidden iframe so none of the app's UI ends up on paper.
   */
  private printSlips(mode: 'all' | 'po'): void {
    const t = this.selectedTicket();
    if (!t) return;
    const esc = (v: unknown): string =>
      String(v ?? '').replace(
        /[&<>"']/g,
        (c) =>
          ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
      );
    const driver = 'JOHN PHILIP R. LIM'; // certifying officer
    const caption = 'Signee over Printed Name of Elective Official/Department Head';

    // Absolute URL so the logo resolves inside the print iframe
    const logoUrl = new URL('images/petron-logo.png', document.baseURI).href;
    const poStamp = `
      <div class="stamp">
        <img src="${logoUrl}" alt="Petron" class="stamp-logo">
        <div class="stamp-brand">PETRON</div>
        <div class="stamp-name">AMMNAJ CORP.</div>
        <div class="stamp-addr">SAN FERNANDO<br>VICTORIA, TARLAC</div>
      </div>`;

    const ticket = `
      <section class="half">
        <div class="gov">
          <div>Republic of the Philippines</div>
          <div>Province of Tarlac</div>
          <div class="gov-muni">Municipality of Victoria</div>
        </div>
        <header class="head"><span class="no">${esc(t.ttNo)}</span><h1>Official Driver's Trip Ticket</h1><span class="date">${esc(t.date)}</span></header>
        <div class="grid">
          <div class="f"><label>Government vehicle to be used</label><div>${esc(t.vehiclePlate)} – ${esc(t.vehicleType)}</div></div>
          <div class="f"><label>Name of driver</label><div>${esc(t.driverName)}</div></div>
          <div class="f"><label>Place to be visited</label><div>${esc(t.destination)}</div></div>
          <div class="f"><label>Issued gasoline or other articles</label><div>${esc(t.gasoline)} L</div></div>
          <div class="f full"><label>Purpose of travel</label><div>${esc(t.purpose)}</div></div>
        </div>
        <p class="cert">I HEREBY CERTIFY to the correctness of the above statement of records of travel.</p>
        <div class="sigs">
          <div class="sig"><div class="sline">${driver}</div><small>${caption}</small></div>
          <div class="sig"><div class="sline">Signature</div></div>
        </div>
      </section>`;

    const po = `
      <section class="half">
        <header class="head"><span class="no">${esc(t.poNo)}</span><h1>Purchase Order</h1><span class="date">${esc(t.date)}</span></header>
        <div class="grid">
          <div class="f"><label>Liters</label><div>${esc(t.gasoline)} L</div></div>
          <div class="f"><label>Type of gasoline</label><div>${esc(t.vehicleFuelType || '—')}</div></div>
          <div class="f full"><label>Vehicle plate number</label><div>${esc(t.vehiclePlate)} – ${esc(t.vehicleType)}</div></div>
        </div>
        <div class="po-foot">
          <div class="sig"><div class="sline">${driver}</div><small>${caption}</small></div>
          ${poStamp}
        </div>
      </section>`;

    const body =
      mode === 'all'
        ? `${ticket}<div class="cut"><span>✂ cut here</span></div>${po}`
        : `<section class="half"></section><div class="cut hidden"></div>${po}`;

    const css = `
      @page { size: A4 portrait; margin: 0; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; background: #fff; }
      body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 10pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .sheet { width: 210mm; display: flex; flex-direction: column; }
      @media print {
        .sheet { min-height: 296mm; }
      }
      .half { padding: 10mm 16mm 8mm; display: flex; flex-direction: column; }
      .cut { position: relative; margin: 0 8mm; border-top: 0.4mm dashed #555; }
      .cut span { position: absolute; left: 4mm; top: -2.7mm; padding: 0 2mm; background: #fff; font-size: 8pt; color: #555; }
      .cut.hidden { border-top-color: transparent; }
      .gov { text-align: center; margin-bottom: 4mm; font-size: 9.5pt; line-height: 1.35; }
      .gov-muni { font-weight: 700; font-size: 11pt; text-transform: uppercase; letter-spacing: 0.04em; }
      .head { display: flex; align-items: center; gap: 4mm; padding-bottom: 2.5mm; margin-bottom: 5mm; border-bottom: 0.6mm solid #111; }
      .head h1 { flex: 1; margin: 0; font-size: 13pt; letter-spacing: 0.05em; text-transform: uppercase; }
      .no { font-size: 9pt; font-weight: 700; border: 0.3mm solid #111; border-radius: 1mm; padding: 0.6mm 2.2mm; }
      .date { font-size: 9.5pt; font-weight: 600; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 9mm; }
      .f.full { grid-column: 1 / -1; }
      .f label { display: block; font-size: 7pt; letter-spacing: 0.07em; text-transform: uppercase; color: #555; margin-bottom: 0.6mm; }
      .f div { min-height: 6.5mm; padding: 1mm 0; border-bottom: 0.3mm solid #111; font-size: 10.5pt; font-weight: 600; }
      .po-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 8mm; margin-top: 12mm; }
      .po-foot .sig { width: 50%; }
      .stamp { flex-shrink: 0; width: 36mm; height: 36mm; border-radius: 50%; border: 0.9mm double #003087; color: #003087; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 2mm; transform: rotate(-6deg); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .stamp-logo { display: block; height: 11mm; width: auto; max-width: 11mm; object-fit: contain; }
      .stamp-brand { font-size: 7.5pt; font-weight: 900; letter-spacing: 0.1em; margin-top: 0.8mm; }
      .stamp-name { font-size: 6pt; font-weight: 800; border-top: 0.25mm solid #003087; margin-top: 0.8mm; padding-top: 0.8mm; }
      .stamp-addr { font-size: 4.8pt; line-height: 1.3; margin-top: 0.3mm; }
      .cert { margin: 5mm 0 0; font-size: 8pt; font-style: italic; color: #333; }
      .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 12mm; margin-top: 10mm; }
      .sline { border-top: 0.3mm solid #111; padding-top: 1.2mm; text-align: center; font-size: 9.5pt; font-weight: 700; }
      .sig small { display: block; margin-top: 0.8mm; text-align: center; font-size: 7pt; color: #555; }
    `;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t.ttNo)} ${esc(t.poNo)}</title><base href="${window.location.origin}/"><style>${css}</style></head><body><div class="sheet">${body}</div></body></html>`;

    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText =
      'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(frame);
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!win || !doc) {
      frame.remove();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const cleanup = () => frame.remove();
    win.addEventListener('afterprint', cleanup);
    setTimeout(cleanup, 120000);
    // Wait for the Petron logo to finish loading so it always appears on the printout
    const imgs = Array.from(doc.images);
    const loaded = Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.addEventListener('load', () => res());
              img.addEventListener('error', () => res());
            }),
      ),
    );
    const timeout = new Promise<void>((res) => setTimeout(res, 3000));
    Promise.race([loaded, timeout]).then(() =>
      setTimeout(() => {
        win.focus();
        win.print();
      }, 100),
    );
  }

  /* ─── Auth ─── */
  logout(): void {
    void this.authService.signOut();
  }
  goToPortal(): void {
    this.router.navigate(['/portal']);
  }
}
