import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { paged, take } from '../testing/otm-http.testing';
import { TravelOrderApiService } from './travel-order-api.service';

const driver = (o: object = {}) => ({
  id: 7, firstName: 'Ana', middleName: 'Maria', lastName: 'Reyes', suffix: 'Jr.', barangay: 'Poblacion',
  birthdate: '1990-05-01T00:00:00', isActive: true, ...o
});

describe('TravelOrderApiService (real API shapes)', () => {
  let api: TravelOrderApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(TravelOrderApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists drivers with PascalCase paging and maps names and the page', async () => {
    const result = firstValueFrom(api.listDrivers({ page: 2, pageSize: 5, search: 'ana' }));
    const req = take(http, 'GET', '/api/Otm/drivers');
    expect(req.request.params.get('PageNumber')).toBe('2');
    expect(req.request.params.get('PageSize')).toBe('5');
    expect(req.request.params.get('SearchTerm')).toBe('ana');
    req.flush(paged([driver()], { pageNumber: 2, pageSize: 5, totalCount: 11, totalPages: 3 }));

    // each driver's trip count is one extra small request
    const count = http.expectOne((r) => r.url.endsWith('/travel-orders') && r.params.get('DriverId') === '7');
    expect(count.request.params.get('PageSize')).toBe('1');
    count.flush(paged([], { totalCount: 4 }));

    const r = await result;
    expect(r).toMatchObject({ total: 11, page: 2, pageSize: 5, totalPages: 3 });
    expect(r.items[0]).toMatchObject({ id: '7', name: 'Ana M. Reyes Jr.', initials: 'AR', birthdate: '1990-05-01', isActive: true, tripCount: 4 });
  });

  it('shows 0 trips when a count cannot be loaded, and counts vehicles by VehicleId', async () => {
    const d = firstValueFrom(api.listDrivers({ page: 1, pageSize: 5 }));
    take(http, 'GET', '/api/Otm/drivers').flush(paged([driver()]));
    http.expectOne((r) => r.url.endsWith('/travel-orders')).flush({}, { status: 500, statusText: 'Server Error' });
    expect((await d).items[0].tripCount).toBe(0);

    const v = firstValueFrom(api.listVehicles({ page: 1, pageSize: 5 }));
    take(http, 'GET', '/api/Otm/vehicles').flush(paged([{ id: 3, plateNumber: 'ABC 123', vehicleType: 'Van', vehicleModel: 'Hiace', fuelType: 'Diesel', isActive: true }]));
    http.expectOne((r) => r.url.endsWith('/travel-orders') && r.params.get('VehicleId') === '3').flush(paged([], { totalCount: 9 }));
    expect((await v).items[0].tripCount).toBe(9);
  });

  it('asks only for active drivers and vehicles when filling the pickers', async () => {
    const d = firstValueFrom(api.allDrivers());
    const dr = take(http, 'GET', '/api/Otm/drivers');
    expect(dr.request.params.get('IsActive')).toBe('true');
    dr.flush(paged([driver()]));
    expect((await d)[0].name).toBe('Ana M. Reyes Jr.');

    const v = firstValueFrom(api.allVehicles());
    const vr = take(http, 'GET', '/api/Otm/vehicles');
    expect(vr.request.params.get('IsActive')).toBe('true');
    vr.flush(paged([{ id: 3, plateNumber: 'ABC 123', vehicleType: 'Van', vehicleModel: 'Hiace', fuelType: 'Diesel', isActive: true }]));
    expect(await v).toEqual([{ id: '3', plateNo: 'ABC 123', type: 'Van', makeModel: 'Hiace', fuelType: 'Diesel', isActive: true, tripCount: 0 }]);
  });

  it('sends a new vehicle with the API field names and builds the card when the API returns no body', async () => {
    const made = firstValueFrom(api.createVehicle({ plateNo: 'NEW 0001', type: 'Van', makeModel: 'Test', fuelType: 'Diesel', isActive: true }));
    const req = take(http, 'POST', '/api/Otm/vehicles');
    expect(req.request.body).toEqual({ plateNumber: 'NEW 0001', vehicleType: 'Van', vehicleModel: 'Test', fuelType: 'Diesel', isActive: true });
    req.flush(null);
    const r = await made;
    expect(r.item.plateNo).toBe('NEW 0001');
    expect(r.message).toBe('Vehicle added.');
  });

  it('lists travel logs for a day and joins the matching fuel order for PO number and liters', async () => {
    const result = firstValueFrom(api.listTickets({ page: 1, pageSize: 10, filters: { dateIso: '2026-12-01' } }));
    const orders = take(http, 'GET', '/api/Otm/travel-orders');
    expect(orders.request.params.get('FromDate')).toBe('2026-12-01');
    expect(orders.request.params.get('ToDate')).toBe('2026-12-01');
    orders.flush(paged([
      { id: 1, travelOrderNumber: 'TO-0001', driverId: 7, driverFullName: 'Ana Reyes', vehicleId: 3, vehiclePlateNumber: 'ABC 123', vehicleModel: 'Hiace', vehicleType: 'Van', purpose: 'Inspection', destination: 'Tarlac', requestingOffice: 'MPDO', requestingEmployee: 'Mr. Cruz', dateOfTravel: '2026-12-01T00:00:00', dateRequested: '2026-11-30T00:00:00' },
      { id: 2, travelOrderNumber: 'TO-0002', driverId: 7, driverFullName: 'Ana Reyes', vehicleId: 3, vehiclePlateNumber: 'ABC 123', vehicleModel: 'Hiace', vehicleType: 'Van', purpose: 'Delivery', destination: 'Capas', requestingOffice: 'MSWDO', requestingEmployee: 'Ms. Lim', dateOfTravel: '2026-12-01T00:00:00', dateRequested: '2026-11-30T00:00:00' }
    ]));
    const fuel = take(http, 'GET', '/api/Otm/fuel-purchase-orders');
    expect(fuel.request.params.get('FromDate')).toBe('2026-12-01');
    fuel.flush(paged([{ id: 5, fuelQuantity: 20, purpose: 'Inspection', requestingPerson: 'Mr. Cruz', dateRequested: '2026-12-01T00:00:00' }]));

    const r = await result;
    expect(r.items[0]).toMatchObject({ ttNo: 'TO-0001', poNo: 'PO-5', gasoline: 20, dateIso: '2026-12-01', date: 'Dec 1, 2026', driverName: 'Ana Reyes' });
    expect(r.items[1]).toMatchObject({ ttNo: 'TO-0002', poNo: '—', gasoline: 0 });
  });

  it('keeps the logs even when the fuel list fails to load', async () => {
    const result = firstValueFrom(api.listTickets({ page: 1, pageSize: 10 }));
    take(http, 'GET', '/api/Otm/travel-orders').flush(paged([
      { id: 1, travelOrderNumber: 'TO-0001', driverId: 7, driverFullName: 'Ana', vehicleId: 3, vehiclePlateNumber: 'X', vehicleModel: '', vehicleType: 'Van', purpose: 'p', destination: 'd', requestingOffice: 'o', requestingEmployee: 'e', dateOfTravel: '2026-12-01T00:00:00', dateRequested: '2026-12-01T00:00:00' }
    ]));
    take(http, 'GET', '/api/Otm/fuel-purchase-orders').flush({}, { status: 500, statusText: 'Server Error' });
    expect((await result).items).toHaveLength(1);
  });

  it('filters the current page by vehicle type', async () => {
    const result = firstValueFrom(api.listTickets({ page: 1, pageSize: 10, filters: { vehicleType: 'Truck' } }));
    const row = (id: number, type: string) => ({ id, travelOrderNumber: `TO-${id}`, driverId: 1, driverFullName: 'A', vehicleId: 1, vehiclePlateNumber: 'P', vehicleModel: '', vehicleType: type, purpose: 'p', destination: 'd', requestingOffice: 'o', requestingEmployee: 'e', dateOfTravel: '2026-12-01T00:00:00', dateRequested: '2026-12-01T00:00:00' });
    take(http, 'GET', '/api/Otm/travel-orders').flush(paged([row(1, 'Van'), row(2, 'Truck')]));
    take(http, 'GET', '/api/Otm/fuel-purchase-orders').flush(paged([]));
    expect((await result).items.map((t) => t.id)).toEqual(['2']);
  });

  it('creates a travel order and, when liters are given, a fuel order too', async () => {
    const result = firstValueFrom(api.createTicket({ driverId: '7', vehicleId: '3', purpose: 'Inspection', destination: 'Tarlac', requestingOffice: 'MPDO', requestingEmployee: 'Mr. Cruz', date: '2026-12-01', gasoline: 15 } as never));
    const to = take(http, 'POST', '/api/Otm/travel-orders');
    expect(to.request.body).toMatchObject({ travelOrderNumber: null, driverId: 7, vehicleId: 3, dateOfTravel: '2026-12-01', requestingEmployee: 'Mr. Cruz' });
    to.flush(null);
    const po = take(http, 'POST', '/api/Otm/fuel-purchase-orders');
    expect(po.request.body).toMatchObject({ fuelQuantity: 15, purpose: 'Inspection', requestingPerson: 'Mr. Cruz', dateRequested: '2026-12-01' });
    po.flush(null);
    const r = await result;
    expect(r.message).toBe('Travel order created.');
    expect(r.item.gasoline).toBe(15);
  });

  it('skips the fuel order when no liters are given', async () => {
    const result = firstValueFrom(api.createTicket({ driverId: '7', vehicleId: '3', purpose: 'p', destination: 'd', requestingOffice: 'o', requestingEmployee: 'e', date: '2026-12-01', gasoline: 0 } as never));
    take(http, 'POST', '/api/Otm/travel-orders').flush(null);
    await result;
    http.expectNone((r) => r.url.endsWith('/fuel-purchase-orders'));
  });

  it('turns a driver on or off with PATCH status', async () => {
    const off = firstValueFrom(api.setDriverActive({ id: '7', isActive: true } as never, false));
    const req = take(http, 'PATCH', '/api/Otm/drivers/7/status');
    expect(req.request.body).toEqual({ isActive: false });
    req.flush(null);
    const r = await off;
    expect(r.item.isActive).toBe(false);
    expect(r.message).toBe('Driver deactivated.');

    const on = firstValueFrom(api.setVehicleActive({ id: '3', isActive: false } as never, true));
    const vreq = take(http, 'PATCH', '/api/Otm/vehicles/3/status');
    expect(vreq.request.body).toEqual({ isActive: true });
    vreq.flush(null);
    expect((await on).message).toBe('Vehicle activated.');
  });

  const order = (o: object = {}) => ({ id: 1, travelOrderNumber: 'TO-0001', driverId: 7, driverFullName: 'Ana Reyes', vehicleId: 3, vehiclePlateNumber: 'ABC 123', vehicleModel: 'Hiace', vehicleType: 'Van', purpose: 'Inspection', destination: 'Tarlac', requestingOffice: 'MPDO', requestingEmployee: 'Mr. Cruz', dateOfTravel: '2026-12-01T00:00:00', dateRequested: '2026-11-30T00:00:00', ...o });
  const ticket = { id: '1', ttNo: 'TO-0001', poNo: 'PO-5' } as never;
  const edit = { driverId: '8', vehicleId: '3', purpose: 'Delivery', destination: 'Capas', requestingOffice: 'MPDO', requestingEmployee: 'Mr. Cruz', date: '2026-12-02', gasoline: 30 };

  it('edits a travel order, updates its fuel order, and returns the fresh record', async () => {
    const result = firstValueFrom(api.updateTicket(ticket, edit));
    const put = take(http, 'PUT', '/api/Otm/travel-orders/1');
    expect(put.request.body).toEqual({ travelOrderNumber: 'TO-0001', driverId: 8, vehicleId: 3, purpose: 'Delivery', destination: 'Capas', requestingOffice: 'MPDO', requestingEmployee: 'Mr. Cruz', dateOfTravel: '2026-12-02', dateRequested: null });
    put.flush(null);
    const fuel = take(http, 'PUT', '/api/Otm/fuel-purchase-orders/5');
    expect(fuel.request.body).toEqual({ fuelQuantity: 30, purpose: 'Delivery', requestingPerson: 'Mr. Cruz', dateRequested: '2026-12-02' });
    fuel.flush(null);
    take(http, 'GET', '/api/Otm/travel-orders/1').flush(order({ purpose: 'Delivery', destination: 'Capas', dateOfTravel: '2026-12-02T00:00:00' }));
    take(http, 'GET', '/api/Otm/fuel-purchase-orders').flush(paged([{ id: 5, fuelQuantity: 30, purpose: 'Delivery', requestingPerson: 'Mr. Cruz', dateRequested: '2026-12-02T00:00:00' }]));
    const r = await result;
    expect(r.message).toBe('Travel order updated.');
    expect(r.item).toMatchObject({ purpose: 'Delivery', poNo: 'PO-5', gasoline: 30, dateIso: '2026-12-02' });
  });

  it('deletes the fuel order when liters are set to 0, and creates one when there was none', async () => {
    const del = firstValueFrom(api.updateTicket(ticket, { ...edit, gasoline: 0 }));
    take(http, 'PUT', '/api/Otm/travel-orders/1').flush(null);
    take(http, 'DELETE', '/api/Otm/fuel-purchase-orders/5').flush(null);
    take(http, 'GET', '/api/Otm/travel-orders/1').flush(order());
    take(http, 'GET', '/api/Otm/fuel-purchase-orders').flush(paged([]));
    expect((await del).item.gasoline).toBe(0);

    const add = firstValueFrom(api.updateTicket({ id: '1', ttNo: 'TO-0001', poNo: '—' } as never, edit));
    take(http, 'PUT', '/api/Otm/travel-orders/1').flush(null);
    const post = take(http, 'POST', '/api/Otm/fuel-purchase-orders');
    expect(post.request.body).toMatchObject({ fuelQuantity: 30 });
    post.flush(null);
    take(http, 'GET', '/api/Otm/travel-orders/1').flush(order());
    take(http, 'GET', '/api/Otm/fuel-purchase-orders').flush(paged([]));
    await add;
  });

  it('reads the totals cards from the dashboard endpoint', async () => {
    const result = firstValueFrom(api.overview());
    take(http, 'GET', '/api/Otm/dashboard').flush({
      totalDrivers: 8, activeDrivers: 6, totalVehicles: 5, activeVehicles: 4, totalTravelOrders: 120,
      travelOrdersThisMonth: 14, totalFuelQuantity: 900, fuelQuantityThisMonth: 75
    });
    expect(await result).toEqual({
      drivers: { active: 6, total: 8 }, vehicles: { active: 4, total: 5 },
      travelOrders: { thisMonth: 14, total: 120 }, fuel: { thisMonth: 75, total: 900 }
    });
  });

  it('deletes a driver and a vehicle', async () => {
    const d = firstValueFrom(api.deleteDriver('7'));
    take(http, 'DELETE', '/api/Otm/drivers/7').flush(null);
    expect((await d).message).toBe('Driver removed.');
    const v = firstValueFrom(api.deleteVehicle('3'));
    take(http, 'DELETE', '/api/Otm/vehicles/3').flush(null);
    expect((await v).message).toBe('Vehicle removed.');
  });
});
