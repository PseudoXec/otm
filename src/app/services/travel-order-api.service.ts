import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { OTM, OtmPaged, isoDay, mutation, otmQuery, prettyDate, toPaginated } from '../api/otm';
import { MutationResult, Paginated, PageQuery } from '../models/api.models';
import {
  DaySummary, Driver, DriverRequest, TravelOverview, TravelTicket, TravelTicketRequest, Vehicle, VehicleRequest, VehicleType
} from '../models/travel-order.models';

/* ─── Shapes the real API uses (see v1.json) ─── */
interface DriverDto {
  id: number; firstName: string; middleName: string | null; lastName: string; suffix: string | null;
  barangay: string; birthdate: string; isActive: boolean;
}
interface VehicleDto { id: number; plateNumber: string; vehicleType: string; vehicleModel: string; fuelType: string; isActive: boolean }
interface TravelOrderDto {
  id: number; travelOrderNumber: string; driverId: number; driverFullName: string | null; vehicleId: number;
  vehiclePlateNumber: string | null; vehicleModel: string | null; vehicleType: string | null; purpose: string;
  destination: string; requestingOffice: string; requestingEmployee: string; dateOfTravel: string; dateRequested: string;
}
interface OverviewDto {
  totalDrivers: number; activeDrivers: number; totalVehicles: number; activeVehicles: number; totalTravelOrders: number;
  travelOrdersThisMonth: number; totalFuelQuantity: number; fuelQuantityThisMonth: number;
}
interface FuelPoDto { id: number; fuelQuantity: number; purpose: string; requestingPerson: string; dateRequested: string }

/* ─── API -> app models ─── */
function mapDriver(d: DriverDto): Driver {
  const mid = d.middleName ? ` ${d.middleName.charAt(0).toUpperCase()}.` : '';
  return {
    id: String(d.id),
    name: [`${d.firstName}${mid}`, d.lastName, d.suffix].filter(Boolean).join(' '),
    firstName: d.firstName, middleName: d.middleName ?? '', lastName: d.lastName, suffix: d.suffix ?? '',
    barangay: d.barangay, birthdate: isoDay(d.birthdate), isActive: d.isActive,
    initials: `${d.firstName.charAt(0)}${d.lastName.charAt(0)}`.toUpperCase(),
    tripCount: 0 // the API does not return it; the server must refuse deleting a driver that is in use
  };
}
function mapVehicle(v: VehicleDto): Vehicle {
  return {
    id: String(v.id), plateNo: v.plateNumber, type: v.vehicleType as VehicleType, makeModel: v.vehicleModel,
    fuelType: v.fuelType, isActive: v.isActive, tripCount: 0
  };
}
/** The API links no purchase order to a travel order, so match on person + purpose + day. */
const poKey = (person: string, purpose: string, iso: string) => `${person}|${purpose}|${iso}`.toLowerCase();

function mapTicket(t: TravelOrderDto, pos: Map<string, FuelPoDto>): TravelTicket {
  const iso = isoDay(t.dateOfTravel);
  const po = pos.get(poKey(t.requestingEmployee, t.purpose, iso));
  return {
    id: String(t.id), ttNo: t.travelOrderNumber, poNo: po ? `PO-${po.id}` : '—',
    driverId: String(t.driverId), vehicleId: String(t.vehicleId),
    driverName: t.driverFullName ?? '', vehiclePlate: t.vehiclePlateNumber ?? '', vehicleType: t.vehicleType ?? '',
    vehicleFuelType: '', destination: t.destination, purpose: t.purpose,
    date: prettyDate(iso), dateIso: iso, gasoline: po?.fuelQuantity ?? 0,
    requestingOffice: t.requestingOffice, requestingEmployee: t.requestingEmployee
  };
}

/** Every Travel Order HTTP call lives here. Components never touch HttpClient. */
@Injectable({ providedIn: 'root' })
export class TravelOrderApiService {
  private readonly api = inject(ApiClient);

  private fuelOrders(from: string, to: string): Observable<FuelPoDto[]> {
    return this.api
      .get<OtmPaged<FuelPoDto>>(`${OTM}/fuel-purchase-orders`, { PageNumber: 1, PageSize: 100, FromDate: from, ToDate: to })
      .pipe(map((r) => r.items ?? []), catchError(() => of([] as FuelPoDto[])));
  }

  /* Tickets (API: travel-orders + fuel-purchase-orders) */
  listTickets(q: PageQuery): Observable<Paginated<TravelTicket>> {
    const day = q.filters?.['dateIso'] as string | undefined;
    const type = (q.filters?.['vehicleType'] as string | undefined)?.toLowerCase();
    return this.api
      .get<OtmPaged<TravelOrderDto>>(`${OTM}/travel-orders`, otmQuery(q, { FromDate: day || undefined, ToDate: day || undefined }))
      .pipe(
        switchMap((page) => {
          const days = page.items.map((t) => isoDay(t.dateOfTravel)).sort();
          const pos$ = days.length ? this.fuelOrders(days[0], days[days.length - 1]) : of([] as FuelPoDto[]);
          return pos$.pipe(
            map((pos) => {
              const byKey = new Map(pos.map((p) => [poKey(p.requestingPerson, p.purpose, isoDay(p.dateRequested)), p]));
              const out = toPaginated(page, (t) => mapTicket(t, byKey));
              // The API has no vehicle-type filter on travel orders, so this only filters the current page.
              if (type) out.items = out.items.filter((t) => t.vehicleType.toLowerCase() === type);
              return out;
            })
          );
        })
      );
  }
  daySummary(dateIso: string): Observable<DaySummary> {
    return forkJoin({
      trips: this.api.get<OtmPaged<TravelOrderDto>>(`${OTM}/travel-orders`, { PageNumber: 1, PageSize: 1, FromDate: dateIso, ToDate: dateIso }),
      fuel: this.fuelOrders(dateIso, dateIso)
    }).pipe(
      map(({ trips, fuel }) => ({
        tripsLogged: trips.totalCount ?? 0,
        fuelLiters: fuel.filter((p) => isoDay(p.dateRequested) === dateIso).reduce((n, p) => n + (p.fuelQuantity ?? 0), 0)
      }))
    );
  }
  createTicket(b: TravelTicketRequest): Observable<MutationResult<TravelTicket>> {
    const order = {
      travelOrderNumber: null, driverId: Number(b.driverId), vehicleId: Number(b.vehicleId), purpose: b.purpose,
      destination: b.destination, requestingOffice: b.requestingOffice, requestingEmployee: b.requestingEmployee,
      dateOfTravel: b.date, dateRequested: b.date
    };
    return this.api.post<TravelOrderDto | null>(`${OTM}/travel-orders`, order).pipe(
      switchMap((created) =>
        (b.gasoline > 0
          ? this.api.post<FuelPoDto | null>(`${OTM}/fuel-purchase-orders`, {
              fuelQuantity: b.gasoline, purpose: b.purpose, requestingPerson: b.requestingEmployee, dateRequested: b.date
            })
          : of(null)
        ).pipe(map((po) => ({ created, po })))
      ),
      map(({ created, po }) => {
        // If the API answers a POST with no body, build the preview from what was sent.
        const dto: TravelOrderDto = created ?? {
          ...order, id: 0, travelOrderNumber: '—', driverFullName: '', vehiclePlateNumber: '', vehicleModel: '', vehicleType: ''
        };
        const pos = new Map<string, FuelPoDto>();
        if (po) pos.set(poKey(b.requestingEmployee, b.purpose, b.date), po);
        else if (b.gasoline > 0) pos.set(poKey(b.requestingEmployee, b.purpose, b.date), { id: 0, fuelQuantity: b.gasoline } as FuelPoDto);
        return mutation(mapTicket(dto, pos), 'Travel order created.');
      })
    );
  }
  /** One travel order with its fuel order matched back on. */
  getTicket(id: string): Observable<TravelTicket> {
    return this.api.get<TravelOrderDto>(`${OTM}/travel-orders/${encodeURIComponent(id)}`).pipe(
      switchMap((t) => {
        const iso = isoDay(t.dateOfTravel);
        return this.fuelOrders(iso, iso).pipe(
          map((pos) => mapTicket(t, new Map(pos.map((p) => [poKey(p.requestingPerson, p.purpose, isoDay(p.dateRequested)), p]))))
        );
      })
    );
  }
  /** Saves the travel order, then keeps its fuel order in step (changed, removed or newly created). */
  updateTicket(t: TravelTicket, b: TravelTicketRequest): Observable<MutationResult<TravelTicket>> {
    const order = {
      travelOrderNumber: t.ttNo, driverId: Number(b.driverId), vehicleId: Number(b.vehicleId), purpose: b.purpose,
      destination: b.destination, requestingOffice: b.requestingOffice, requestingEmployee: b.requestingEmployee,
      dateOfTravel: b.date, dateRequested: null
    };
    const fuel = { fuelQuantity: b.gasoline, purpose: b.purpose, requestingPerson: b.requestingEmployee, dateRequested: b.date };
    const poId = /^PO-(\d+)$/.exec(t.poNo)?.[1];
    return this.api.put<unknown>(`${OTM}/travel-orders/${encodeURIComponent(t.id)}`, order).pipe(
      switchMap(() => {
        if (poId) {
          return b.gasoline > 0
            ? this.api.put<unknown>(`${OTM}/fuel-purchase-orders/${poId}`, fuel)
            : this.api.delete<unknown>(`${OTM}/fuel-purchase-orders/${poId}`);
        }
        return b.gasoline > 0 ? this.api.post<unknown>(`${OTM}/fuel-purchase-orders`, fuel) : of(null);
      }),
      switchMap(() => this.getTicket(t.id)),
      map((item) => mutation(item, 'Travel order updated.'))
    );
  }
  deleteTicket(ticket: TravelTicket): Observable<MutationResult<TravelTicket>> {
    return this.api.delete<void>(`${OTM}/travel-orders/${ticket.id}`).pipe(map(() => mutation(ticket, 'Deleted.')));
  }

  /** Totals for the cards at the top of Travel Records. */
  overview(): Observable<TravelOverview> {
    return this.api.get<OverviewDto>(`${OTM}/dashboard`).pipe(
      map((d) => ({
        drivers: { active: Number(d.activeDrivers), total: Number(d.totalDrivers) },
        vehicles: { active: Number(d.activeVehicles), total: Number(d.totalVehicles) },
        travelOrders: { thisMonth: Number(d.travelOrdersThisMonth), total: Number(d.totalTravelOrders) },
        fuel: { thisMonth: Number(d.fuelQuantityThisMonth), total: Number(d.totalFuelQuantity) }
      }))
    );
  }

  /** How many travel orders a driver or vehicle has (one small request each; 0 if it fails). */
  private tripCount(by: 'DriverId' | 'VehicleId', id: string): Observable<number> {
    return this.api
      .get<OtmPaged<unknown>>(`${OTM}/travel-orders`, { PageNumber: 1, PageSize: 1, [by]: id })
      .pipe(map((r) => r.totalCount ?? 0), catchError(() => of(0)));
  }
  private withTripCounts<T extends { id: string; tripCount: number }>(page: Paginated<T>, by: 'DriverId' | 'VehicleId'): Observable<Paginated<T>> {
    if (!page.items.length) return of(page);
    return forkJoin(page.items.map((i) => this.tripCount(by, i.id))).pipe(
      map((counts) => ({ ...page, items: page.items.map((i, n) => ({ ...i, tripCount: counts[n] })) }))
    );
  }

  /* Drivers */
  listDrivers(q: PageQuery): Observable<Paginated<Driver>> {
    return this.api.get<OtmPaged<DriverDto>>(`${OTM}/drivers`, otmQuery(q)).pipe(
      map((r) => toPaginated(r, mapDriver)),
      switchMap((p) => this.withTripCounts(p, 'DriverId'))
    );
  }
  allDrivers(): Observable<Driver[]> {
    return this.api
      .get<OtmPaged<DriverDto>>(`${OTM}/drivers`, { PageNumber: 1, PageSize: 100, IsActive: true })
      .pipe(map((r) => r.items.map(mapDriver)));
  }
  createDriver(body: DriverRequest): Observable<MutationResult<Driver>> {
    return this.api.post<DriverDto | null>(`${OTM}/drivers`, body).pipe(
      map((d) => mutation(mapDriver(d ?? ({ id: 0, ...body } as DriverDto)), 'Driver added.'))
    );
  }
  updateDriver(id: string, body: DriverRequest): Observable<MutationResult<Driver>> {
    return this.api.put<DriverDto | null>(`${OTM}/drivers/${id}`, body).pipe(
      map((d) => mutation(mapDriver(d ?? ({ id: Number(id), ...body } as DriverDto)), 'Driver updated.'))
    );
  }
  setDriverActive(d: Driver, isActive: boolean): Observable<MutationResult<Driver>> {
    return this.api.patch<DriverDto | null>(`${OTM}/drivers/${d.id}/status`, { isActive }).pipe(
      map((r) => mutation(r ? mapDriver(r) : { ...d, isActive }, isActive ? 'Driver activated.' : 'Driver deactivated.'))
    );
  }
  deleteDriver(id: string): Observable<MutationResult<null>> {
    return this.api.delete<void>(`${OTM}/drivers/${id}`).pipe(map(() => mutation(null, 'Driver removed.')));
  }

  /* Vehicles */
  private vehicleBody = (b: VehicleRequest) => ({
    plateNumber: b.plateNo, vehicleType: b.type, vehicleModel: b.makeModel, fuelType: b.fuelType, isActive: b.isActive
  });
  listVehicles(q: PageQuery): Observable<Paginated<Vehicle>> {
    return this.api.get<OtmPaged<VehicleDto>>(`${OTM}/vehicles`, otmQuery(q)).pipe(
      map((r) => toPaginated(r, mapVehicle)),
      switchMap((p) => this.withTripCounts(p, 'VehicleId'))
    );
  }
  allVehicles(): Observable<Vehicle[]> {
    return this.api
      .get<OtmPaged<VehicleDto>>(`${OTM}/vehicles`, { PageNumber: 1, PageSize: 100, IsActive: true })
      .pipe(map((r) => r.items.map(mapVehicle)));
  }
  createVehicle(body: VehicleRequest): Observable<MutationResult<Vehicle>> {
    const dto = this.vehicleBody(body);
    return this.api.post<VehicleDto | null>(`${OTM}/vehicles`, dto).pipe(
      map((v) => mutation(mapVehicle(v ?? ({ id: 0, ...dto } as VehicleDto)), 'Vehicle added.'))
    );
  }
  updateVehicle(id: string, body: VehicleRequest): Observable<MutationResult<Vehicle>> {
    const dto = this.vehicleBody(body);
    return this.api.put<VehicleDto | null>(`${OTM}/vehicles/${id}`, dto).pipe(
      map((v) => mutation(mapVehicle(v ?? ({ id: Number(id), ...dto } as VehicleDto)), 'Vehicle updated.'))
    );
  }
  setVehicleActive(v: Vehicle, isActive: boolean): Observable<MutationResult<Vehicle>> {
    return this.api.patch<VehicleDto | null>(`${OTM}/vehicles/${v.id}/status`, { isActive }).pipe(
      map((r) => mutation(r ? mapVehicle(r) : { ...v, isActive }, isActive ? 'Vehicle activated.' : 'Vehicle deactivated.'))
    );
  }
  deleteVehicle(id: string): Observable<MutationResult<null>> {
    return this.api.delete<void>(`${OTM}/vehicles/${id}`).pipe(map(() => mutation(null, 'Vehicle removed.')));
  }
}
