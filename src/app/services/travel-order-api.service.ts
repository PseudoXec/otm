import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { MutationResult, Paginated, PageQuery } from '../models/api.models';
import {
  DaySummary, Driver, DriverRequest, TravelTicket, TravelTicketRequest, Vehicle, VehicleRequest
} from '../models/travel-order.models';

/** Every Travel Order HTTP call lives here. Components never touch HttpClient. */
@Injectable({ providedIn: 'root' })
export class TravelOrderApiService {
  private readonly api = inject(ApiClient);

  /* Tickets */
  listTickets(q: PageQuery): Observable<Paginated<TravelTicket>> {
    return this.api.list<TravelTicket>('/travel-orders', q);
  }
  daySummary(dateIso: string): Observable<DaySummary> {
    return this.api.get<DaySummary>('/travel-orders/day-summary', { date: dateIso });
  }
  createTicket(body: TravelTicketRequest): Observable<MutationResult<TravelTicket>> {
    return this.api.post('/travel-orders', body);
  }
  deleteTicket(ticket: TravelTicket): Observable<MutationResult<TravelTicket>> {
    return this.api.delete(`/travel-orders/${ticket.id}`);
  }

  /* Drivers */
  listDrivers(q: PageQuery): Observable<Paginated<Driver>> {
    return this.api.list<Driver>('/drivers', q);
  }
  allDrivers(): Observable<Driver[]> {
    return this.api.get<Paginated<Driver>>('/drivers', { active: true, pageSize: 100 }).pipe(map((r) => r.items));
  }
  createDriver(body: DriverRequest): Observable<MutationResult<Driver>> {
    return this.api.post('/drivers', body);
  }
  updateDriver(id: string, body: DriverRequest): Observable<MutationResult<Driver>> {
    return this.api.put(`/drivers/${id}`, body);
  }
  deleteDriver(id: string): Observable<MutationResult<null>> {
    return this.api.delete(`/drivers/${id}`);
  }

  /* Vehicles */
  listVehicles(q: PageQuery): Observable<Paginated<Vehicle>> {
    return this.api.list<Vehicle>('/vehicles', q);
  }
  allVehicles(): Observable<Vehicle[]> {
    return this.api.get<Paginated<Vehicle>>('/vehicles', { active: true, pageSize: 100 }).pipe(map((r) => r.items));
  }
  createVehicle(body: VehicleRequest): Observable<MutationResult<Vehicle>> {
    return this.api.post('/vehicles', body);
  }
  updateVehicle(id: string, body: VehicleRequest): Observable<MutationResult<Vehicle>> {
    return this.api.put(`/vehicles/${id}`, body);
  }
  deleteVehicle(id: string): Observable<MutationResult<null>> {
    return this.api.delete(`/vehicles/${id}`);
  }
}
