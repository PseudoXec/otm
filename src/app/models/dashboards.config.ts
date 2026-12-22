import { Dashboard } from './dashboard.models';

export const DASHBOARDS: Dashboard[] = [
  {
    id: 'scholarship',
    name: 'MEAP',
    description: 'Manage scholars, exam schedules, payouts, and compliance evaluation.',
    status: 'active',
    route: '/scholarship',
    icon: 'scholarship',
    systemEnabled: true
  },
  {
    id: 'scheduling',
    name: 'Scheduling',
    description: 'Coordinate exam sessions, batches, room assignments, proctors, and events.',
    status: 'active',
    route: '/scheduling',
    icon: 'calendar',
    systemEnabled: true
  },
  {
    id: 'travel_order',
    name: 'Documents',
    description: 'Log ongoing and outgoing documents and cheques, plus purchase order and travel order records.',
    status: 'active',
    route: '/travel-order',
    icon: 'route',
    systemEnabled: true
  },
  {
    id: 'audit_log',
    name: 'Audit Log',
    description: 'Review who changed what, and when, across scholarship, documents and scheduling.',
    status: 'active',
    route: '/audit-log',
    icon: 'audit',
    systemEnabled: true
  },
  {
    id: 'activity',
    name: 'Activity',
    description: 'See your latest alerts and updates, and mark them as read.',
    status: 'active',
    route: '/activity',
    icon: 'bell',
    systemEnabled: true
  },
  {
    id: 'staff_access',
    name: 'Staff Access',
    description: 'Approve new staff accounts and choose what each person can do.',
    status: 'active',
    route: '/staff-access',
    icon: 'users',
    systemEnabled: true
  }
];
