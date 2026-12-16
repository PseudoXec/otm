import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { mockApiInterceptor } from '../interceptors/mock-api.interceptor';
import { registerTravelOrderMocks } from '../mock/travel-order.mock';
import { TravelOrderApiService } from './travel-order-api.service';

describe('TravelOrderApiService (in-memory mock)', () => {
  it('starts empty and keeps a new vehicle until reload', async () => {
    registerTravelOrderMocks();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([mockApiInterceptor]))] });
    const api = TestBed.inject(TravelOrderApiService);

    expect((await firstValueFrom(api.listDrivers({ page: 1, pageSize: 5 }))).items).toEqual([]);

    const made = await firstValueFrom(api.createVehicle({ plateNo: 'NEW 0001', type: 'Van', makeModel: 'Test', fuelType: 'Diesel', isActive: true }));
    expect(made.item.plateNo).toBe('NEW 0001');
    expect((await firstValueFrom(api.allVehicles())).map((v) => v.plateNo)).toEqual(['NEW 0001']);
  });
});
