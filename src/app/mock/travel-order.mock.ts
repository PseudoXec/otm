import { FieldErrors } from '../models/api.models';
import {
  Driver, DriverRequest, TRAVEL_LIMITS as L, TravelTicket, TravelTicketRequest, Vehicle, VehicleRequest
} from '../models/travel-order.models';
import { mockError, registerMockRoutes } from './mock-routes';
import { paginate } from './mock-utils';

/**
 * In-memory Travel Order "server": drivers, vehicles and travel tickets (starting empty) with the same validation a real
 * API would do. Everything lives in these arrays, so changes last until the page is reloaded.
 */

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pretty = (dateIso: string) =>
  new Date(`${dateIso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

let seq = 100;
const uid = () => String(++seq);

type DriverRow = Omit<Driver, 'tripCount'>;
type VehicleRow = Omit<Vehicle, 'tripCount'>;
type TicketRow = Omit<TravelTicket, 'driverName' | 'vehiclePlate' | 'vehicleType' | 'vehicleFuelType' | 'date' | 'poNo'> & { po: boolean };

const fullName = (d: Pick<Driver, 'firstName' | 'middleName' | 'lastName' | 'suffix'>) =>
  [d.firstName, d.middleName, d.lastName, d.suffix].filter(Boolean).join(' ');
const initialsOf = (d: Pick<Driver, 'firstName' | 'lastName'>) => ((d.firstName[0] ?? '') + (d.lastName[0] ?? '')).toUpperCase();

// Starts empty: everything is created through the UI and lasts until the page is reloaded.
const drivers: DriverRow[] = [];
const vehicles: VehicleRow[] = [];
const tickets: TicketRow[] = [];
let ticketNo = 0;

const driverOf = (id: string) => drivers.find((d) => d.id === id);
const vehicleOf = (id: string) => vehicles.find((v) => v.id === id);
const tripsOfDriver = (id: string) => tickets.filter((t) => t.driverId === id).length;
const tripsOfVehicle = (id: string) => tickets.filter((t) => t.vehicleId === id).length;
const withDriverTrips = (d: DriverRow): Driver => ({ ...d, tripCount: tripsOfDriver(d.id) });
const withVehicleTrips = (v: VehicleRow): Vehicle => ({ ...v, tripCount: tripsOfVehicle(v.id) });

function toTicket(t: TicketRow): TravelTicket {
  const d = driverOf(t.driverId), v = vehicleOf(t.vehicleId);
  const { po, ...rest } = t;
  return {
    ...rest, poNo: po ? `PO-${t.id}` : 'No PO', driverName: d?.name ?? '', vehiclePlate: v?.plateNo ?? '',
    vehicleType: v?.type ?? '', vehicleFuelType: v?.fuelType ?? '', date: pretty(t.dateIso)
  };
}

const fail = (fieldErrors: FieldErrors) => mockError(400, 'Please check the highlighted fields.', fieldErrors);
const pg = (params: Record<string, string>) => ({ page: params['page'], pageSize: params['pageSize'] }) as Record<string, string>;
const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function validateTicket(b: TravelTicketRequest): FieldErrors {
  const e: FieldErrors = {};
  if (!b.date || !isIsoDate(b.date)) e['date'] = ['Please select a date.'];
  const d = driverOf(String(b.driverId));
  if (!b.driverId) e['driverId'] = ['Please choose a driver.'];
  else if (!d || !d.isActive) e['driverId'] = ['Please choose an active driver.'];
  const v = vehicleOf(String(b.vehicleId));
  if (!b.vehicleId) e['vehicleId'] = ['Please choose a vehicle.'];
  else if (!v || !v.isActive) e['vehicleId'] = ['Please choose an active vehicle.'];
  const dest = (b.destination ?? '').trim();
  if (!dest) e['destination'] = ['Please enter the destination.'];
  else if (dest.length > L.destination) e['destination'] = [`Keep this under ${L.destination} characters.`];
  if ((b.purpose ?? '').length > L.purpose) e['purpose'] = [`Keep this under ${L.purpose} characters.`];
  const liters = Number(b.gasoline);
  if (!Number.isInteger(liters) || liters < 0 || liters > L.maxLiters) e['gasoline'] = [`Enter 0 to ${L.maxLiters} whole liters.`];
  if (!(b.requestingOffice ?? '').trim()) e['requestingOffice'] = ['Please enter the requesting office.'];
  else if (b.requestingOffice.length > L.office) e['requestingOffice'] = [`Keep this under ${L.office} characters.`];
  if (!(b.requestingEmployee ?? '').trim()) e['requestingEmployee'] = ['Please enter the requesting employee.'];
  else if (b.requestingEmployee.length > L.employee) e['requestingEmployee'] = [`Keep this under ${L.employee} characters.`];
  return e;
}

function validateDriver(b: DriverRequest): FieldErrors {
  const e: FieldErrors = {};
  if (!(b.firstName ?? '').trim()) e['firstName'] = ['Please enter the first name.'];
  if (!(b.lastName ?? '').trim()) e['lastName'] = ['Please enter the last name.'];
  for (const k of ['firstName', 'middleName', 'lastName'] as const)
    if ((b[k] ?? '').length > L.driverName) e[k] = [`Keep this under ${L.driverName} characters.`];
  if (!(b.barangay ?? '').trim()) e['barangay'] = ['Please choose a barangay.'];
  if (!b.birthdate || !isIsoDate(b.birthdate)) e['birthdate'] = ['Please enter a valid birthdate.'];
  else if (b.birthdate > iso(new Date())) e['birthdate'] = ['Birthdate cannot be in the future.'];
  return e;
}

function validateVehicle(b: VehicleRequest, selfId?: string): FieldErrors {
  const e: FieldErrors = {};
  const plate = (b.plateNo ?? '').trim();
  if (!plate) e['plateNo'] = ['Please enter the plate number.'];
  else if (plate.length > L.plateNo) e['plateNo'] = [`Keep this under ${L.plateNo} characters.`];
  else if (vehicles.some((v) => v.id !== selfId && v.plateNo.toLowerCase() === plate.toLowerCase()))
    e['plateNo'] = ['A vehicle with this plate number already exists.'];
  if (!b.type) e['type'] = ['Please choose a vehicle type.'];
  if ((b.makeModel ?? '').length > L.makeModel) e['makeModel'] = [`Keep this under ${L.makeModel} characters.`];
  if (!(b.fuelType ?? '').trim()) e['fuelType'] = ['Please choose a fuel type.'];
  return e;
}

const driverFrom = (b: DriverRequest): Omit<DriverRow, 'id'> => {
  const f = { firstName: b.firstName.trim(), middleName: (b.middleName ?? '').trim(), lastName: b.lastName.trim(), suffix: (b.suffix ?? '').trim() };
  return { ...f, barangay: b.barangay.trim(), birthdate: b.birthdate, isActive: !!b.isActive, name: fullName(f), initials: initialsOf(f) };
};

export function registerTravelOrderMocks(): void {
  registerMockRoutes([
    /* Tickets */
    {
      method: 'GET', path: '/travel-orders/day-summary',
      handler: ({ params }) => {
        const day = tickets.filter((t) => t.dateIso === params['date']);
        return { body: { tripsLogged: day.length, fuelLiters: day.reduce((s, t) => s + t.gasoline, 0) } };
      }
    },
    {
      method: 'GET', path: '/travel-orders',
      handler: ({ params }) => {
        const q = (params['search'] ?? '').trim().toLowerCase();
        const rows = tickets.map(toTicket).filter((t) =>
          (!params['dateIso'] || t.dateIso === params['dateIso']) &&
          (!params['vehicleType'] || t.vehicleType === params['vehicleType']) &&
          (!q || [t.ttNo, t.driverName, t.vehiclePlate, t.destination, t.purpose, t.requestingOffice, t.requestingEmployee]
            .some((s) => s.toLowerCase().includes(q))))
          .sort((a, b) => b.dateIso.localeCompare(a.dateIso) || b.ttNo.localeCompare(a.ttNo));
        return { body: paginate(rows, pg(params), ['ttNo']) };
      }
    },
    {
      method: 'POST', path: '/travel-orders',
      handler: ({ body }) => {
        const b = body as TravelTicketRequest;
        const errors = validateTicket(b);
        if (Object.keys(errors).length) return fail(errors);
        const t: TicketRow = {
          id: uid(), ttNo: `TO-${b.date.slice(0, 4)}-${String(++ticketNo).padStart(4, '0')}`,
          driverId: String(b.driverId), vehicleId: String(b.vehicleId), destination: b.destination.trim(),
          purpose: (b.purpose ?? '').trim(), dateIso: b.date, gasoline: Number(b.gasoline),
          requestingOffice: b.requestingOffice.trim(), requestingEmployee: b.requestingEmployee.trim(), po: Number(b.gasoline) > 0
        };
        tickets.unshift(t);
        return { status: 201, body: { item: toTicket(t), message: `${t.ttNo} was created.` } };
      }
    },
    {
      method: 'DELETE', path: '/travel-orders/:id',
      handler: ({ params }) => {
        const i = tickets.findIndex((t) => t.id === params['id']);
        if (i < 0) return mockError(404, 'Travel order not found.');
        const [t] = tickets.splice(i, 1);
        return { body: { item: toTicket(t), message: `${t.ttNo} was deleted.` } };
      }
    },
    /* Drivers */
    {
      method: 'GET', path: '/drivers',
      handler: ({ params }) => {
        const q = (params['search'] ?? '').trim().toLowerCase();
        const rows = drivers.filter((d) => (params['active'] !== 'true' || d.isActive) &&
          (!q || d.name.toLowerCase().includes(q) || d.barangay.toLowerCase().includes(q))).map(withDriverTrips);
        return { body: paginate(rows, pg(params), ['name']) };
      }
    },
    {
      method: 'POST', path: '/drivers',
      handler: ({ body }) => {
        const b = body as DriverRequest;
        const errors = validateDriver(b);
        if (Object.keys(errors).length) return fail(errors);
        const d: DriverRow = { id: uid(), ...driverFrom(b) };
        drivers.push(d);
        return { status: 201, body: { item: withDriverTrips(d), message: 'Driver added.' } };
      }
    },
    {
      method: 'PUT', path: '/drivers/:id',
      handler: ({ params, body }) => {
        const d = driverOf(params['id']);
        if (!d) return mockError(404, 'Driver not found.');
        const b = body as DriverRequest;
        const errors = validateDriver(b);
        if (Object.keys(errors).length) return fail(errors);
        Object.assign(d, driverFrom(b));
        return { body: { item: withDriverTrips(d), message: 'Driver updated.' } };
      }
    },
    {
      method: 'DELETE', path: '/drivers/:id',
      handler: ({ params }) => {
        const i = drivers.findIndex((d) => d.id === params['id']);
        if (i < 0) return mockError(404, 'Driver not found.');
        const used = tripsOfDriver(drivers[i].id);
        if (used) return mockError(400, `Can't remove ${drivers[i].name}: they are on ${used} travel record${used > 1 ? 's' : ''}. Mark them inactive instead.`);
        drivers.splice(i, 1);
        return { body: { item: null, message: 'Driver removed.' } };
      }
    },
    /* Vehicles */
    {
      method: 'GET', path: '/vehicles',
      handler: ({ params }) => {
        const q = (params['search'] ?? '').trim().toLowerCase();
        const rows = vehicles.filter((v) => (params['active'] !== 'true' || v.isActive) &&
          (!q || [v.plateNo, v.type, v.makeModel, v.fuelType].some((s) => s.toLowerCase().includes(q)))).map(withVehicleTrips);
        return { body: paginate(rows, pg(params), ['plateNo']) };
      }
    },
    {
      method: 'POST', path: '/vehicles',
      handler: ({ body }) => {
        const b = body as VehicleRequest;
        const errors = validateVehicle(b);
        if (Object.keys(errors).length) return fail(errors);
        const v: VehicleRow = { id: uid(), plateNo: b.plateNo.trim(), type: b.type, makeModel: (b.makeModel ?? '').trim(), fuelType: b.fuelType, isActive: !!b.isActive };
        vehicles.push(v);
        return { status: 201, body: { item: withVehicleTrips(v), message: 'Vehicle added.' } };
      }
    },
    {
      method: 'PUT', path: '/vehicles/:id',
      handler: ({ params, body }) => {
        const v = vehicleOf(params['id']);
        if (!v) return mockError(404, 'Vehicle not found.');
        const b = body as VehicleRequest;
        const errors = validateVehicle(b, v.id);
        if (Object.keys(errors).length) return fail(errors);
        Object.assign(v, { plateNo: b.plateNo.trim(), type: b.type, makeModel: (b.makeModel ?? '').trim(), fuelType: b.fuelType, isActive: !!b.isActive });
        return { body: { item: withVehicleTrips(v), message: 'Vehicle updated.' } };
      }
    },
    {
      method: 'DELETE', path: '/vehicles/:id',
      handler: ({ params }) => {
        const i = vehicles.findIndex((v) => v.id === params['id']);
        if (i < 0) return mockError(404, 'Vehicle not found.');
        const used = tripsOfVehicle(vehicles[i].id);
        if (used) return mockError(400, `Can't remove ${vehicles[i].plateNo}: it is on ${used} travel record${used > 1 ? 's' : ''}. Mark it inactive instead.`);
        vehicles.splice(i, 1);
        return { body: { item: null, message: 'Vehicle removed.' } };
      }
    }
  ]);
}
