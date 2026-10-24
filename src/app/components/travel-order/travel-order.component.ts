import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { SectionTransitionService } from '../../motion/section-transition.service';

/* ─── Models ─── */
export type VehicleType = 'SUV' | 'Pickup' | 'Van' | 'Sedan' | 'Bus' | 'Truck';
export type TravelOrderTab = 'travel-records' | 'driver-registry' | 'vehicle-registry';
export type TicketStatus = 'active' | 'completed' | 'pending';

export interface Driver {
  id: string;
  name: string;
  licenseNo: string;
  initials: string;
  assignments: number;
}

export interface Vehicle {
  id: string;
  plateNo: string;
  type: VehicleType;
  makeModel: string;
  fuelType: string;
  assignments: number;
}

export interface TravelTicket {
  id: string;
  ttNo: string;
  poNo: string;
  driverName: string;
  vehiclePlate: string;
  vehicleType: string;
  vehicleFuelType: string;
  destination: string;
  purpose: string;
  date: string;
  gasoline: number;
  status: TicketStatus;
}

/* ─── Component ─── */
/** Sidebar order: decides whether a tab rises from below or drops from above */
const TAB_ORDER: readonly TravelOrderTab[] = ['travel-records', 'driver-registry', 'vehicle-registry'];

@Component({
  selector: 'app-travel-order',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="to-shell">

      <!-- ══ Left Sidebar ══ -->
      <aside class="to-sidebar">
        <div class="sidebar-logo">
          <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" class="brand-svg">
            <path d="M8 56V12L24 34L32 24L40 34L56 12V56H44V29L32 46L20 29V56H8Z" fill="#00796B"/>
          </svg>
        </div>

        <nav class="sidebar-nav">
          <p class="sidebar-group-label">Records</p>
          <button class="sidebar-link" [class.active]="activeTab() === 'travel-records'" (click)="setTab('travel-records')">
            <span class="sidebar-icon">
              <svg viewBox="0 0 20 20" fill="currentColor"><path d="M9 4.804A7.968 7.968 0 005.5 4c-1.255 0-2.443.29-3.5.804v10A7.969 7.969 0 015.5 14c1.669 0 3.218.51 4.5 1.385A7.962 7.962 0 0114.5 14c1.255 0 2.443.29 3.5.804v-10A7.968 7.968 0 0014.5 4c-1.255 0-2.443.29-3.5.804V12a1 1 0 11-2 0V4.804z"/></svg>
            </span>
            <span class="sidebar-label">Travel Records</span>
          </button>

          <p class="sidebar-group-label" style="margin-top:1rem">Registry</p>
          <button class="sidebar-link" [class.active]="activeTab() === 'driver-registry'" (click)="setTab('driver-registry')">
            <span class="sidebar-icon">
              <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd"/></svg>
            </span>
            <span class="sidebar-label">Driver Registry</span>
          </button>
          <button class="sidebar-link" [class.active]="activeTab() === 'vehicle-registry'" (click)="setTab('vehicle-registry')">
            <span class="sidebar-icon">
              <svg viewBox="0 0 20 20" fill="currentColor"><path d="M8 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM15 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z"/><path d="M3 4a1 1 0 00-1 1v10a1 1 0 001 1h1.05a2.5 2.5 0 014.9 0H10a1 1 0 001-1v-1h3a1 1 0 00.8-.4l3-4a1 1 0 00.2-.6V8a1 1 0 00-1-1h-3.5l-1.276-3.19A1 1 0 0011.315 3H4a1 1 0 00-1 1zm1 1h6.315l1.2 3H14v1.5l-2.4 3.2H11V9H4V5z"/></svg>
            </span>
            <span class="sidebar-label">Vehicle Registry</span>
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
      <main class="to-main">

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
                  <div class="summary-date-label">Today</div>
                  <div class="summary-date">Sept. {{ todayDay }}, {{ todayYear }}</div>
                </div>
                <div class="summary-row">
                  <span class="summary-label">Trips logged</span>
                  <span class="summary-value">{{ todaySummary().tripsLogged }}</span>
                </div>
                <div class="summary-row">
                  <span class="summary-label">Fuel Issued</span>
                  <div class="summary-bar-wrap">
                    <div class="summary-bar"><div class="summary-bar-fill" [style.width]="todaySummary().fuelPct + '%'"></div></div>
                    <span class="summary-value">{{ todaySummary().fuelPct }}%</span>
                  </div>
                </div>
                <div class="summary-row">
                  <span class="summary-label">Vehicles on field</span>
                  <span class="summary-value">{{ todaySummary().vehiclesOnField }}</span>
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
                      [class.active]="logSearch() || logFilter() !== 'all' || vehicleFilter() !== 'all'">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
                      Clear
                    </button>
                  </div>
                  <select class="filter-select" [ngModel]="logFilter()" (ngModelChange)="logFilter.set($event)" id="log-filter">
                    <option value="all">Filter by status</option>
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="pending">Pending</option>
                  </select>
                  <select class="filter-select" [ngModel]="vehicleFilter()" (ngModelChange)="vehicleFilter.set($event)" id="vehicle-filter">
                    <option value="all">Filter by vehicle type</option>
                    <option value="SUV">SUV</option>
                    <option value="Pickup">Pickup</option>
                    <option value="Van">Van</option>
                    <option value="Sedan">Sedan</option>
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
                        <span class="log-status" [class]="'status-' + t.status">{{ t.status | titlecase }}</span>
                        <button class="log-delete-btn" title="Delete" (click)="deleteTicket(t, $event)" id="delete-ticket-{{ t.id }}">
                          <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
                        </button>
                      </div>
                    </div>
                    <div class="log-driver">{{ t.driverName }}</div>
                    <div class="log-meta">{{ t.destination }}</div>
                    <div class="log-meta">{{ t.date }}</div>
                  </div>
                  <div class="log-empty" *ngIf="filteredTickets().length === 0">No travel records found.</div>
                </div>
              </div>
            </div>

            <!-- Document Preview Panel -->
            <div class="preview-panel">
              <ng-container *ngIf="selectedTicket() as ticket; else noSelection">
                <div class="preview-toolbar">
                  <span class="preview-ref">{{ ticket.ttNo }} &amp; {{ ticket.poNo }}</span>
                  <div class="preview-toolbar-actions">
                    <button class="preview-btn danger-btn" (click)="deleteTicket(ticket, null)" id="delete-selected-btn">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>
                      Delete
                    </button>
                    <button class="preview-btn" (click)="printPO()">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/></svg>
                      Print PO Slip Only
                    </button>
                    <button class="preview-btn primary" (click)="printAll()">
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
                      <div class="doc-sig-line">JOHN PHILIP &amp; UM</div>
                      <div class="doc-sig-sub">Signee over Printed Name of Driver, Municipal Agricultural Extension Volunteer</div>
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
                  <div class="doc-sig-row" style="margin-top:1.25rem">
                    <div class="doc-sig">
                      <div class="doc-sig-line">JOHN PHILIP R. UM</div>
                      <div class="doc-sig-sub">Signee over Printed Name of Driver, Municipal Agricultural Extension Volunteer</div>
                    </div>
                  </div>
                </div>

                <!-- Print Actions (below the document cards, matching design) -->
                <div class="print-actions-bar">
                  <span class="print-actions-hint">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/></svg>
                    Print Documents
                  </span>
                  <div class="print-actions-btns">
                    <button class="print-btn outline" (click)="printPO()" id="print-po-btn">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/></svg>
                      Print PO Slip Only
                    </button>
                    <button class="print-btn filled" (click)="printAll()" id="print-all-btn">
                      <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v6a2 2 0 002 2h1v1a1 1 0 001 1h8a1 1 0 001-1v-1h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a1 1 0 00-1-1H6a1 1 0 00-1 1zm8 0H7v3h6V4zm-1 9H8a1 1 0 110-2h4a1 1 0 110 2z" clip-rule="evenodd"/></svg>
                      Print Ticket + PO
                    </button>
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
                  <button class="reg-action-btn" title="Edit" (click)="editDriver(d)">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                  </button>
                  <button class="reg-action-btn danger" title="Remove" (click)="removeDriver(d)">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
                  </button>
                </div>
              </div>
              <div class="reg-info">
                <div class="reg-name">{{ d.name }}</div>
                <div class="reg-detail">{{ d.licenseNo }}</div>
              </div>
              <div class="reg-badge">{{ d.assignments }} assignments</div>
            </div>
            <div class="reg-card add-card" (click)="openAddDriver()">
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
                  <button class="reg-action-btn" title="Edit" (click)="editVehicle(v)">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z"/></svg>
                  </button>
                  <button class="reg-action-btn danger" title="Remove" (click)="removeVehicle(v)">
                    <svg viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/></svg>
                  </button>
                </div>
              </div>
              <div class="reg-info">
                <div class="reg-name">{{ v.type }}</div>
                <div class="reg-detail">{{ v.makeModel }}</div>
              </div>
              <div class="reg-badge">{{ v.assignments }} assignments</div>
            </div>
            <div class="reg-card add-card" (click)="openAddVehicle()">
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
      <div class="modal-panel wide-modal" id="create-to-modal">
        <h2 class="modal-title">Create Travel Order</h2>
        <div class="modal-section-label">TT-001 &mdash; Official Driver's Trip Ticket</div>
        <div class="form-row-2">
          <div class="form-field">
            <label class="form-label" for="to-date">Date</label>
            <input type="date" id="to-date" class="form-input" [(ngModel)]="toForm.date"/>
          </div>
          <div class="form-field">
            <label class="form-label" for="to-driver">Name of Driver</label>
            <select id="to-driver" class="form-input" [(ngModel)]="toForm.driverName">
              <option value="">Select driver...</option>
              <option *ngFor="let d of drivers()" [value]="d.name">{{ d.name }}</option>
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
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeCreateTO(null)" id="cancel-to-btn">CANCEL</button>
          <button class="btn-save" (click)="saveTO()" id="save-to-btn">SAVE TRAVEL ORDER</button>
        </div>
      </div>
    </div>

    <!-- ADD DRIVER MODAL -->
    <div class="modal-backdrop" *ngIf="showAddDriver" (click)="closeAddDriver($event)">
      <div class="modal-panel" id="add-driver-modal">
        <h2 class="modal-title">Add Driver</h2>
        <p class="modal-sub">They'll appear as a dropdown option on every trip ticket</p>
        <div class="form-field">
          <label class="form-label" for="driver-name">Driver Name</label>
          <input type="text" id="driver-name" class="form-input" placeholder="e.g. Juan Dela Cruz" [(ngModel)]="driverForm.name"/>
        </div>
        <div class="form-field">
          <label class="form-label" for="driver-license">License No.</label>
          <input type="text" id="driver-license" class="form-input" placeholder="e.g. N01-234-56789" [(ngModel)]="driverForm.licenseNo"/>
        </div>
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeAddDriver(null)" id="cancel-driver-btn">CANCEL</button>
          <button class="btn-save" (click)="saveDriver()" id="save-driver-btn">SAVE DRIVER</button>
        </div>
      </div>
    </div>

    <!-- ADD VEHICLE MODAL -->
    <div class="modal-backdrop" *ngIf="showAddVehicle" (click)="closeAddVehicle($event)">
      <div class="modal-panel" id="add-vehicle-modal">
        <h2 class="modal-title">Add Vehicle</h2>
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
        <div class="modal-footer">
          <button class="btn-cancel" (click)="closeAddVehicle(null)" id="cancel-vehicle-btn">CANCEL</button>
          <button class="btn-save" (click)="saveVehicle()" id="save-vehicle-btn">SAVE VEHICLE</button>
        </div>
      </div>
    </div>
  `,
  styles: [`

    .to-shell {
      display: flex;
      min-height: 100vh;
      background: #f4f6f8;
      font-family: var(--font-family);
    }

    .to-sidebar {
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

    .sidebar-logo { padding: 0 1.5rem 2rem; }
    .brand-svg { width: 44px; height: 44px; }

    .sidebar-nav {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      padding: 0 0.75rem;
      flex: 1;
    }

    .sidebar-group-label {
      font-size: 0.7rem;
      font-weight: 700;
      color: #9ca3af;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 0 0.75rem;
      margin: 0 0 0.2rem;
    }

    .sidebar-link {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      padding: 0.65rem 1rem;
      border-radius: 8px;
      font-size: 0.8125rem;
      font-weight: 600;
      color: #6b7280;
      background: transparent;
      width: 100%;
      text-align: left;
      border: none;
      cursor: pointer;
      transition: var(--transition-ui);

      &:hover:not(.active) { background: #f8fafc; color: #374151; }
      &.active { background: #e8f5f2; color: #00796b; }
    }

    .sidebar-icon {
      width: 18px; height: 18px; flex-shrink: 0; display: flex; align-items: center;
      svg { width: 18px; height: 18px; }
    }

    .sidebar-label { font-size: 0.8rem; }

    .sidebar-footer { padding: 0.75rem; border-top: 1px solid #f3f4f6; margin-top: auto; }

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
      transition: var(--transition-ui);
      &:hover { background: #fee2e2; color: #b91c1c; }
    }

    .to-main {
      flex: 1;
      padding: 2rem 2.25rem;
      overflow-y: auto;
      min-width: 0;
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

    /* Print Actions Bar — positioned below doc cards */
    .print-actions-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.85rem 1.25rem;
      border-top: 1px solid #e5e7eb;
      background: #f9fafb;
      flex-wrap: wrap;
      flex-shrink: 0;
    }

    .print-actions-hint {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.75rem;
      font-weight: 600;
      color: #9ca3af;
      svg { width: 14px; height: 14px; }
    }

    .print-actions-btns {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .print-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.775rem;
      font-weight: 700;
      padding: 0.5rem 1rem;
      border-radius: 7px;
      cursor: pointer;
      white-space: nowrap;
      transition: var(--transition-ui);
      svg { width: 14px; height: 14px; }

      &.outline {
        background: #ffffff;
        color: #374151;
        border: 1px solid #d1d5db;
        &:hover { background: #f3f4f6; border-color: #9ca3af; }
      }

      &.filled {
        background: #00796b;
        color: #ffffff;
        border: 1px solid #00796b;
        box-shadow: 0 2px 6px rgba(0,121,107,0.3);
        &:hover { background: #00695c; transform: translateY(-1px); box-shadow: 0 4px 10px rgba(0,121,107,0.4); }
      }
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
      &.status-active { background: #d1fae5; color: #065f46; }
      &.status-completed { background: #dbeafe; color: #1e40af; }
      &.status-pending { background: #fef3c7; color: #92400e; }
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
    }
    .summary-header { margin-bottom: 1rem; }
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
  private readonly authService = inject(AuthService);

  /* ─── Tab ─── */
  activeTab = signal<TravelOrderTab>('travel-records');
  setTab(t: TravelOrderTab): void {
    this.sections.switch(TAB_ORDER, this.activeTab(), t, () => this.activeTab.set(t));
  }

  /* ─── Today ─── */
  readonly todayDay = new Date().getDate();
  readonly todayYear = new Date().getFullYear();

  /* ─── Filters ─── */
  logSearch = signal('');
  logFilter = signal<'all' | 'active' | 'completed' | 'pending'>('all');
  vehicleFilter = signal('all');
  driverSearch = signal('');
  vehicleSearch = signal('');

  clearFilters(): void {
    this.logSearch.set('');
    this.logFilter.set('all');
    this.vehicleFilter.set('all');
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
    const q = this.logSearch().trim().toLowerCase();
    if (q) tickets = tickets.filter(t => t.driverName.toLowerCase().includes(q) || t.destination.toLowerCase().includes(q) || t.ttNo.toLowerCase().includes(q) || t.poNo.toLowerCase().includes(q));
    const f = this.logFilter();
    if (f !== 'all') tickets = tickets.filter(t => t.status === f);
    const vf = this.vehicleFilter();
    if (vf !== 'all') tickets = tickets.filter(t => t.vehicleType.toLowerCase().includes(vf.toLowerCase()));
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

  todaySummary = computed(() => ({
    tripsLogged: this._tickets().length,
    fuelPct: 100,
    vehiclesOnField: this._tickets().filter(t => t.status === 'active').length
  }));

  /* ─── Create Travel Order ─── */
  showCreateTO = false;
  toForm = this.blankToForm();

  blankToForm() {
    return { date: new Date().toISOString().split('T')[0], driverName: '', vehicleId: '', fuelType: '', destination: '', purpose: '', gasoline: 20 };
  }

  openCreateTO(): void { this.toForm = this.blankToForm(); this.showCreateTO = true; }

  onVehicleChange(vehicleId: string): void {
    const vehicle = this._vehicles().find(v => v.id === vehicleId);
    this.toForm.fuelType = vehicle?.fuelType ?? '';
  }

  closeCreateTO(e: MouseEvent | null): void {
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop')) this.showCreateTO = false;
    else if (!e) this.showCreateTO = false;
  }

  saveTO(): void {
    if (!this.toForm.driverName.trim() || !this.toForm.destination.trim()) return;
    const vehicle = this._vehicles().find(v => v.id === this.toForm.vehicleId);
    const count = this._tickets().length + 1;
    const ticket: TravelTicket = {
      id: Date.now().toString(),
      ttNo: `TT-${String(count).padStart(3, '0')}`,
      poNo: `PO-${String(count).padStart(3, '0')}`,
      driverName: this.toForm.driverName,
      vehiclePlate: vehicle?.plateNo ?? '',
      vehicleType: vehicle ? `${vehicle.makeModel} (${vehicle.type})` : '',
      vehicleFuelType: vehicle?.fuelType ?? this.toForm.fuelType,
      destination: this.toForm.destination,
      purpose: this.toForm.purpose,
      date: this.toForm.date ? new Date(this.toForm.date).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '',
      gasoline: this.toForm.gasoline,
      status: 'active'
    };
    this._tickets.update(ts => [ticket, ...ts]);
    this.selectedTicket.set(ticket);
    this.showCreateTO = false;
  }

  /* ─── Delete Travel Order ─── */
  deleteTicket(ticket: TravelTicket, e: MouseEvent | null): void {
    if (e) { e.stopPropagation(); }
    this._tickets.update(ts => ts.filter(t => t.id !== ticket.id));
    if (this.selectedTicket()?.id === ticket.id) this.selectedTicket.set(null);
  }

  /* ─── Driver CRUD ─── */
  showAddDriver = false;
  driverForm = { name: '', licenseNo: '' };

  openAddDriver(): void { this.driverForm = { name: '', licenseNo: '' }; this.showAddDriver = true; }

  closeAddDriver(e: MouseEvent | null): void {
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop')) this.showAddDriver = false;
    else if (!e) this.showAddDriver = false;
  }

  saveDriver(): void {
    if (!this.driverForm.name.trim()) return;
    const parts = this.driverForm.name.trim().split(' ');
    const initials = parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : this.driverForm.name.slice(0, 2).toUpperCase();
    this._drivers.update(ds => [...ds, { id: Date.now().toString(), name: this.driverForm.name, licenseNo: this.driverForm.licenseNo, initials, assignments: 0 }]);
    this.showAddDriver = false;
  }

  editDriver(d: Driver): void { this.driverForm = { name: d.name, licenseNo: d.licenseNo }; this.showAddDriver = true; }
  removeDriver(d: Driver): void { this._drivers.update(ds => ds.filter(dr => dr.id !== d.id)); }

  /* ─── Vehicle CRUD ─── */
  showAddVehicle = false;
  vehicleForm: { plateNo: string; type: VehicleType | ''; makeModel: string; fuelType: string } = { plateNo: '', type: '', makeModel: '', fuelType: '' };

  openAddVehicle(): void { this.vehicleForm = { plateNo: '', type: '', makeModel: '', fuelType: '' }; this.showAddVehicle = true; }

  closeAddVehicle(e: MouseEvent | null): void {
    if (e && (e.target as HTMLElement).classList.contains('modal-backdrop')) this.showAddVehicle = false;
    else if (!e) this.showAddVehicle = false;
  }

  saveVehicle(): void {
    if (!this.vehicleForm.plateNo.trim() || !this.vehicleForm.type) return;
    this._vehicles.update(vs => [...vs, { id: Date.now().toString(), plateNo: this.vehicleForm.plateNo, type: this.vehicleForm.type as VehicleType, makeModel: this.vehicleForm.makeModel, fuelType: this.vehicleForm.fuelType, assignments: 0 }]);
    this.showAddVehicle = false;
  }

  editVehicle(v: Vehicle): void { this.vehicleForm = { plateNo: v.plateNo, type: v.type, makeModel: v.makeModel, fuelType: v.fuelType }; this.showAddVehicle = true; }
  removeVehicle(v: Vehicle): void { this._vehicles.update(vs => vs.filter(veh => veh.id !== v.id)); }

  /* ─── Print ─── */
  printPO(): void { window.print(); }
  printAll(): void { window.print(); }

  /* ─── Auth ─── */
  logout(): void { this.authService.logout().subscribe(); }
  goToPortal(): void { this.router.navigate(['/portal']); }
}
