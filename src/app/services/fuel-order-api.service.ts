import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { ApiClient } from '../api/api-client';
import { OTM, OtmPaged, isoDay, mutation, otmQuery, prettyDate, toPaginated } from '../api/otm';
import { MutationResult, Paginated, PageQuery } from '../models/api.models';
import { FuelOrder, FuelOrderRequest } from '../models/travel-order.models';

interface FuelDto { id: number; travelOrderId?: number | null; fuelQuantity: number; purpose: string; requestingPerson: string; dateRequested: string }

const mapFuel = (d: FuelDto): FuelOrder => {
  const iso = isoDay(d.dateRequested);
  return {
    id: String(d.id), poNo: `PO-${d.id}`, quantity: d.fuelQuantity, purpose: d.purpose, requestingPerson: d.requestingPerson,
    dateIso: iso, date: prettyDate(iso)
  };
};
const body = (b: FuelOrderRequest) => ({ fuelQuantity: b.quantity, purpose: b.purpose, requestingPerson: b.requestingPerson, dateRequested: b.date });

/** Fuel purchase orders on their own (GET/POST/PUT/DELETE /api/Otm/fuel-purchase-orders). */
@Injectable({ providedIn: 'root' })
export class FuelOrderApiService {
  private readonly api = inject(ApiClient);

  list(q: PageQuery): Observable<Paginated<FuelOrder>> {
    const f = q.filters ?? {};
    return this.api
      .get<OtmPaged<FuelDto>>(`${OTM}/fuel-purchase-orders`, otmQuery(q, { FromDate: f['from'] as string, ToDate: f['to'] as string }))
      .pipe(map((r) => toPaginated(r, mapFuel)));
  }
  create(b: FuelOrderRequest): Observable<MutationResult<FuelOrder>> {
    const dto = body(b);
    return this.api.post<FuelDto | null>(`${OTM}/fuel-purchase-orders`, dto).pipe(
      map((d) => mutation(mapFuel(d ?? { id: 0, ...dto }), 'Fuel order created.'))
    );
  }
  update(id: string, b: FuelOrderRequest): Observable<MutationResult<FuelOrder>> {
    const url = `${OTM}/fuel-purchase-orders/${encodeURIComponent(id)}`;
    const dto = body(b);
    // Keeps the link to its travel order.
    return this.api.get<FuelDto>(url).pipe(
      switchMap((cur) => this.api.put<FuelDto | null>(url, { ...dto, travelOrderId: cur.travelOrderId ?? null })),
      map((d) => mutation(mapFuel(d ?? { id: Number(id), ...dto }), 'Fuel order updated.'))
    );
  }
  remove(id: string): Observable<MutationResult<null>> {
    return this.api.delete<void>(`${OTM}/fuel-purchase-orders/${encodeURIComponent(id)}`).pipe(map(() => mutation(null, 'Fuel order deleted.')));
  }
}
