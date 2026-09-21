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

export interface IntakeTask {
  id: string;
  title: string;
  category: 'Document Verification' | 'Exam Check-in' | 'Payout Station' | 'Applicant Inquiries';
  assignedTo: string;
  status: 'Pending' | 'Completed';
  timeSlot: string;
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

  // TODO(backend): replace with real data from GET /api/v1/staff/tasks (see BACKEND_NOTES.md §5.2)
  // Model: IntakeTask[]
  private intakeTasks: IntakeTask[] = [];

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

  /**
   * Fetch daily frontline operational tasks assigned to staff
   */
  // TODO(backend): GET /api/v1/staff/tasks
  // Request: QueryParams { date?: string, status?: 'Pending' | 'Completed' }
  // Response: { tasks: IntakeTask[] }
  // Validation needed: check user assignment
  getDailyTasks(): Observable<IntakeTask[]> {
    return of(this.intakeTasks).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Toggle task completion status
   */
  // TODO(backend): PATCH /api/v1/staff/tasks/:id/toggle
  // Request: { completed: boolean, notes?: string }
  // Response: { success: boolean, task: IntakeTask }
  // Validation needed: check task ownership, update audit log
  toggleTask(id: string): Observable<IntakeTask> {
    const task = this.intakeTasks.find((t) => t.id === id);
    if (task) {
      task.status = task.status === 'Completed' ? 'Pending' : 'Completed';
    }
    return of(task!).pipe(delay(environment.mockDelayMs));
  }

  /**
   * Create a new shift duty/task
   */
  createTask(payload: { title: string; category: IntakeTask['category']; timeSlot: string }): Observable<IntakeTask> {
    const newTask: IntakeTask = {
      id: `st-${Date.now()}`,
      title: payload.title,
      category: payload.category,
      assignedTo: 'Elena Ramos',
      status: 'Pending',
      timeSlot: payload.timeSlot
    };
    this.intakeTasks.push(newTask);
    return of(newTask).pipe(delay(environment.mockDelayMs));
  }
}
