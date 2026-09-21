import { Dashboard } from './dashboard.models';

export const DASHBOARDS: Dashboard[] = [
  {
    id: 'scholarship',
    name: 'MEAP Scholarship Management',
    description: 'Manage scholars, exam schedules, payouts, and compliance evaluation.',
    status: 'active',
    route: '/dashboard-admin',
    icon: 'scholarship',
    systemEnabled: true
  },
  {
    id: 'scheduling',
    name: 'Exam & Interview Scheduling',
    description: 'Coordinate exam sessions, batches, room assignments, and proctors.',
    status: 'active',
    route: '/scheduling',
    icon: 'calendar',
    systemEnabled: true
  },
  {
    id: 'travel_order',
    name: 'Travel Order Processing',
    description: 'Track municipal and provincial official travel requests and claims.',
    status: 'active',
    route: '/travel-order',
    icon: 'route',
    systemEnabled: true
  }
];
