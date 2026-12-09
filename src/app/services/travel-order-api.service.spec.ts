import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { TravelOrderApiService } from './travel-order-api.service';

describe('TravelOrderApiService', () => {
  it('maps a driver and its trip count from /api/Otm', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const result = firstValueFrom(TestBed.inject(TravelOrderApiService).listDrivers({ page: 1, pageSize: 10 }));
    http.expectOne((r) => r.url.endsWith('/api/Otm/drivers')).flush({
      items: [{ id: 1, firstName: 'Juan', lastName: 'Cruz', barangay: 'Cruz', birthdate: '1990-01-02T00:00:00', isActive: true }],
      totalCount: 1, totalPages: 1
    });
    http.expectOne((r) => r.url.endsWith('/api/Otm/travel-orders')).flush({ items: [], totalCount: 3 });
    expect((await result).items[0]).toMatchObject({ id: '1', name: 'Juan Cruz', birthdate: '1990-01-02', tripCount: 3 });
  });
});
