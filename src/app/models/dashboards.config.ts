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
    name: 'Purchase Order / Travel Order',
    description: 'Track municipal and provincial official travel requests and claims.',
    status: 'active',
    route: '/travel-order',
    icon: 'route',
    systemEnabled: true
  }
];
