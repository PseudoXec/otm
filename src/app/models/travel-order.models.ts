export type VehicleType = 'SUV' | 'Pickup' | 'Van' | 'Sedan' | 'Bus' | 'Truck' | 'EBike Service';
export type DocumentKind = 'ongoing' | 'outgoing' | 'cheque';
export type TravelOrderTab = DocumentKind | 'travel-records' | 'driver-registry' | 'vehicle-registry';

/** One line in the Ongoing / Outgoing / Cheque logs. `title` is the Title, or the Name on Cheque for cheques. */
export interface DocumentEntry {
  id: string;
  kind: DocumentKind;
  dateIso: string;
  title: string;
  particulars: string;
  amount: number;
}
export interface DocumentEntryInput {
  dateIso: string;
  title: string;
  particulars: string;
  amount: number;
}

export interface Driver {
  id: string;
  name: string;
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  barangay: string;
  /** YYYY-MM-DD */
  birthdate: string;
  isActive: boolean;
  initials: string;
  /** Travel records this driver is on. Worked out by the server. */
  tripCount: number;
}

export interface Vehicle {
  id: string;
  plateNo: string;
  type: VehicleType;
  makeModel: string;
  fuelType: string;
  isActive: boolean;
  /** Travel records this vehicle is on. Worked out by the server. */
  tripCount: number;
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
  requestingOffice: string;
  requestingEmployee: string;
}

/* ─── Requests ─── */
export interface TravelTicketRequest {
  /** ISO date, YYYY-MM-DD */
  date: string;
  driverId: string;
  vehicleId: string;
  destination: string;
  purpose: string;
  gasoline: number;
  requestingOffice: string;
  requestingEmployee: string;
}

export interface DriverRequest {
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
  barangay: string;
  birthdate: string;
  isActive: boolean;
}

export interface VehicleRequest {
  plateNo: string;
  type: VehicleType;
  makeModel: string;
  fuelType: string;
  isActive: boolean;
}

/* ─── Responses ─── */
export interface DaySummary {
  tripsLogged: number;
  fuelLiters: number;
}

export interface TicketFilters {
  /** ISO date; empty = all dates */
  dateIso?: string;
  /** Vehicle type text, e.g. "SUV" */
  vehicleType?: string;
}

/** Field limits shared by the forms and the mock server. */
export const TRAVEL_LIMITS = {
  destination: 120,
  purpose: 250,
  driverName: 100,
  office: 150,
  employee: 150,
  plateNo: 15,
  makeModel: 60,
  maxLiters: 500,
  docTitle: 120,
  docParticulars: 250,
  docMaxAmount: 999999999.99
} as const;

/** Totals from GET /api/Otm/dashboard (the Travel Order part). */
export interface TravelOverview {
  drivers: { active: number; total: number };
  vehicles: { active: number; total: number };
  travelOrders: { thisMonth: number; total: number };
  fuel: { thisMonth: number; total: number };
}

/** One fuel purchase order (GET /api/Otm/fuel-purchase-orders). */
export interface FuelOrder {
  id: string;
  poNo: string;
  quantity: number;
  purpose: string;
  requestingPerson: string;
  /** YYYY-MM-DD */
  dateIso: string;
  /** "Dec 1, 2026" */
  date: string;
}
export interface FuelOrderRequest {
  quantity: number;
  purpose: string;
  requestingPerson: string;
  /** YYYY-MM-DD */
  date: string;
}
