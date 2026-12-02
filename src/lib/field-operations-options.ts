export type FieldOperationsCardDefinition = {
  id: 'work-orders' | 'field-app' | 'dispatch' | 'calendar' | 'work-activity' | 'workers';
  title: string;
  description: string;
  href: string;
  iconName: 'ClipboardList' | 'Smartphone' | 'MapPin' | 'Calendar' | 'BarChart3' | 'Users';
};

export const FIELD_OPERATIONS_CARDS: readonly FieldOperationsCardDefinition[] = [
  {
    id: 'work-orders',
    title: 'Work Orders',
    description: 'Review jobs, assign employees, record progress, and prepare completed work for invoicing.',
    href: '/accounting/work-orders',
    iconName: 'ClipboardList',
  },
  {
    id: 'dispatch',
    title: 'Dispatch',
    description: 'See scheduled and unassigned work and coordinate the people and locations that need it.',
    href: '/field-operations/dispatch',
    iconName: 'MapPin',
  },
  {
    id: 'field-app',
    title: 'Field App',
    description: 'Open the mobile-focused clock-in, location, and time-entry experience.',
    href: '/field-app',
    iconName: 'Smartphone',
  },
  {
    id: 'calendar',
    title: 'Schedule',
    description: 'View appointments and field assignments on the shared Ogeemo calendar.',
    href: '/calendar',
    iconName: 'Calendar',
  },
  {
    id: 'work-activity',
    title: 'Work Activity',
    description: 'Review recorded labor, field time, billable work, and work performed by location.',
    href: '/reports/work-activity',
    iconName: 'BarChart3',
  },
  {
    id: 'workers',
    title: 'Employees',
    description: 'Open the employee directory used for assignments and payroll.',
    href: '/workers',
    iconName: 'Users',
  },
];
