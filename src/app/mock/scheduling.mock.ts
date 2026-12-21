import { FieldErrors } from '../models/api.models';
import {
  EMAIL_RE,
  EventColor,
  EventRecord,
  EventRequest,
  Person,
  PersonRequest,
  SCHED_LIMITS as L,
  SchedulingSettings,
  StoredTask,
  TaskPriority,
  TaskRequest,
  isValidPhone
} from '../models/scheduling.models';
import { mockError, registerMockRoutes } from './mock-routes';
import { paginate } from './mock-utils';

/**
 * In-memory Scheduling "server": optional sample data (12 people, 60 tasks, 55 events), settings, and the same validation
 * a real API would do. Delete this file when the real backend is connected.
 */

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const dueAt = (dateIso: string, time: string) => {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(y, m - 1, d, h || 0, mi || 0).getTime();
};
const initialsOf = (name: string) => {
  const p = name.trim().split(/\s+/);
  return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : name.trim().slice(0, 2)).toUpperCase();
};
const statusOf = (t: StoredTask) => (t.done ? 'completed' : dueAt(t.dateIso, t.time) < Date.now() ? 'overdue' : 'upcoming');

let seq = 100;
const uid = () => `sc-${++seq}`;

type PersonRow = Omit<Person, 'taskCount'>;
const NAMES = ['Maria Santos', 'Juan Dela Cruz', 'Ana Ramos', 'Pedro Reyes', 'Liza Navarro', 'Carlo Bautista', 'Rosa Aquino', 'Mark Villanueva', 'Tina Flores', 'Ben Castillo', 'Grace Mendoza', 'Luis Garcia'];
const people: PersonRow[] = [];
const seedPeople = (): PersonRow[] => NAMES.map((name, i) => ({
  id: `p-${i + 1}`, name, initials: initialsOf(name),
  email: `${name.toLowerCase().replace(/\s+/g, '.')}@victoria.gov.ph`,
  phone: `0917${String(1000000 + i * 12345).slice(0, 7)}`,
  emailNotifications: true, phoneNotifications: i % 3 !== 0
}));

const TITLES = ['Submit monthly report', 'Review barangay budget', 'Site inspection', 'Prepare council agenda', 'Coordinate with DPWH', 'Distribute relief goods', 'Update citizen registry', 'Follow up permits', 'Staff meeting', 'Audit vehicle logs'];
const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high'];
const tasks: StoredTask[] = [];
const seedTasks = (): StoredTask[] => Array.from({ length: 60 }, (_, i) => {
  const dateIso = addDays(-20 + Math.round((i * 60) / 59));
  return {
    id: `t-${i + 1}`, title: `${TITLES[i % TITLES.length]} #${i + 1}`, notes: i % 4 === 0 ? 'Bring supporting documents.' : '',
    dateIso, time: `${String(8 + (i % 9)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
    assignedToId: people[i % people.length].id, priority: PRIORITIES[i % 3], done: dateIso < iso(new Date()) && i % 3 !== 1
  };
});

const COLORS: EventColor[] = ['teal', 'blue', 'purple', 'amber', 'rose', 'slate'];
const EV = ['Town Hall Meeting', 'Health Mission', 'Livelihood Seminar', 'Flag Ceremony', 'Sports Fest', 'Tree Planting', 'Barangay Assembly', 'Job Fair', 'Blood Letting', 'Fire Drill'];
const events: EventRecord[] = [];
const seedEvents = (): EventRecord[] => Array.from({ length: 55 }, (_, i) => ({
  id: `e-${i + 1}`, headerTitle: `${EV[i % EV.length]} ${Math.floor(i / EV.length) + 1}`,
  description: i % 3 === 0 ? 'Open to all residents.' : '', date: addDays(-30 + Math.round((i * 90) / 54)), color: COLORS[i % COLORS.length]
}));

let settings: SchedulingSettings = { defaultLeadTime: 15, leadTimeUnit: 'minutes before', defaultPriority: 'low' };

const withCount = (p: PersonRow): Person => ({ ...p, taskCount: tasks.filter((t) => t.assignedToId === p.id).length });
const fail = (fieldErrors: FieldErrors) => mockError(400, 'Please check the highlighted fields.', fieldErrors);
const pg = (params: Record<string, string>) => ({ page: params['page'], pageSize: params['pageSize'] }) as Record<string, string>;
const inWindow = (d: string, p: Record<string, string>) => (!p['from'] || d >= p['from']) && (!p['to'] || d <= p['to']);

function eventStatus(d: string): 'today' | 'upcoming' | 'past' {
  const t = iso(new Date());
  return d === t ? 'today' : d > t ? 'upcoming' : 'past';
}
/** Today and later first (soonest on top), then past dates (latest on top). */
function sortEvents(rows: EventRecord[]): EventRecord[] {
  const t = iso(new Date());
  const ahead = rows.filter((e) => e.date >= t).sort((a, b) => a.date.localeCompare(b.date) || a.headerTitle.localeCompare(b.headerTitle));
  const behind = rows.filter((e) => e.date < t).sort((a, b) => b.date.localeCompare(a.date) || a.headerTitle.localeCompare(b.headerTitle));
  return [...ahead, ...behind];
}

function validateTask(b: TaskRequest): FieldErrors {
  const e: FieldErrors = {};
  const title = (b.title ?? '').trim();
  if (!title) e['title'] = ['Please enter a task title.'];
  else if (title.length > L.taskTitle) e['title'] = [`Keep this under ${L.taskTitle} characters.`];
  if ((b.notes ?? '').length > L.taskNotes) e['notes'] = [`Keep this under ${L.taskNotes} characters.`];
  if (!b.dateIso) e['dateIso'] = ['Please select a date.'];
  if (!b.time) e['time'] = ['Please select a time.'];
  if (!b.assignedToId) e['assignedToId'] = [people.length ? 'Please choose who this task is assigned to.' : 'Register a person in the People tab first, then assign the task to them.'];
  else if (!people.some((p) => p.id === b.assignedToId)) e['assignedToId'] = ['That person no longer exists.'];
  return e;
}

function validatePerson(b: PersonRequest, selfId?: string): FieldErrors {
  const e: FieldErrors = {};
  const name = (b.name ?? '').trim(), email = (b.email ?? '').trim(), phone = (b.phone ?? '').trim();
  if (!name) e['name'] = ["Please enter the person's full name."];
  else if (name.length > L.personName) e['name'] = [`Keep this under ${L.personName} characters.`];
  if (email && (!EMAIL_RE.test(email) || email.length > L.email)) e['email'] = ['Please enter a valid email address.'];
  else if (email && people.some((p) => p.id !== selfId && p.email.toLowerCase() === email.toLowerCase())) e['email'] = ['A person with this email is already registered.'];
  else if (b.emailNotifications && !email) e['email'] = ['Add an email address, or turn off email notifications.'];
  if (phone && !isValidPhone(phone)) e['phone'] = ['Please enter a valid mobile number, e.g. 09171234567 or +639171234567.'];
  else if (b.phoneNotifications && !phone) e['phone'] = ['Add a mobile number, or turn off phone notifications.'];
  return e;
}

function validateEvent(b: EventRequest): FieldErrors {
  const e: FieldErrors = {};
  const title = (b.headerTitle ?? '').trim();
  if (!title) e['headerTitle'] = ['Please enter an event title.'];
  else if (title.length > L.eventTitle) e['headerTitle'] = [`Keep this under ${L.eventTitle} characters.`];
  if ((b.description ?? '').length > L.eventDescription) e['description'] = [`Keep this under ${L.eventDescription} characters.`];
  if (!b.date) e['date'] = ['Please select a date.'];
  return e;
}

/**
 * Adds the Scheduling routes. `seed: true` fills the store with sample people, tasks and events (used by the
 * specs); the app itself starts empty. Calling it again starts over from a clean store.
 */
let registered = false;
export function registerSchedulingMocks(opts: { seed: boolean } = { seed: true }): void {
  people.length = tasks.length = events.length = 0;
  if (opts.seed) {
    people.push(...seedPeople());
    tasks.push(...seedTasks());
    events.push(...seedEvents());
  }
  if (registered) return;
  registered = true;
  const B = '/scheduling';
  registerMockRoutes([
    /* Tasks */
    {
      method: 'GET', path: `${B}/tasks`,
      handler: ({ params }) => {
        const q = (params['search'] ?? '').trim().toLowerCase();
        const name = (t: StoredTask) => people.find((p) => p.id === t.assignedToId)?.name ?? '';
        const rows = tasks
          .filter((t) => inWindow(t.dateIso, params) && (!params['status'] || statusOf(t) === params['status']) &&
            (!q || [t.title, t.notes, name(t)].some((s) => s.toLowerCase().includes(q))))
          .sort((a, b) => dueAt(a.dateIso, a.time) - dueAt(b.dateIso, b.time));
        return { body: paginate(rows, pg(params), ['title']) };
      }
    },
    {
      method: 'POST', path: `${B}/tasks`,
      handler: ({ body }) => {
        const b = body as TaskRequest;
        const errors = validateTask(b);
        if (Object.keys(errors).length) return fail(errors);
        const t: StoredTask = { id: uid(), title: b.title.trim(), notes: (b.notes ?? '').trim(), dateIso: b.dateIso, time: b.time, assignedToId: b.assignedToId, priority: b.priority, done: false };
        tasks.unshift(t);
        return { status: 201, body: { item: t, message: `"${t.title}" was added to the schedule.` } };
      }
    },
    {
      method: 'PUT', path: `${B}/tasks/:id`,
      handler: ({ params, body }) => {
        const t = tasks.find((x) => x.id === params['id']);
        if (!t) return mockError(404, 'Task not found.');
        const b = body as TaskRequest;
        const errors = validateTask(b);
        if (Object.keys(errors).length) return fail(errors);
        Object.assign(t, { title: b.title.trim(), notes: (b.notes ?? '').trim(), dateIso: b.dateIso, time: b.time, assignedToId: b.assignedToId, priority: b.priority });
        return { body: { item: { ...t }, message: `"${t.title}" was updated.` } };
      }
    },
    {
      method: 'PUT', path: `${B}/tasks/:id/done`,
      handler: ({ params, body }) => {
        const t = tasks.find((x) => x.id === params['id']);
        if (!t) return mockError(404, 'Task not found.');
        t.done = !!(body as { done: boolean }).done;
        return { body: { item: { ...t }, message: t.done ? 'Marked as completed.' : 'Reopened.' } };
      }
    },
    {
      method: 'DELETE', path: `${B}/tasks/:id`,
      handler: ({ params }) => {
        const i = tasks.findIndex((x) => x.id === params['id']);
        if (i < 0) return mockError(404, 'Task not found.');
        const [t] = tasks.splice(i, 1);
        return { body: { item: t, message: `"${t.title}" was deleted.` } };
      }
    },
    /* People */
    {
      method: 'GET', path: `${B}/people`,
      handler: ({ params }) => {
        const q = (params['search'] ?? '').trim().toLowerCase();
        const rows = people.filter((p) => !q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) || p.phone.includes(q)).map(withCount);
        return { body: paginate(rows, pg(params), ['name']) };
      }
    },
    {
      method: 'POST', path: `${B}/people`,
      handler: ({ body }) => {
        const b = body as PersonRequest;
        const errors = validatePerson(b);
        if (Object.keys(errors).length) return fail(errors);
        const p: PersonRow = { id: uid(), name: b.name.trim(), email: b.email.trim(), phone: b.phone.trim(), initials: initialsOf(b.name), emailNotifications: b.emailNotifications, phoneNotifications: b.phoneNotifications };
        people.push(p);
        return { status: 201, body: { item: withCount(p), message: `${p.name} was registered.` } };
      }
    },
    {
      method: 'PUT', path: `${B}/people/:id`,
      handler: ({ params, body }) => {
        const p = people.find((x) => x.id === params['id']);
        if (!p) return mockError(404, 'Person not found.');
        const b = body as PersonRequest;
        const errors = validatePerson(b, p.id);
        if (Object.keys(errors).length) return fail(errors);
        Object.assign(p, { name: b.name.trim(), email: b.email.trim(), phone: b.phone.trim(), initials: initialsOf(b.name), emailNotifications: b.emailNotifications, phoneNotifications: b.phoneNotifications });
        return { body: { item: withCount(p), message: `${p.name} was updated.` } };
      }
    },
    {
      method: 'DELETE', path: `${B}/people/:id`,
      handler: ({ params }) => {
        const i = people.findIndex((x) => x.id === params['id']);
        if (i < 0) return mockError(404, 'Person not found.');
        const used = tasks.filter((t) => t.assignedToId === people[i].id).length;
        if (used) return mockError(400, `Can't remove ${people[i].name}: ${used} task${used > 1 ? 's are' : ' is'} assigned to them. Reassign or delete those first.`);
        const [p] = people.splice(i, 1);
        return { body: { item: withCount(p), message: `${p.name} was removed.` } };
      }
    },
    /* Events */
    {
      method: 'GET', path: `${B}/events/highlights`,
      handler: () => {
        const t = iso(new Date());
        const byTitle = (a: EventRecord, b: EventRecord) => a.headerTitle.localeCompare(b.headerTitle);
        return {
          body: {
            today: events.filter((e) => e.date === t).sort(byTitle),
            upcoming: events.filter((e) => e.date > t).sort((a, b) => a.date.localeCompare(b.date) || byTitle(a, b)).slice(0, 3)
          }
        };
      }
    },
    {
      method: 'GET', path: `${B}/events`,
      handler: ({ params }) => {
        const q = (params['search'] ?? '').trim().toLowerCase();
        const rows = sortEvents(events.filter((e) => inWindow(e.date, params) && (!params['status'] || eventStatus(e.date) === params['status']) &&
          (!q || e.headerTitle.toLowerCase().includes(q) || e.description.toLowerCase().includes(q))));
        return { body: paginate(rows, pg(params), ['headerTitle']) };
      }
    },
    {
      method: 'POST', path: `${B}/events`,
      handler: ({ body }) => {
        const b = body as EventRequest;
        const errors = validateEvent(b);
        if (Object.keys(errors).length) return fail(errors);
        const e: EventRecord = { id: uid(), headerTitle: b.headerTitle.trim(), description: (b.description ?? '').trim(), date: b.date, color: b.color };
        events.unshift(e);
        return { status: 201, body: { item: e, message: `"${e.headerTitle}" was added to the calendar.` } };
      }
    },
    {
      method: 'PUT', path: `${B}/events/:id`,
      handler: ({ params, body }) => {
        const e = events.find((x) => x.id === params['id']);
        if (!e) return mockError(404, 'Event not found.');
        const b = body as EventRequest;
        const errors = validateEvent(b);
        if (Object.keys(errors).length) return fail(errors);
        Object.assign(e, { headerTitle: b.headerTitle.trim(), description: (b.description ?? '').trim(), date: b.date, color: b.color });
        return { body: { item: { ...e }, message: `"${e.headerTitle}" was updated.` } };
      }
    },
    {
      method: 'DELETE', path: `${B}/events/:id`,
      handler: ({ params }) => {
        const i = events.findIndex((x) => x.id === params['id']);
        if (i < 0) return mockError(404, 'Event not found.');
        const [e] = events.splice(i, 1);
        return { body: { item: e, message: `"${e.headerTitle}" was deleted.` } };
      }
    },
    /* Settings */
    { method: 'GET', path: `${B}/settings`, handler: () => ({ body: { ...settings } }) },
    {
      method: 'PUT', path: `${B}/settings`,
      handler: ({ body }) => {
        const b = body as SchedulingSettings;
        const lead = Number(b.defaultLeadTime);
        if (!Number.isInteger(lead) || lead < 0 || lead > L.maxLeadTime) return fail({ defaultLeadTime: [`Enter a whole number from 0 to ${L.maxLeadTime}.`] });
        settings = { defaultLeadTime: lead, leadTimeUnit: b.leadTimeUnit, defaultPriority: b.defaultPriority };
        return { body: { item: { ...settings }, message: 'Settings saved. New tasks will start with this default priority.' } };
      }
    }
  ]);
}
