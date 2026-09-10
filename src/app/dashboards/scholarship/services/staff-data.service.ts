import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';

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
  private dailyShift: StaffDailyShift = {
    date: 'Today, Sept. 10, 2026',
    stationName: 'Victoria Municipal Assistance Desk #2',
    officerName: 'Elena Ramos',
    applicationsEncoded: 14,
    documentsVerified: 28,
    examTakersCheckedIn: 45,
    payoutClaimsDisbursed: 62
  };

  private intakeTasks: IntakeTask[] = [
    {
      id: 'st-01',
      title: 'Verify Report of Grades for San Gavino batch applicants',
      category: 'Document Verification',
      assignedTo: 'Elena Ramos',
      status: 'Pending',
      timeSlot: '08:00 AM - 11:30 AM'
    },
    {
      id: 'st-02',
      title: 'Exam Hall Attendance Station Desk - Batch 1 Check-in',
      category: 'Exam Check-in',
      assignedTo: 'Elena Ramos',
      status: 'Completed',
      timeSlot: '01:00 PM - 02:30 PM'
    },
    {
      id: 'st-03',
      title: 'Disburse Semestral Stipend & Collect Scholar Signatures',
      category: 'Payout Station',
      assignedTo: 'Elena Ramos',
      status: 'Pending',
      timeSlot: '03:00 PM - 05:00 PM'
    }
  ];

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
