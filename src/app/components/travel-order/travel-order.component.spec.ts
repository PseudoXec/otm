import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { TravelOrderComponent } from './travel-order.component';

describe('TravelOrderComponent', () => {
  it('creates', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { currentUser: () => null, canWrite: () => true, hasRole: () => true } }
      ]
    });
    expect(TestBed.createComponent(TravelOrderComponent).componentInstance).toBeTruthy();
  });
});
