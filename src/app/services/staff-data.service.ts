import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface StaffDailyShift {
  date: string;
  stationName: string;
  officerName: string;
  applicationsEncoded: number;
  documentsVerified: number;
  examTakersCheckedIn: number;
  payoutClaimsDisbursed: number;
}

@Injectable({
  providedIn: 'root'
})
export class StaffDataService {
  // TODO(backend): replace with real data from GET /api/v1/staff/shift-summary (see BACKEND_NOTES.md §5.1)
  // Model: StaffDailyShift
  private dailyShift: StaffDailyShift = {
    date: '',
    stationName: '',
    officerName: '',
    applicationsEncoded: 0,
    documentsVerified: 0,
    examTakersCheckedIn: 0,
    payoutClaimsDisbursed: 0
  };

  constructor() {}

  /**
   * Fetch daily shift summary counters for the frontline staff member
   */
  // TODO(backend): GET /api/v1/staff/shift-summary
  // Request: Headers { Authorization: 'Bearer <token>' }
  // Response: StaffDailyShift { date, stationName, officerName, applicationsEncoded, documentsVerified, examTakersCheckedIn, payoutClaimsDisbursed }
  // Validation needed: ensure authenticated staff role
  getDailyShift(): Observable<StaffDailyShift> {
    return of(this.dailyShift).pipe(delay(environment.mockDelayMs));
  }
}
