import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, expand, map, reduce, switchMap } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { MutationResult, Paginated, PageQuery } from '../models/api.models';
import {
  DaySummary, Driver, DriverRequest, TravelTicket, TravelTicketRequest, Vehicle, VehicleRequest, VehicleType
} from '../models/travel-order.models';

const BASE = '/api/Otm';
const ORDERS = `${BASE}/travel-orders`;
const DRIVERS = `${BASE}/drivers`;
const VEHICLES = `${BASE}/vehicles`;
const FUEL = `${BASE}/fuel-purchase-orders`;

type Params = Record<string, string | number | boolean | undefined>;
interface PagedResult<T> { items: T[]; totalCount: number; pageNumber: number; totalPages: number; hasNextPage: boolean; }
interface OrderDto {
  id: number; travelOrderNumber: string; driverId: number; driverFullName?: string; vehicleId: number;
  vehiclePlateNumber?: string; vehicleType?: string; purpose: string; destination: string;
  requestingOffice: string; requestingEmployee: string; dateOfTravel: string;
}
interface DriverDto {
  id: number; firstName: string; middleName?: string; lastName: string; suffix?: string;
  barangay: string; birthdate: string; isActive: boolean;
}
interface VehicleDto {
  id: number; plateNumber: string; vehicleType: string; vehicleModel: string; fuelType: string; isActive: boolean;
}
interface FuelDto { id: number; fuelQuantity: number; purpose: string; }

/** The API has no link between a fuel PO and a travel order, so the order number is tagged in the purpose. */
const tag = (orderNo: string) => `[TO:${orderNo}]`;
const day = (iso: string): Params => ({ FromDate: `${iso}T00:00:00`, ToDate: `${iso}T23:59:59` });

function toDriver(d: DriverDto, tripCount = 0): Driver {
  return {
    id: String(d.id), firstName: d.firstName, middleName: d.middleName ?? '', lastName: d.lastName,
    suffix: d.suffix ?? '', barangay: d.barangay, birthdate: (d.birthdate ?? '').slice(0, 10), isActive: d.isActive,
    name: [d.firstName, d.middleName, d.lastName, d.suffix].filter(Boolean).join(' '),
    initials: ((d.firstName?.[0] ?? '') + (d.lastName?.[0] ?? '')).toUpperCase(),
    tripCount
  };
}

function toVehicle(v: VehicleDto, tripCount = 0): Vehicle {
  return {
    id: String(v.id), plateNo: v.plateNumber, type: v.vehicleType as VehicleType, makeModel: v.vehicleModel,
    fuelType: v.fuelType, isActive: v.isActive, tripCount
  };
}

function toTicket(o: OrderDto, vehicles: Vehicle[], fuel: FuelDto[]): TravelTicket {
  const po = fuel.find((f) => f.purpose.startsWith(tag(o.travelOrderNumber)));
  const dateIso = o.dateOfTravel.slice(0, 10);
  return {
    id: String(o.id), ttNo: o.travelOrderNumber, poNo: po ? `PO-${po.id}` : 'No PO',
    driverId: String(o.driverId), vehicleId: String(o.vehicleId), driverName: o.driverFullName ?? '',
    vehiclePlate: o.vehiclePlateNumber ?? '', vehicleType: o.vehicleType ?? '',
    vehicleFuelType: vehicles.find((v) => v.id === String(o.vehicleId))?.fuelType ?? '',
    destination: o.destination, purpose: o.purpose,
    date: new Date(`${dateIso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    dateIso, gasoline: po?.fuelQuantity ?? 0,
    requestingOffice: o.requestingOffice, requestingEmployee: o.requestingEmployee
  };
}

function page<T, R>(r: PagedResult<T>, q: PageQuery, items: R[]): Paginated<R> {
  return { items, total: r.totalCount, page: q.page, pageSize: q.pageSize, totalPages: Math.max(1, r.totalPages) };
}

/** Every Travel Order HTTP call lives here. Components never touch HttpClient. */
@Injectable({ providedIn: 'root' })
export class TravelOrderApiService {
  private readonly api = inject(ApiClient);

  /* Tickets */
  listTickets(q: PageQuery): Observable<Paginated<TravelTicket>> {
    const date = String(q.filters?.['dateIso'] ?? '');
    const type = String(q.filters?.['vehicleType'] ?? '');
    const params: Params = { SearchTerm: q.search, ...(date ? day(date) : {}) };
    // The API cannot filter by vehicle type, so that case is filtered and paged here.
    const orders$: Observable<PagedResult<OrderDto>> = type
      ? this.all<OrderDto>(ORDERS, params).pipe(map((all) => {
          const match = all.filter((o) => o.vehicleType === type);
          const start = (q.page - 1) * q.pageSize;
          const totalPages = Math.ceil(match.length / q.pageSize);
          return {
            items: match.slice(start, start + q.pageSize), totalCount: match.length,
            pageNumber: q.page, totalPages, hasNextPage: q.page < totalPages
          };
        }))
      : this.api.get<PagedResult<OrderDto>>(ORDERS, { ...params, PageNumber: q.page, PageSize: q.pageSize });

    return forkJoin([orders$, this.allVehicles(), this.all<FuelDto>(FUEL)]).pipe(
      map(([r, vehicles, fuel]) => page(r, q, r.items.map((o) => toTicket(o, vehicles, fuel))))
    );
  }

  daySummary(dateIso: string): Observable<DaySummary> {
    return forkJoin([
      this.api.get<PagedResult<OrderDto>>(ORDERS, { ...day(dateIso), PageSize: 1 }),
      this.all<FuelDto>(FUEL, day(dateIso))
    ]).pipe(map(([orders, fuel]) => ({
      tripsLogged: orders.totalCount,
      fuelLiters: fuel.reduce((sum, f) => sum + f.fuelQuantity, 0)
    })));
  }

  createTicket(body: TravelTicketRequest): Observable<MutationResult<TravelTicket>> {
    const date = `${body.date}T00:00:00`;
    const order = {
      driverId: Number(body.driverId), vehicleId: Number(body.vehicleId), destination: body.destination,
      purpose: body.purpose, requestingOffice: body.requestingOffice,
      requestingEmployee: body.requestingEmployee, dateOfTravel: date
    };
    return this.api.post<OrderDto>(ORDERS, order).pipe(
      switchMap((saved) => {
        const po$: Observable<FuelDto | null | 'failed'> = body.gasoline > 0
          ? this.api.post<FuelDto>(FUEL, {
              fuelQuantity: body.gasoline,
              purpose: `${tag(saved.travelOrderNumber)} ${body.purpose}`.slice(0, 500),
              requestingPerson: body.requestingEmployee,
              dateRequested: date
            // The order is already saved: report this, so nobody saves it twice.
            }).pipe(catchError(() => of('failed' as const)))
          : of(null);
        return forkJoin([po$, this.allVehicles()]).pipe(map(([po, vehicles]) => ({
          item: toTicket(saved, vehicles, po && po !== 'failed' ? [po] : []),
          message: po === 'failed'
            ? `${saved.travelOrderNumber} was saved, but its fuel purchase order failed.`
            : `${saved.travelOrderNumber} was created.`
        })));
      })
    );
  }

  deleteTicket(ticket: TravelTicket): Observable<MutationResult<TravelTicket>> {
    return this.api.delete(`${ORDERS}/${ticket.id}`).pipe(
      switchMap(() => this.all<FuelDto>(FUEL).pipe(
        switchMap((fuel) => {
          const linked = fuel.filter((f) => f.purpose.startsWith(tag(ticket.ttNo)));
          return linked.length ? forkJoin(linked.map((f) => this.api.delete(`${FUEL}/${f.id}`))) : of([]);
        }),
        map(() => `${ticket.ttNo} was deleted.`),
        catchError(() => of(`${ticket.ttNo} was deleted, but its fuel purchase order was not.`))
      )),
      map((message) => ({ item: ticket, message }))
    );
  }

  /* Drivers */
  listDrivers(q: PageQuery): Observable<Paginated<Driver>> {
    return this.api.get<PagedResult<DriverDto>>(DRIVERS, { SearchTerm: q.search, PageNumber: q.page, PageSize: q.pageSize }).pipe(
      switchMap((r) => this.withTrips(r.items, 'DriverId', toDriver).pipe(map((items) => page(r, q, items))))
    );
  }
  allDrivers(): Observable<Driver[]> {
    return this.all<DriverDto>(DRIVERS, { IsActive: true }).pipe(map((l) => l.map((d) => toDriver(d))));
  }
  createDriver(body: DriverRequest): Observable<MutationResult<Driver>> {
    return this.api.post<DriverDto>(DRIVERS, body).pipe(map((d) => ({ item: toDriver(d), message: 'Driver added.' })));
  }
  updateDriver(id: string, body: DriverRequest): Observable<MutationResult<Driver>> {
    return this.api.put<DriverDto>(`${DRIVERS}/${id}`, body).pipe(map((d) => ({ item: toDriver(d), message: 'Driver updated.' })));
  }
  deleteDriver(id: string): Observable<MutationResult<null>> {
    return this.api.delete(`${DRIVERS}/${id}`).pipe(map(() => ({ item: null, message: 'Driver removed.' })));
  }

  /* Vehicles */
  listVehicles(q: PageQuery): Observable<Paginated<Vehicle>> {
    return this.api.get<PagedResult<VehicleDto>>(VEHICLES, { SearchTerm: q.search, PageNumber: q.page, PageSize: q.pageSize }).pipe(
      switchMap((r) => this.withTrips(r.items, 'VehicleId', toVehicle).pipe(map((items) => page(r, q, items))))
    );
  }
  allVehicles(): Observable<Vehicle[]> {
    return this.all<VehicleDto>(VEHICLES).pipe(map((l) => l.map((v) => toVehicle(v))));
  }
  createVehicle(body: VehicleRequest): Observable<MutationResult<Vehicle>> {
    return this.api.post<VehicleDto>(VEHICLES, this.vehicleBody(body)).pipe(map((v) => ({ item: toVehicle(v), message: 'Vehicle added.' })));
  }
  updateVehicle(id: string, body: VehicleRequest): Observable<MutationResult<Vehicle>> {
    return this.api.put<VehicleDto>(`${VEHICLES}/${id}`, this.vehicleBody(body)).pipe(map((v) => ({ item: toVehicle(v), message: 'Vehicle updated.' })));
  }
  deleteVehicle(id: string): Observable<MutationResult<null>> {
    return this.api.delete(`${VEHICLES}/${id}`).pipe(map(() => ({ item: null, message: 'Vehicle removed.' })));
  }

  private vehicleBody(v: VehicleRequest) {
    return { plateNumber: v.plateNo, vehicleType: v.type, vehicleModel: v.makeModel, fuelType: v.fuelType, isActive: v.isActive };
  }

  private withTrips<D extends { id: number }, R>(list: D[], key: string, to: (d: D, trips: number) => R): Observable<R[]> {
    if (!list.length) return of([]);
    return forkJoin(list.map((d) =>
      this.api.get<PagedResult<OrderDto>>(ORDERS, { [key]: d.id, PageSize: 1 }).pipe(map((r) => to(d, r.totalCount)))
    ));
  }

  /** Walks every page of a list endpoint. */
  private all<T>(path: string, params: Params = {}): Observable<T[]> {
    const get = (n: number) => this.api.get<PagedResult<T>>(path, { ...params, PageNumber: n, PageSize: 100 });
    let n = 1;
    return get(n).pipe(
      expand((r) => (r.hasNextPage && n < 100 ? get(++n) : of())),
      reduce((acc, r) => acc.concat(r.items), [] as T[])
    );
  }
}
