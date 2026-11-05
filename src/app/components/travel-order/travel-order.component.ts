import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SelectEnhanceDirective } from '../shared/select/select-enhance.directive';
import { DateTimeEnhanceDirective } from '../shared/datetime/datetime-enhance.directive';
import { SidebarComponent, NavItem } from '../shared/sidebar/sidebar.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SectionUrlService } from '../../services/section-url.service';
import { DialogDirective } from '../shared/a11y/dialog.directive';
import { BreadcrumbsComponent, Crumb } from '../shared/breadcrumbs/breadcrumbs.component';
import { AuthService } from '../../services/auth.service';
import { EmptyStateComponent } from '../shared/feedback/empty-state.component';
import { ToastService } from '../../services/toast.service';
import { ConfirmService } from '../../services/confirm.service';
import { SectionTransitionService } from '../../motion/section-transition.service';

/* ─── Models ─── */
export type VehicleType = 'SUV' | 'Pickup' | 'Van' | 'Sedan' | 'Bus' | 'Truck' | 'EBike Service';
export type TravelOrderTab = 'travel-records' | 'driver-registry' | 'vehicle-registry';

export interface Driver {
  id: string;
  name: string;
  licenseNo: string;
  initials: string;
}

export interface Vehicle {
  id: string;
  plateNo: string;
  type: VehicleType;
  makeModel: string;
  fuelType: string;
}

export interface TravelTicket {
  id: string;
  ttNo: string;
  poNo: string;
  driverId: string;
  vehicleId: string;
  driverName: string;
  vehiclePlate: string;
  vehicleType: string;
  vehicleFuelType: string;
  destination: string;
  purpose: string;
  date: string;
  dateIso: string;
  gasoline: number;
  printed: boolean;
}

/* ─── Component ─── */
/** Sidebar order: decides whether a tab rises from below or drops from above */
const TAB_ORDER: readonly TravelOrderTab[] = ['travel-records', 'driver-registry', 'vehicle-registry'];

@Component({
  selector: 'app-travel-order',
  standalone: true,
  imports: [DateTimeEnhanceDirective, SelectEnhanceDirective, SidebarComponent, BreadcrumbsComponent, DialogDirective, EmptyStateComponent, CommonModule, FormsModule],
  template: `
    <div class="to-shell">

      <!-- ══ Left Sidebar ══ -->
      <app-sidebar [items]="navItems" eyebrow="Travel Order" [activeSection]="activeTab()" (sectionChanged)="setTab($event)"></app-sidebar>

      <!-- ══ Main Content ══ -->
      <main class="to-main" id="main-content" tabindex="-1">
        <app-breadcrumbs [items]="crumbs()"></app-breadcrumbs>

        <!-- ─── Travel Records Tab ─── -->
        <ng-container *ngIf="activeTab() === 'travel-records'">
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Travel Records</h1>
              <p class="page-subtitle">Official Driver's Travel Ticket &amp; Purchase Order</p>
            </div>
            <button class="btn-create" (click)="openCreateTO()" id="create-to-btn">
              <svg viewBox="0 0 20 20" fill="currentColor" class="btn-icon"><path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd"/></svg>
              Create Travel Order
            </button>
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
                    <button
                      *ngIf="logDateFilter()"
                      class="summary-clear-btn"
                      (click)="logDateFilter.set('')"
                      title="Clear date filter" aria-label="Clear date filter">
                      <svg viewBox="0 0 20 20" fill="currentColor" width="13" height="13">
                        <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
                      </svg>
                    </button>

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
                      <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon"><path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd"/></svg>
                      <input type="text" placeholder="Search records..." [ngModel]="logSearch()" (ngModelChange)="logSearch.set($event)" class="search-input" id="log-search"/>
                    </div>
                    <button class="btn-clear-filter" (click)="clearFilters()" id="clear-filter-btn"
                      [class.active]="logSearch() || vehicleFilter() !== 'all' || logDateFilter()">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
                      Clear
                    </button>
                  </div>
                  <select class="filter-select" [ngModel]="vehicleFilter()" (ngModelChange)="vehicleFilter.set($event)" id="vehicle-filter">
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
                  <div
                    class="log-item"
                    *ngFor="let t of filteredTickets()"
                    [class.selected]="selectedTicket()?.id === t.id"
                    (click)="selectTicket(t)"
                  >
                    <div class="log-item-top">
                      <span class="log-ref">{{ t.ttNo }} &amp; {{ t.poNo }}</span>
                      <div class="log-item-right">
                        <span class="log-status" [class.status-completed]="t.printed" [class.status-pending]="!t.printed">
                          {{ t.printed ? 'Completed' : 'Pending' }}
                        </span>
                        <button class="log-delete-btn" title="Delete" (click)="deleteTicket(t, $event)" id="delete-ticket-{{ t.id }}" aria-label="Delete">
                          <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
                        </button>
                      </div>
                    </div>
                    <div class="log-driver">{{ t.driverName }}</div>
                    <div class="log-meta">{{ t.destination }}</div>
                    <div class="log-meta">{{ t.date }}</div>
                  </div>
                  <app-empty-state *ngIf="filteredTickets().length === 0" icon="car" title="No travel records" description="Nothing logged for this date. Create a travel order to see it here." [compact]="true"></app-empty-state>
                </div>
              </div>
            </div>

            <!-- Document Preview Panel -->
            <div class="preview-panel">
              <ng-container *ngIf="selectedTicket() as ticket; else noSelection">
                <div class="preview-toolbar">
                  <span class="preview-ref">{{ ticket.ttNo }} &amp; {{ ticket.poNo }}</span>
                  <div class="preview-toolbar-actions">
                    <span class="log-status" [class.status-completed]="ticket.printed" [class.status-pending]="!ticket.printed">
                      {{ ticket.printed ? 'Completed' : 'Pending' }}
                    </span>
                    <button class="preview-btn danger-btn" (click)="deleteTicket(ticket, null)" id="delete-selected-btn">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
                      Delete
                    </button>
                    <button class="preview-btn" (click)="requestPrint('po')">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/></svg>
                      Print PO Slip Only
                    </button>
                    <button class="preview-btn primary" (click)="requestPrint('all')">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/></svg>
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
                      <div class="doc-value">{{ ticket.vehiclePlate }} – {{ ticket.vehicleType }}</div>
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
                  <div class="doc-cert">I HEREBY CERTIFY to the correctness of the above statement of records of travel</div>
                  <div class="doc-sig-row">
                    <div class="doc-sig">
                      <div class="doc-sig-line">JOHN PHILIP R. LIM</div>
                      <div class="doc-sig-sub">Signee over Printed Name of Elective Official/Department Head</div>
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
                      <div class="doc-value">{{ ticket.vehiclePlate }} – {{ ticket.vehicleType }}</div>
                    </div>
                  </div>
                  <div class="po-foot">
                    <div class="doc-sig">
                      <div class="doc-sig-line">JOHN PHILIP R. LIM</div>
                      <div class="doc-sig-sub">Signee over Printed Name of Elective Official/Department Head</div>
                    </div>
                    <div class="po-stamp">
                      <img src="images/petron-logo.png" alt="Petron" class="po-stamp-logo">
                      <div class="po-stamp-brand">PETRON</div>
                      <div class="po-stamp-name">AMMNAJ CORP.</div>
                      <div class="po-stamp-addr">San Fernando Victoria, Tarlac</div>
                    </div>
                  </div>
                </div>
              </ng-container>

              <ng-template #noSelection>
                <div class="no-selection">
                  <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect x="6" y="4" width="36" height="40" rx="3" fill="#e8f5f2" stroke="#00796b" stroke-width="2"/>
                    <line x1="14" y1="14" x2="34" y2="14" stroke="#00796b" stroke-width="2" stroke-linecap="round"/>
                    <line x1="14" y1="20" x2="34" y2="20" stroke="#a7f3d0" stroke-width="2" stroke-linecap="round"/>
                    <line x1="14" y1="26" x2="28" y2="26" stroke="#a7f3d0" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                  <p>Select a travel record to preview the document</p>
                </div>
              </ng-template>
            </div>
          </div>
        </ng-container>

        <!-- ─── Driver Registry Tab ─── -->
        <ng-container *ngIf="activeTab() === 'driver-registry'">
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Driver Registry</h1>
              <p class="page-subtitle">Registered drivers appear as a dropdown on every trip ticket</p>
            </div>
          </div>

          <div class="filter-bar" style="margin-bottom:1.5rem">
            <div class="registry-search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon"><path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd"/></svg>
              <input type="text" placeholder="Search drivers by name or license..." [ngModel]="driverSearch()" (ngModelChange)="driverSearch.set($event)" class="search-input" id="driver-search"/>
            </div>
          </div>

          <div class="registry-grid">
            <div class="reg-card" *ngFor="let d of filteredDrivers()">
              <div class="reg-card-top">
                <div class="reg-avatar">{{ d.initials }}</div>
                <div class="reg-card-actions">
                  <button class="reg-action-btn" title="Edit" (click)="editDriver(d)" aria-label="Edit">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                  </button>
                  <button class="reg-action-btn danger" title="Remove" (click)="removeDriver(d)" aria-label="Remove">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
                  </button>
                </div>
              </div>
              <div class="reg-info">
                <div class="reg-name">{{ d.name }}</div>
                <div class="reg-detail">{{ d.licenseNo }}</div>
              </div>
              <div class="reg-badge">{{ driverAssignments().get(d.id) || 0 }} assignments</div>
            </div>
            <div class="reg-card add-card" role="button" tabindex="0" (click)="openAddDriver()" (keydown.enter)="openAddDriver()" (keydown.space)="$event.preventDefault(); openAddDriver()">
              <div class="add-icon">
                <svg viewBox="0 0 20 20" fill="currentColor"><path d="M8 9a3 3 0 100-6 3 3 0 000 6zM8 11a6 6 0 016 6H2a6 6 0 016-6zM16 7a1 1 0 10-2 0v1h-1a1 1 0 100 2h1v1a1 1 0 102 0v-1h1a1 1 0 100-2h-1V7z"/></svg>
              </div>
              <span class="add-label">Click to Register Driver</span>
            </div>
          </div>
        </ng-container>

        <!-- ─── Vehicle Registry Tab ─── -->
        <ng-container *ngIf="activeTab() === 'vehicle-registry'">
          <div class="page-header">
            <div class="page-header-text">
              <h1 class="page-title">Vehicle Registry</h1>
              <p class="page-subtitle">Registered vehicles appear as a dropdown, showing plate number and type</p>
            </div>
          </div>

          <div class="filter-bar" style="margin-bottom:1.5rem">
            <div class="registry-search-box">
              <svg viewBox="0 0 20 20" fill="currentColor" class="search-icon"><path fill-rule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clip-rule="evenodd"/></svg>
              <input type="text" placeholder="Search vehicles by plate, type or model..." [ngModel]="vehicleSearch()" (ngModelChange)="vehicleSearch.set($event)" class="search-input" id="vehicle-search-input"/>
            </div>
          </div>

          <div class="registry-grid">
            <div class="reg-card vehicle-card" *ngFor="let v of filteredVehicles()">
              <div class="reg-card-top">
                <div class="vehicle-plate-badge">{{ v.plateNo }}</div>
                <div class="reg-card-actions">
                  <button class="reg-action-btn" title="Edit" (click)="editVehicle(v)" aria-label="Edit">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                  </button>
                  <button class="reg-action-btn danger" title="Remove" (click)="removeVehicle(v)" aria-label="Remove">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
                  </button>
                </div>
              </div>
              <div class="reg-info">
                <div class="reg-name">{{ v.type }}</div>
                <div class="reg-detail">{{ v.makeModel }}</div>
              </div>
              <div class="reg-badge">{{ vehicleAssignments().get(v.id) || 0 }} assignments</div>
            </div>
            <div class="reg-card add-card" role="button" tabindex="0" (click)="openAddVehicle()" (keydown.enter)="openAddVehicle()" (keydown.space)="$event.preventDefault(); openAddVehicle()">
              <div class="add-icon">
                <svg viewBox="0 0 20 20" fill="currentColor"><path d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"/><path d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1v-1h3a1 1 0 00.8-.4l3-4a1 1 0 00.2-.6V8a1 1 0 00-1-1h-3.5l-1.276-3.19A1 1 0 0011.315 3H4a1 1 0 00-1 1zm1 1h6.315l1.2 3H14v1.5l-2.4 3.2H11V9H4V5z"/></svg>
              </div>
              <span class="add-label">Click to Register Vehicle</span>
            </div>
          </div>
        </ng-container>

      </main>
    </div>

    <!-- CREATE TRAVEL ORDER MODAL -->
    <div class="modal-backdrop" *ngIf="showCreateTO" (click)="closeCreateTO($event)">
      <div class="modal-panel wide-modal" id="create-to-modal" appDialog (dialogClose)="closeCreateTO(null)">
        <h2 class="modal-title">Create Travel Order</h2>
        <div class="modal-section-label">{{ nextTicketLabel }} &mdash; Official Driver's Trip Ticket</div>
        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="to-date">Date</label>
            <input type="date" id="to-date" class="form-input" [(ngModel)]="toForm.date"/>
          </div>
          <div class="form-field">
            <label class="form-label" for="to-driver">Name of Driver</label>
            <select id="to-driver" class="form-input" [(ngModel)]="toForm.driverId">
              <option value="">Select driver...</option>
              <option *ngFor="let d of drivers()" [value]="d.id">{{ d.name }}</option>
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="to-vehicle">Government vehicle to be used</label>
            <select id="to-vehicle" class="form-input" [(ngModel)]="toForm.vehicleId" (ngModelChange)="onVehicleChange($event)">
              <option value="">Select vehicle...</option>
              <option *ngFor="let v of vehicles()" [value]="v.id">{{ v.plateNo }} – {{ v.type }}</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="to-destination">Place to be visited</label>
            <input type="text" id="to-destination" class="form-input" placeholder="e.g. Barangay Hall, Sta. Maria" [(ngModel)]="toForm.destination"/>
          </div>
        </div>
        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="to-fuel-type">Type of Gasoline</label>
            <input type="text" id="to-fuel-type" class="form-input" [value]="toForm.fuelType || '—'" readonly style="background:#f3f4f6;color:#6b7280;cursor:default"/>
          </div>
          <div class="form-field">
            <label class="form-label" for="to-gasoline">Issued gasoline (liters)</label>
            <input type="number" id="to-gasoline" class="form-input" placeholder="e.g. 20" [(ngModel)]="toForm.gasoline" min="0"/>
          </div>
        </div>
        <div class="form-field">
          <label class="form-label" for="to-purpose">Purpose of travel</label>
          <textarea id="to-purpose" class="form-input form-textarea" placeholder="State the official purpose..." [(ngModel)]="toForm.purpose"></textarea>
        </div>
        <p class="form-error" *ngIf="formError">{{ formError }}</p>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeCreateTO(null)" id="cancel-to-btn">CANCEL</button>
          <button class="btn-save" (click)="saveTO()" id="save-to-btn">SAVE TRAVEL ORDER</button>
        </div>
      </div>
    </div>

    <!-- ADD DRIVER MODAL -->
    <div class="modal-backdrop" *ngIf="showAddDriver" (click)="closeAddDriver($event)">
      <div class="modal-panel" id="add-driver-modal" appDialog (dialogClose)="closeAddDriver(null)">
        <h2 class="modal-title">{{ editingDriverId ? 'Edit Driver' : 'Add Driver' }}</h2>
        <p class="modal-sub">They'll appear as a dropdown option on every trip ticket</p>
        <div class="form-field">
          <label class="form-label" for="driver-name">Driver Name</label>
          <input type="text" id="driver-name" class="form-input" placeholder="e.g. Juan Dela Cruz" [(ngModel)]="driverForm.name"/>
        </div>
        <div class="form-field">
          <label class="form-label" for="driver-license">License No.</label>
          <input type="text" id="driver-license" class="form-input" placeholder="e.g. N01-234-56789" [(ngModel)]="driverForm.licenseNo"/>
        </div>
        <p class="form-error" *ngIf="formError">{{ formError }}</p>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeAddDriver(null)" id="cancel-driver-btn">CANCEL</button>
          <button class="btn-save" (click)="saveDriver()" id="save-driver-btn">{{ editingDriverId ? 'SAVE CHANGES' : 'SAVE DRIVER' }}</button>
        </div>
      </div>
    </div>

    <!-- ADD VEHICLE MODAL -->
    <div class="modal-backdrop" *ngIf="showAddVehicle" (click)="closeAddVehicle($event)">
      <div class="modal-panel" id="add-vehicle-modal" appDialog (dialogClose)="closeAddVehicle(null)">
        <h2 class="modal-title">{{ editingVehicleId ? 'Edit Vehicle' : 'Add Vehicle' }}</h2>
        <p class="modal-sub">They'll appear as a dropdown option on every trip ticket</p>
        <div class="form-field">
          <label class="form-label" for="vehicle-plate">Plate no.</label>
          <input type="text" id="vehicle-plate" class="form-input" placeholder="e.g. ABC 123" [(ngModel)]="vehicleForm.plateNo"/>
        </div>
        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="vehicle-type-sel">Vehicle type</label>
            <select id="vehicle-type-sel" class="form-input" [(ngModel)]="vehicleForm.type">
              <option value="">Select Vehicle Type</option>
              <option value="SUV">SUV</option>
              <option value="Pickup">Pickup</option>
              <option value="Van">Van</option>
              <option value="Sedan">Sedan</option>
              <option value="Bus">Bus</option>
              <option value="Truck">Truck</option>
              <option value="EBike Service">EBike Service</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="vehicle-fuel-type">Type of Gasoline</label>
            <select id="vehicle-fuel-type" class="form-input" [(ngModel)]="vehicleForm.fuelType">
              <option value="">Select fuel type</option>
              <option value="Diesel">Diesel</option>
              <option value="Gasoline">Gasoline</option>
              <option value="Unleaded">Unleaded</option>
            </select>
          </div>
        </div>
        <div class="form-field">
          <label class="form-label" for="vehicle-make">Make / model</label>
          <input type="text" id="vehicle-make" class="form-input" placeholder="e.g. Toyota Hilux" [(ngModel)]="vehicleForm.makeModel"/>
        </div>
        <p class="form-error" *ngIf="formError">{{ formError }}</p>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeAddVehicle(null)" id="cancel-vehicle-btn">CANCEL</button>
          <button class="btn-save" (click)="saveVehicle()" id="save-vehicle-btn">{{ editingVehicleId ? 'SAVE CHANGES' : 'SAVE VEHICLE' }}</button>
        </div>
      </div>
    </div>

    <!-- PRINT CONFIRM MODAL -->
    <div class="modal-backdrop" *ngIf="showPrintConfirm" (click)="cancelPrint()">
      <div class="modal-panel print-confirm-panel" (click)="$event.stopPropagation()" appDialog (dialogClose)="cancelPrint()">
        <div class="print-confirm-icon">
          <svg viewBox="0 0 20 20" fill="currentColor">
            <path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/>
          </svg>
        </div>
        <h2 class="modal-title">Ready to Print?</h2>
        <p class="print-confirm-body">
          Once printed, this record will be marked as <strong>Completed</strong>.
          Make sure all information is correct before proceeding.
        </p>
        <div class="print-confirm-fields" *ngIf="selectedTicket() as t">
          <div class="pcf-row"><span class="pcf-label">Ticket No.</span><span class="pcf-value">{{ t.ttNo }}</span></div>
          <div class="pcf-row"><span class="pcf-label">PO No.</span><span class="pcf-value">{{ t.poNo }}</span></div>
          <div class="pcf-row"><span class="pcf-label">Driver</span><span class="pcf-value">{{ t.driverName }}</span></div>
          <div class="pcf-row"><span class="pcf-label">Destination</span><span class="pcf-value">{{ t.destination }}</span></div>
          <div class="pcf-row"><span class="pcf-label">Date</span><span class="pcf-value">{{ t.date }}</span></div>
          <div class="pcf-row"><span class="pcf-label">Gasoline</span><span class="pcf-value">{{ t.gasoline }} L</span></div>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="cancelPrint()">CANCEL</button>
          <button class="btn-save primary" (click)="confirmPrint()">
            <svg viewBox="0 0 20 20" fill="currentColor" style="width:14px;height:14px">
              <path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/>
            </svg>
            PROCEED &amp; PRINT
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`

.to-shell {
      display: flex;
      height: 100vh;
      max-height: 100vh;
      overflow: hidden;
      background: var(--bg-page-brand);
      font-family: var(--font-family);
    }

.to-main {
      flex: 1;
      min-width: 0;
      height: 100%;
      box-sizing: border-box;
      padding: 2rem 2.25rem;
      overflow-y: auto;
    }

    .form-error { margin: 0 0 0.75rem; color: #b91c1c; font-size: 0.8125rem; font-weight: 600; }
    @media (max-width: 720px) {
      .to-shell { flex-direction: column; height: auto; max-height: none; overflow: visible; min-height: 100vh; }
      .to-main { height: auto; overflow-y: visible; padding-bottom: calc(5.75rem + env(safe-area-inset-bottom, 0px)); }
    }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: 1.5rem;
      gap: 1rem;
    }

    .page-title { font-size: 1.5rem; font-weight: 800; color: #1f2937; line-height: 1.2; }
    .page-subtitle { font-size: 0.825rem; color: #6b7280; margin-top: 0.2rem; }

    .btn-create {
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
      transition: var(--transition-ui);
      box-shadow: 0 2px 6px rgba(0,121,107,0.3);
      &:hover { background: #00695c; transform: translateY(-1px); box-shadow: 0 4px 10px rgba(0,121,107,0.4); }
    }

    .btn-icon { width: 14px; height: 14px; }

    .records-layout {
      display: grid;
      grid-template-columns: 320px 1fr;
      gap: 1.25rem;
      align-items: start;

      @media (max-width: 960px) { grid-template-columns: 1fr; }
    }

    .left-column {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      width: 100%;
    }

    .log-panel-header {
      padding: 0.75rem 1rem 0;
    }

    .log-panel-title {
      font-size: 0.875rem;
      font-weight: 700;
      color: #1f2937;
      margin: 0;
    }

    .log-panel {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .log-filter-bar {
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      padding: 0.75rem;
      border-bottom: 1px solid #f3f4f6;
    }

    .log-filter-top {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .search-box-framed {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex: 1;
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 7px;
      padding: 0.4rem 0.65rem;
      transition: border-color 0.15s ease;
      &:focus-within { border-color: #00796b; background: #fff; box-shadow: 0 0 0 2px rgba(0,121,107,0.06); }
    }

    .search-box {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .search-icon { width: 14px; height: 14px; color: #9ca3af; flex-shrink: 0; }

    .search-input {
      border: none; outline: none; font-size: 0.8rem; color: #374151; background: transparent; width: 100%;
      &::placeholder { color: #9ca3af; }
    }

    .btn-clear-filter {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.38rem 0.65rem;
      font-size: 0.72rem;
      font-weight: 600;
      color: #9ca3af;
      background: transparent;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: var(--transition-ui);
      svg { width: 11px; height: 11px; }
      &:hover { background: #f3f4f6; color: #374151; border-color: #d1d5db; }
      &.active { background: #fee2e2; color: #b91c1c; border-color: #fca5a5; }
    }

    .registry-search-box {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      flex: 1;
      max-width: 520px;
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 0.5rem 0.85rem;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
      &:focus-within { border-color: #00796b; background: #fff; box-shadow: 0 0 0 3px rgba(0,121,107,0.08); }
      .search-icon { width: 15px; height: 15px; }
    }

    .filter-select {
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      font-size: 0.75rem;
      padding: 0.35rem 0.5rem;
      color: #374151;
      background: #fafafa;
      cursor: pointer;
      outline: none;
      width: 100%;
    }

    .filter-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 0.6rem 0.85rem;
      flex-wrap: wrap;
    }

    .log-list { overflow-y: auto; max-height: calc(100vh - 300px); }

    .log-item {
      padding: 0.85rem 1rem;
      border-bottom: 1px solid #f3f4f6;
      cursor: pointer;
      transition: background 0.12s ease;
      &:last-child { border-bottom: none; }
      &:hover { background: #f9fafb; }
      &.selected { background: #e8f5f2; border-left: 3px solid #00796b; }
    }

    .log-item-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.2rem;
    }

    .log-item-right {
      display: flex;
      align-items: center;
      gap: 0.35rem;
    }

    .log-delete-btn {
      width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center;
      border: none; background: transparent; border-radius: 4px; cursor: pointer; color: #d1d5db;
      padding: 0; flex-shrink: 0; opacity: 0; transition: var(--transition-ui);
      svg { width: 11px; height: 11px; }
      &:hover { background: #fee2e2; color: #b91c1c; }
    }

    .log-item:hover .log-delete-btn { opacity: 1; }
    .log-item.selected .log-delete-btn { opacity: 1; color: #9ca3af; }

    .log-ref { font-size: 0.75rem; font-weight: 700; color: #374151; }

    .log-status {
      font-size: 0.65rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 20px; text-transform: capitalize;
      &.status-completed { background: #d1fae5; color: #065f46; }
      &.status-pending { background: #dbeafe; color: #1e40af; }
    }

    .log-driver { font-size: 0.8125rem; font-weight: 600; color: #1f2937; margin-bottom: 0.15rem; }
    .log-meta { font-size: 0.72rem; color: #9ca3af; margin-top: 0.05rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .log-empty { padding: 2rem; text-align: center; color: #9ca3af; font-size: 0.8rem; }

    .preview-panel {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      overflow: visible;
      min-height: 400px;
      display: flex;
      flex-direction: column;
    }

    .preview-toolbar {
      display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
      padding: 0.7rem 1rem; border-bottom: 1px solid #f3f4f6; background: #f9fafb; flex-wrap: wrap; flex-shrink: 0;
    }

    .preview-ref { font-size: 0.8rem; font-weight: 700; color: #374151; }
    .preview-toolbar-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }

    .preview-btn {
      display: inline-flex; align-items: center; gap: 0.3rem;
      &.danger-btn { border-color: #fca5a5; color: #b91c1c; background: #fff1f2; &:hover { background: #fee2e2; } }
      font-size: 0.75rem; font-weight: 600; padding: 0.4rem 0.75rem;
      border-radius: 6px; border: 1px solid #e5e7eb; background: #ffffff; color: #374151;
      cursor: pointer; white-space: nowrap; transition: var(--transition-ui);
      svg { width: 13px; height: 13px; }
      &:hover { background: #f3f4f6; }
      &.primary { background: #00796b; color: white; border-color: #00796b; &:hover { background: #00695c; } }
    }

    .doc-card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 1.25rem; margin: 1rem; }
    .doc-header-row { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1rem; }
    .doc-no { font-size: 0.7rem; font-weight: 700; background: #e8f5f2; color: #00796b; padding: 0.2rem 0.5rem; border-radius: 4px; white-space: nowrap; }
    .doc-title { font-size: 0.9375rem; font-weight: 700; color: #1f2937; }
    .doc-field-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .doc-field { display: flex; flex-direction: column; gap: 0.2rem; }
    .doc-field-full { grid-column: 1 / -1; }
    .doc-label { font-size: 0.7rem; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.04em; }
    .doc-value { font-size: 0.8125rem; color: #1f2937; font-weight: 500; background: #f9fafb; border: 1px solid #f3f4f6; border-radius: 5px; padding: 0.45rem 0.65rem; }
    .doc-cert { margin-top: 1rem; padding: 0.6rem 0.75rem; background: #e8f5f2; border-radius: 6px; font-size: 0.775rem; color: #065f46; font-style: italic; text-align: center; }
    .doc-sig-row { display: flex; gap: 1rem; margin-top: 1rem; }
    .doc-sig { flex: 1; }
    .doc-sig-line { font-size: 0.8rem; font-weight: 700; color: #1f2937; border-bottom: 1px solid #d1d5db; padding-bottom: 0.25rem; margin-bottom: 0.2rem; }
    .doc-sig-sub { font-size: 0.68rem; color: #9ca3af; }

    .no-selection {
      flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 1rem; color: #9ca3af; font-size: 0.8rem; text-align: center; padding: 2rem;
      svg { width: 52px; height: 52px; opacity: 0.7; }
    }

    .summary-card {
      background: #00796b;
      border-radius: 10px;
      padding: 1.25rem;
      color: white;
      width: 100%;
      box-sizing: border-box;
      border: 2px solid transparent;
      transition: box-shadow 0.15s ease, border-color 0.15s ease;

      &:hover {
        box-shadow: 0 4px 14px rgba(0, 121, 107, 0.25);
      }
    }
    .print-confirm-panel { max-width: 420px; }
    .print-confirm-icon {
      width: 48px; height: 48px; border-radius: 12px; background: #e8f5f2; color: #00796b;
      display: flex; align-items: center; justify-content: center; margin: 0 auto 1rem;
      svg { width: 24px; height: 24px; }
    }
    .print-confirm-body { font-size: 0.8375rem; color: #374151; text-align: center; margin-bottom: 1rem; line-height: 1.6; }
    .print-confirm-fields { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 0.75rem 1rem; margin-bottom: 1rem; }
    .pcf-row { display: flex; justify-content: space-between; padding: 0.3rem 0; border-bottom: 1px solid #f3f4f6; font-size: 0.8rem; }
    .pcf-row:last-child { border-bottom: none; }
    .pcf-label { color: #6b7280; font-weight: 600; }
    .pcf-value { color: #1f2937; font-weight: 700; }

    .po-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; margin-top: 1.5rem; }
    .po-foot .doc-sig { flex: 0 1 50%; }
    .po-stamp {
      flex-shrink: 0; width: 132px; height: 132px; border-radius: 50%;
      border: 3px double #003087; color: #003087; background: #fff;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; padding: 0.5rem; box-sizing: border-box;
      transform: rotate(-6deg); opacity: 0.92;
    }
    .po-stamp-logo { height: 38px; width: auto; max-width: 38px; object-fit: contain; }
    .po-stamp-brand { font-size: 0.7rem; font-weight: 900; letter-spacing: 0.1em; margin-top: 0.2rem; }
    .po-stamp-name { font-size: 0.6rem; font-weight: 800; border-top: 1px solid #003087; margin-top: 0.2rem; padding-top: 0.2rem; }
    .po-stamp-addr { font-size: 0.5rem; line-height: 1.25; max-width: 96px; }
    .summary-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }

    .summary-header-left {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }

    .summary-header-actions {
      display: flex;
      align-items: center;
      gap: 0.3rem;
      margin-top: 0.1rem;
    }

    .summary-clear-btn {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      border: none;
      background: rgba(255,255,255,0.22);
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: background 0.15s ease;

      &:hover { background: rgba(255,80,80,0.4); }
    }

    .summary-date-label { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.8; }
    .summary-date { font-size: 1.15rem; font-weight: 800; margin-top: 0.1rem; }
    .summary-row { display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 0; border-top: 1px solid rgba(255,255,255,0.15); font-size: 0.8rem; }
    .summary-label { opacity: 0.85; }
    .summary-value { font-weight: 700; font-size: 0.9rem; }
    .summary-bar-wrap { display: flex; align-items: center; gap: 0.5rem; }
    .summary-bar { width: 60px; height: 6px; background: rgba(255,255,255,0.3); border-radius: 3px; overflow: hidden; }
    .summary-bar-fill { height: 100%; background: white; border-radius: 3px; transition: width 0.4s ease; }

    .registry-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }

    .reg-card {
      background: #ffffff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 1rem;
      display: flex; flex-direction: column; gap: 0.75rem; transition: box-shadow 0.15s ease, border-color 0.15s ease;
      &:hover:not(.add-card) { border-color: #a7f3d0; box-shadow: 0 4px 12px rgba(0,121,107,0.08); }
    }

    .reg-card-top { display: flex; justify-content: space-between; align-items: flex-start; }

    .reg-avatar {
      width: 44px; height: 44px; background: linear-gradient(135deg, #00796b, #0ea99b);
      border-radius: 50%; display: flex; align-items: center; justify-content: center;
      font-size: 0.875rem; font-weight: 700; color: white;
    }

    .vehicle-plate-badge {
      background: #fef3c7; color: #92400e; font-size: 0.875rem; font-weight: 800;
      padding: 0.3rem 0.65rem; border-radius: 6px; border: 1px solid #fde68a;
    }

    .reg-card-actions { display: flex; gap: 0.15rem; }

    .reg-action-btn {
      width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center;
      border: none; background: transparent; border-radius: 5px; cursor: pointer; color: #9ca3af; transition: var(--transition-ui);
      svg { width: 13px; height: 13px; }
      &:hover { background: #f3f4f6; color: #374151; }
      &.danger:hover { background: #fee2e2; color: #b91c1c; }
    }

    .reg-info {
      .reg-name { font-size: 0.875rem; font-weight: 700; color: #1f2937; margin-bottom: 0.2rem; }
      .reg-detail { font-size: 0.75rem; color: #6b7280; word-break: break-all; }
    }

    .reg-badge { display: inline-block; font-size: 0.7rem; font-weight: 700; padding: 0.15rem 0.55rem; border-radius: 20px; background: #e8f5f2; color: #00796b; }

    .add-card {
      border-style: dashed; align-items: center; justify-content: center; cursor: pointer; min-height: 130px; background: #fafbfc;
      &:hover { background: #f0fdf9; border-color: #00796b; }
    }

    .add-icon {
      width: 36px; height: 36px; background: #e8f5f2; border-radius: 50%; display: flex; align-items: center;
      justify-content: center; color: #00796b; margin-bottom: 0.5rem;
      svg { width: 18px; height: 18px; }
    }

    .add-label { font-size: 0.75rem; color: #6b7280; text-align: center; }

    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(15,23,42,0.5); backdrop-filter: blur(3px);
      z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 1.5rem;
      animation: fadeInBd 0.15s ease;
    }

    @keyframes fadeInBd { from { opacity: 0; } to { opacity: 1; } }

    .modal-panel {
      background: var(--bg-card);
      border-radius: var(--radius-lg);
      width: 100%;
      max-width: 480px;
      padding: 1.75rem;
      box-shadow: var(--shadow-2xl);
      animation: slideUpMd 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      max-height: 90vh;
      overflow-y: auto;
    }

    .wide-modal { max-width: 640px; }

    @keyframes slideUpMd {
      from { opacity: 0; transform: translateY(14px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .modal-title {
      font-size: var(--heading-modal-size);
      font-weight: var(--heading-modal-weight);
      color: var(--text-slate-900);
      margin-bottom: 0.25rem;
    }
    .modal-sub {
      font-size: var(--font-size-base);
      color: var(--text-muted);
      margin-bottom: 1.25rem;
    }

    .modal-section-label {
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--color-primary-dark);
      border-bottom: 1px solid var(--border-light);
      padding-bottom: 0.4rem;
      margin-bottom: 0.75rem;
    }

    .form-field { margin-bottom: 0.9rem; }

    .form-label {
      display: block;
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--text-slate-800);
      margin-bottom: 0.35rem;
    }

    .form-input {
      width: 100%;
      border: 1px solid var(--border-medium);
      border-radius: var(--radius-md);
      padding: 0.55rem 0.75rem;
      font-size: 0.8125rem;
      color: var(--text-primary);
      background: var(--bg-card);
      outline: none;
      font-family: inherit;
      transition: border-color 0.15s ease;
      box-sizing: border-box;

      &:focus {
        border-color: var(--color-primary);
        background: var(--bg-card);
        box-shadow: 0 0 0 2px var(--color-primary-ring);
      }
      &::placeholder { color: var(--text-light); }
    }

    .form-textarea { resize: vertical; min-height: 70px; }

    .form-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }

    .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 0.65rem;
      margin-top: 1.25rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border-light);
    }

    .btn-cancel {
      padding: 0.55rem 1.1rem;
      background: transparent;
      color: var(--text-secondary);
      border: 1px solid var(--border-medium);
      border-radius: var(--radius-sm);
      font-size: 0.775rem;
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
      padding: 0.55rem 1.25rem;
      background: var(--color-primary);
      color: var(--bg-card);
      border: none;
      border-radius: var(--radius-sm);
      font-size: 0.775rem;
      font-weight: var(--font-weight-bold);
      letter-spacing: 0.04em;
      cursor: pointer;
      transition: var(--transition-ui);

      &:hover {
        background: var(--color-primary-dark);
        transform: translateY(-1px);
      }
    }
  `]
})
export class TravelOrderComponent {
  private readonly router = inject(Router);
  private readonly sections = inject(SectionTransitionService);
  private readonly route = inject(ActivatedRoute);
  private readonly sectionUrl = inject(SectionUrlService);
  private readonly authService = inject(AuthService);

  /* ─── Tab ─── */
  readonly navItems: NavItem[] = [
    { id: 'travel-records', label: 'Travel Records', shortLabel: 'Records', iconPath: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z', iconPath2: 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
    { id: 'driver-registry', label: 'Driver Registry', shortLabel: 'Drivers', iconPath: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', iconPath2: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
    { id: 'vehicle-registry', label: 'Vehicle Registry', shortLabel: 'Vehicles', iconPath: 'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2', iconPath2: 'M7 17h10M9 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM19 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z' }
  ];


  activeTab = signal<TravelOrderTab>('travel-records');
  setTab(t: TravelOrderTab): void {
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
      if (t !== this.activeTab()) this.sections.switch(TAB_ORDER, this.activeTab(), t, () => this.activeTab.set(t));
    });

  readonly crumbs = computed<Crumb[]>(() => [
    { label: 'Dashboards', route: '/portal' },
    { label: 'Travel Order', action: () => this.setTab('travel-records') },
    { label: this.navItems.find((n) => n.id === this.activeTab())?.label ?? '' }
  ]);

  /* ─── Today ─── */
  private readonly localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  readonly todayIso = this.localIso(new Date());
  readonly todayLabel = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  private idSeq = 0;
  /** Unique local id (stands in for the server-generated id until the backend exists). */
  private uid(): string { return `${Date.now()}-${++this.idSeq}`; }
  formError = '';
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private flash(msg: string, kind: 'success' | 'error' | 'warning' | 'info' = 'success'): void {
    this.toast.show(kind, msg);
  }

  /* ─── Filters ─── */
  logSearch = signal('');
  logFilter = signal<'all'>('all');
  vehicleFilter = signal('all');
  driverSearch = signal('');
  vehicleSearch = signal('');
  logDateFilter = signal('');        // ISO "YYYY-MM-DD", empty = show today

  clearFilters(): void {
    this.logSearch.set('');
    this.vehicleFilter.set('all');
    this.logDateFilter.set('');
  }

  /* ─── Selected Ticket ─── */
  selectedTicket = signal<TravelTicket | null>(null);
  selectTicket(t: TravelTicket): void { this.selectedTicket.set(t); }

  /* ─── Data ─── */
  // TODO(backend): no API contract exists yet for Travel Order tickets/drivers/vehicles.
  // This also has no service layer — currently mock data lives directly in the component.
  // Needs: a TravelOrderDataService (mirroring AdminDataService's pattern) + backend endpoints to be spec'd.
  // Model: TravelTicket[]
  private _tickets = signal<TravelTicket[]>([]);

  // TODO(backend): no API contract exists yet for Travel Order tickets/drivers/vehicles.
  // This also has no service layer — currently mock data lives directly in the component.
  // Needs: a TravelOrderDataService (mirroring AdminDataService's pattern) + backend endpoints to be spec'd.
  // Model: Driver[]
  private _drivers = signal<Driver[]>([]);

  // TODO(backend): no API contract exists yet for Travel Order tickets/drivers/vehicles.
  // This also has no service layer — currently mock data lives directly in the component.
  // Needs: a TravelOrderDataService (mirroring AdminDataService's pattern) + backend endpoints to be spec'd.
  // Model: Vehicle[]
  private _vehicles = signal<Vehicle[]>([]);

  drivers = this._drivers.asReadonly();
  vehicles = this._vehicles.asReadonly();

  /* ─── Computed ─── */
  filteredTickets = computed(() => {
    let tickets = this._tickets();

    const dateF = this.logDateFilter();
    if (dateF) tickets = tickets.filter(t => t.dateIso === dateF);

    const q = this.logSearch().trim().toLowerCase();
    if (q) tickets = tickets.filter(t =>
      t.driverName.toLowerCase().includes(q) ||
      t.destination.toLowerCase().includes(q) ||
      t.ttNo.toLowerCase().includes(q) ||
      t.poNo.toLowerCase().includes(q)
    );

    const vf = this.vehicleFilter();
    if (vf !== 'all') tickets = tickets.filter(t => t.vehicleType.includes(vf));

    return tickets;
  });

  filteredDrivers = computed(() => {
    const q = this.driverSearch().trim().toLowerCase();
    if (!q) return this._drivers();
    return this._drivers().filter(d => d.name.toLowerCase().includes(q) || d.licenseNo.toLowerCase().includes(q));
  });

  filteredVehicles = computed(() => {
    const q = this.vehicleSearch().trim().toLowerCase();
    if (!q) return this._vehicles();
    return this._vehicles().filter(v => v.plateNo.toLowerCase().includes(q) || v.type.toLowerCase().includes(q) || v.makeModel.toLowerCase().includes(q));
  });

  /** How many travel records each driver / vehicle appears on (derived, always in sync). */
  driverAssignments = computed(() => this.countBy(t => t.driverId));
  vehicleAssignments = computed(() => this.countBy(t => t.vehicleId));
  private countBy(key: (t: TravelTicket) => string): Map<string, number> {
    const m = new Map<string, number>();
    for (const t of this._tickets()) m.set(key(t), (m.get(key(t)) ?? 0) + 1);
    return m;
  }

  daySummary = computed(() => {
    const all = this._tickets();
    const targetDate = this.logDateFilter() || this.todayIso;
    const day = all.filter(t => t.dateIso === targetDate);
    return {
      tripsLogged: day.length,
      fuelLiters: day.reduce((sum, t) => sum + (Number(t.gasoline) || 0), 0),
    };
  });

  get activeDateLabel(): string {
    const d = this.logDateFilter();
    if (!d) return this.todayLabel;
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
  }

  /* ─── Create Travel Order ─── */
  showCreateTO = false;
  toForm = this.blankToForm();

  /** Running counter so TT/PO numbers are never reused, even after a record is deleted. */
  private ticketSeq = 0;
  get nextTicketLabel(): string {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(2);
    return `TT-${mm}${dd}${yy}-${String(this.ticketSeq + 1).padStart(3, '0')}`;
  }

  blankToForm() {
    return { date: this.localIso(new Date()), driverId: '', vehicleId: '', fuelType: '', destination: '', purpose: '', gasoline: 20 };
  }
  openCreateTO(): void { this.toForm = this.blankToForm(); this.formError = ''; this.showCreateTO = true; }
  onVehicleChange(vehicleId: string): void {
    const vehicle = this._vehicles().find(v => v.id === vehicleId);
    this.toForm.fuelType = vehicle?.fuelType ?? '';
  }
  closeCreateTO(e: MouseEvent | null): void {
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop')) this.showCreateTO = false;
    else if (!e) this.showCreateTO = false;
  }
  saveTO(): void {
    const f = this.toForm;
    const driver = this._drivers().find(d => d.id === f.driverId);
    const vehicle = this._vehicles().find(v => v.id === f.vehicleId);
    if (!f.date) { this.formError = 'Please select a date.'; return; }
    if (!driver) { this.formError = 'Please select a driver. Add one in the Driver Registry first if the list is empty.'; return; }
    if (!vehicle) { this.formError = 'Please select a vehicle. Add one in the Vehicle Registry first if the list is empty.'; return; }
    if (!f.destination.trim()) { this.formError = 'Please enter the place to be visited.'; return; }
    const liters = Number(f.gasoline);
    if (!Number.isFinite(liters) || liters < 0) { this.formError = 'Issued gasoline must be 0 or more liters.'; return; }

    const [yy, mm, dd] = f.date.split('-');
    const datePart = `${mm}${dd}${yy.slice(2)}`;
    const seq = String(++this.ticketSeq).padStart(3, '0');
    const ticket: TravelTicket = {
      id: this.uid(),
      ttNo: `TT-${datePart}-${seq}`,
      poNo: `PO-${datePart}-${seq}`,
      driverId: driver.id,
      vehicleId: vehicle.id,
      driverName: driver.name,
      vehiclePlate: vehicle.plateNo,
      vehicleType: `${vehicle.makeModel ? vehicle.makeModel + ' ' : ''}(${vehicle.type})`,
      vehicleFuelType: vehicle.fuelType,
      destination: f.destination.trim(),
      purpose: f.purpose.trim(),
      date: new Date(Number(yy), Number(mm) - 1, Number(dd)).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      dateIso: f.date,
      gasoline: liters,
      printed: false
    };
    this._tickets.update(ts => [ticket, ...ts]);
    this.selectedTicket.set(ticket);
    this.showCreateTO = false;
    this.flash(`Travel order ${ticket.ttNo} was created.`);
  }

  /* ─── Delete Travel Order ─── */
  async deleteTicket(ticket: TravelTicket, e: MouseEvent | null): Promise<void> {
    if (e) { e.stopPropagation(); }
    const ok = await this.confirm.danger({
      title: 'Delete travel order?',
      message: `Delete ${ticket.ttNo} for ${ticket.driverName}?` + (ticket.printed ? ' It has already been printed.' : ''),
      detail: 'This cannot be undone.',
      confirmText: 'Delete travel order'
    });
    if (!ok) return;
    this._tickets.update(ts => ts.filter(t => t.id !== ticket.id));
    if (this.selectedTicket()?.id === ticket.id) this.selectedTicket.set(null);
    this.flash(`Travel order ${ticket.ttNo} was deleted.`);
  }

  /* ─── Driver CRUD ─── */
  showAddDriver = false;
  editingDriverId: string | null = null;
  driverForm = { name: '', licenseNo: '' };
  private initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/);
    return parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : name.trim().slice(0, 2).toUpperCase();
  }
  openAddDriver(): void { this.driverForm = { name: '', licenseNo: '' }; this.editingDriverId = null; this.formError = ''; this.showAddDriver = true; }
  closeAddDriver(e: MouseEvent | null): void {
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop')) this.showAddDriver = false;
    else if (!e) this.showAddDriver = false;
  }
  saveDriver(): void {
    const name = this.driverForm.name.trim();
    const licenseNo = this.driverForm.licenseNo.trim();
    if (!name) { this.formError = 'Please enter the driver\'s name.'; return; }
    const dupLicense = licenseNo && this._drivers().some(d => d.id !== this.editingDriverId && d.licenseNo.trim().toLowerCase() === licenseNo.toLowerCase());
    if (dupLicense) { this.formError = 'A driver with this license number already exists.'; return; }
    if (this.editingDriverId) {
      this._drivers.update(ds => ds.map(d => (d.id === this.editingDriverId ? { ...d, name, licenseNo, initials: this.initialsOf(name) } : d)));
    } else {
      this._drivers.update(ds => [...ds, { id: this.uid(), name, licenseNo, initials: this.initialsOf(name) }]);
    }
    this.flash(this.editingDriverId ? `${name} was updated.` : `${name} was added to the driver registry.`);
    this.showAddDriver = false;
    this.editingDriverId = null;
  }
  editDriver(d: Driver): void { this.driverForm = { name: d.name, licenseNo: d.licenseNo }; this.editingDriverId = d.id; this.formError = ''; this.showAddDriver = true; }
  async removeDriver(d: Driver): Promise<void> {
    const used = this.driverAssignments().get(d.id) ?? 0;
    if (used > 0) { this.flash(`Can't remove ${d.name}: used on ${used} travel record${used > 1 ? 's' : ''}. Delete those records first.`, 'warning'); return; }
    const ok = await this.confirm.danger({ title: 'Remove driver?', message: `Remove ${d.name} from the driver registry?`, detail: 'This cannot be undone.', confirmText: 'Remove' });
    if (!ok) return;
    this._drivers.update(ds => ds.filter(dr => dr.id !== d.id));
    this.flash(`${d.name} was removed.`);
  }

  /* ─── Vehicle CRUD ─── */
  showAddVehicle = false;
  editingVehicleId: string | null = null;
  vehicleForm: { plateNo: string; type: VehicleType | ''; makeModel: string; fuelType: string } = { plateNo: '', type: '', makeModel: '', fuelType: '' };
  openAddVehicle(): void { this.vehicleForm = { plateNo: '', type: '', makeModel: '', fuelType: '' }; this.editingVehicleId = null; this.formError = ''; this.showAddVehicle = true; }
  closeAddVehicle(e: MouseEvent | null): void {
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop')) this.showAddVehicle = false;
    else if (!e) this.showAddVehicle = false;
  }
  saveVehicle(): void {
    const plateNo = this.vehicleForm.plateNo.trim();
    const norm = (p: string) => p.replace(/\s+/g, '').toLowerCase();
    if (!plateNo) { this.formError = 'Please enter the plate number.'; return; }
    if (!this.vehicleForm.type) { this.formError = 'Please select a vehicle type.'; return; }
    if (this._vehicles().some(v => v.id !== this.editingVehicleId && norm(v.plateNo) === norm(plateNo))) { this.formError = 'A vehicle with this plate number already exists.'; return; }
    const data = { plateNo, type: this.vehicleForm.type as VehicleType, makeModel: this.vehicleForm.makeModel.trim(), fuelType: this.vehicleForm.fuelType };
    if (this.editingVehicleId) {
      this._vehicles.update(vs => vs.map(v => (v.id === this.editingVehicleId ? { ...v, ...data } : v)));
    } else {
      this._vehicles.update(vs => [...vs, { id: this.uid(), ...data }]);
    }
    this.flash(this.editingVehicleId ? `${plateNo} was updated.` : `${plateNo} was added to the vehicle registry.`);
    this.showAddVehicle = false;
    this.editingVehicleId = null;
  }
  editVehicle(v: Vehicle): void { this.vehicleForm = { plateNo: v.plateNo, type: v.type, makeModel: v.makeModel, fuelType: v.fuelType }; this.editingVehicleId = v.id; this.formError = ''; this.showAddVehicle = true; }
  async removeVehicle(v: Vehicle): Promise<void> {
    const used = this.vehicleAssignments().get(v.id) ?? 0;
    if (used > 0) { this.flash(`Can't remove ${v.plateNo}: used on ${used} travel record${used > 1 ? 's' : ''}. Delete those records first.`, 'warning'); return; }
    const ok = await this.confirm.danger({ title: 'Remove vehicle?', message: `Remove ${v.plateNo} from the vehicle registry?`, detail: 'This cannot be undone.', confirmText: 'Remove' });
    if (!ok) return;
    this._vehicles.update(vs => vs.filter(veh => veh.id !== v.id));
    this.flash(`${v.plateNo} was removed.`);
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
    const ticket = this.selectedTicket();
    if (!mode || !ticket) return;
    // Mark as printed
    this._tickets.update(ts => ts.map(t => t.id === ticket.id ? { ...t, printed: true } : t));
    this.selectedTicket.set({ ...ticket, printed: true });
    this.showPrintConfirm = false;
    this.pendingPrintMode = null;
    this.printSlips(mode);
  }

  cancelPrint(): void {
    this.showPrintConfirm = false;
    this.pendingPrintMode = null;
  }

  printPO(): void { this.requestPrint('po'); }
  printAll(): void { this.requestPrint('all'); }

  /**
   * Prints the Trip Ticket (top half) and Purchase Order (bottom half) on one A4 sheet,
   * separated by a dashed cut line. "po" prints only the PO slip in the bottom half.
   * Runs in an isolated hidden iframe so none of the app's UI ends up on paper.
   */
  private printSlips(mode: 'all' | 'po'): void {
    const t = this.selectedTicket();
    if (!t) return;
    const esc = (v: unknown): string =>
      String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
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

    const body = mode === 'all'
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
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(frame);
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!win || !doc) { frame.remove(); return; }
    doc.open();
    doc.write(html);
    doc.close();
    const cleanup = () => frame.remove();
    win.addEventListener('afterprint', cleanup);
    setTimeout(cleanup, 120000);
    // Wait for the Petron logo to finish loading so it always appears on the printout
    const imgs = Array.from(doc.images);
    const loaded = Promise.all(imgs.map((img) => img.complete ? Promise.resolve() : new Promise<void>((res) => {
      img.addEventListener('load', () => res());
      img.addEventListener('error', () => res());
    })));
    const timeout = new Promise<void>((res) => setTimeout(res, 3000));
    Promise.race([loaded, timeout]).then(() => setTimeout(() => { win.focus(); win.print(); }, 100));
  }

  /* ─── Auth ─── */
  logout(): void { void this.authService.signOut(); }
  goToPortal(): void { this.router.navigate(['/portal']); }
}
