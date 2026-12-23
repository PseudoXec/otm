export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'completed' | 'overdue' | 'upcoming';
export type EventColor = 'teal' | 'blue' | 'purple' | 'amber' | 'rose' | 'slate';
export type EventStatus = 'today' | 'upcoming' | 'past';

/** What is kept for each task. Status is worked out from the date, time and `done` (the server also does this for its filter). */
export interface StoredTask {
  id: string;
  title: string;
  notes: string;
  dateIso: string;
  time: string;
  assignedToId: string;
  priority: TaskPriority;
  done: boolean;
}

export interface Person {
  id: string;
  name: string;
  email: string;
  phone: string;
  initials: string;
  emailNotifications: boolean;
  phoneNotifications: boolean;
  /** Tasks assigned to this person. Worked out by the server. */
  taskCount: number;
}

/** An event as the mobile app shows it. */
export interface EventRecord {
  id: string;
  headerTitle: string;
  description: string;
  /** yyyy-mm-dd */
  date: string;
  color: EventColor;
  /** False when the event is switched off (hidden in the mobile app). */
  isActive?: boolean;
}

export interface SchedulingSettings {
  defaultLeadTime: number;
  leadTimeUnit: string;
  defaultPriority: TaskPriority;
}

export interface EventHighlights {
  today: EventRecord[];
  upcoming: EventRecord[];
}

/* ─── Requests ─── */
export interface TaskRequest {
  title: string;
  notes: string;
  dateIso: string;
  time: string;
  assignedToId: string;
  priority: TaskPriority;
}

export interface PersonRequest {
  name: string;
  email: string;
  phone: string;
  emailNotifications: boolean;
  phoneNotifications: boolean;
}

export interface EventRequest {
  headerTitle: string;
  description: string;
  date: string;
  color: EventColor;
}

/** Filters accepted by the task and event list endpoints. */
export interface TaskFilters {
  status?: 'upcoming' | 'overdue' | 'completed' | '';
  /** Calendar window, inclusive (yyyy-mm-dd) */
  from?: string;
  to?: string;
}
export interface EventFilters {
  status?: EventStatus | '';
  from?: string;
  to?: string;
}

/** Field limits shared by the forms and the mock server. */
export const SCHED_LIMITS = {
  taskTitle: 100,
  taskNotes: 500,
  personName: 80,
  email: 100,
  eventTitle: 80,
  eventDescription: 500,
  maxLeadTime: 1000
} as const;

export { EMAIL_RE, PH_MOBILE_RE, isValidPhone } from './validation';

export interface NotifLogEntry {
  id: string; // uid() — needed to track dedup
  taskId?: string; // which task this is about
  title: string; // task title or "Test notification"
  person: string; // assigned person name
  datetime: string; // human-readable timestamp
  event: NotifEvent;
  // Only for 'reminder' entries:
  smsSent?: boolean;
  emailSent?: boolean;
  reminderLabel?: string;
}

export type NotifEvent =
  | 'created'
  | 'updated'
  | 'rescheduled'
  | 'cancelled'
  | 'reminder' // fired N mins/hours/days before
  | 'test';
