import type { OgeemoIconName } from '@/components/icons/ogeemo-icons';

export type QuickShortcutAction =
  | { type: 'route'; href: string }
  | { type: 'mode'; mode: 'meeting-agenda' | 'record-idea' }
  | { type: 'dialog'; dialog: 'work-order' };

export interface ActivityQuickShortcut {
  id: string;
  label: string;
  description: string;
  icon: OgeemoIconName;
  category: 'Core' | 'Work & Field' | 'Records & Finance';
  action: QuickShortcutAction;
}

/**
 * Curated catalog of destinations and quick actions available in the
 * Activity Manager "Quick access" strip.
 */
export const ACTIVITY_QUICK_SHORTCUT_CATALOG: readonly ActivityQuickShortcut[] = [
  {
    id: 'calendar',
    label: 'Calendar',
    description: 'View and drag scheduled events across your day, week, or month.',
    icon: 'calendar',
    category: 'Core',
    action: { type: 'route', href: '/calendar' },
  },
  {
    id: 'projects',
    label: 'Projects',
    description: 'Open project workspaces, boards, and active client deliverables.',
    icon: 'projects',
    category: 'Core',
    action: { type: 'route', href: '/projects' },
  },
  {
    id: 'tasks',
    label: 'Tasks',
    description: 'Manage your task list, priorities, and upcoming due dates.',
    icon: 'to-do-list',
    category: 'Core',
    action: { type: 'route', href: '/to-do' },
  },
  {
    id: 'time-logs',
    label: 'Time Logs',
    description: 'Review tracked hours, billable sessions, and completed work logs.',
    icon: 'employee-time-log-report',
    category: 'Core',
    action: { type: 'route', href: '/reports/time-log' },
  },
  {
    id: 'contacts',
    label: 'Contacts',
    description: 'Look up clients, prospects, suppliers, and linked records.',
    icon: 'contacts-hub',
    category: 'Records & Finance',
    action: { type: 'route', href: '/contacts' },
  },
  {
    id: 'document-manager',
    label: 'Documents',
    description: 'Browse client folders, uploads, and generated business documents.',
    icon: 'document-manager',
    category: 'Records & Finance',
    action: { type: 'route', href: '/document-manager' },
  },
  {
    id: 'work-orders',
    label: 'Work Orders',
    description: 'Track client job orders, line items, and completion status.',
    icon: 'work-orders',
    category: 'Work & Field',
    action: { type: 'route', href: '/accounting/work-orders' },
  },
  {
    id: 'new-work-order',
    label: 'New Work Order',
    description: 'Start a new client work order directly from Activity Manager.',
    icon: 'work-orders',
    category: 'Work & Field',
    action: { type: 'dialog', dialog: 'work-order' },
  },
  {
    id: 'field-operations',
    label: 'Field Operations',
    description: 'Dispatch jobs, manage field staff, and follow active site work.',
    icon: 'field-app',
    category: 'Work & Field',
    action: { type: 'route', href: '/field-operations' },
  },
  {
    id: 'meeting-agendas',
    label: 'Meeting Agendas',
    description: 'Review or prepare structured meeting agendas and action items.',
    icon: 'meetings',
    category: 'Work & Field',
    action: { type: 'route', href: '/meetings' },
  },
  {
    id: 'idea-board',
    label: 'Idea Board',
    description: 'Capture and organize business or project ideas before scheduling.',
    icon: 'idea-board',
    category: 'Work & Field',
    action: { type: 'route', href: '/idea-board' },
  },
  {
    id: 'file-notes',
    label: 'File Notes',
    description: 'Read and search saved client notes and conversation records.',
    icon: 'user-notes',
    category: 'Records & Finance',
    action: { type: 'route', href: '/user-notes' },
  },
  {
    id: 'accounting-hub',
    label: 'Accounting Hub',
    description: 'Open invoices, quotes, ledgers, and bookkeeping tools.',
    icon: 'accounting-hub',
    category: 'Records & Finance',
    action: { type: 'route', href: '/accounting' },
  },
  {
    id: 'create-invoice',
    label: 'Create Invoice',
    description: 'Bill completed time or services to a client.',
    icon: 'create-invoice',
    category: 'Records & Finance',
    action: { type: 'route', href: '/accounting/invoices/create' },
  },
  {
    id: 'quotes',
    label: 'Quotes',
    description: 'Create and manage client estimates and proposals.',
    icon: 'quote-manager',
    category: 'Records & Finance',
    action: { type: 'route', href: '/accounting/quotes' },
  },
  {
    id: 'reports',
    label: 'Reports Hub',
    description: 'Run work activity, client statement, and financial reports.',
    icon: 'reports-hub',
    category: 'Records & Finance',
    action: { type: 'route', href: '/reports' },
  },
] as const;

export const DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS: readonly string[] = [
  'calendar',
  'projects',
  'tasks',
  'time-logs',
];

export const MAX_QUICK_SHORTCUTS = 8;

const CATALOG_BY_ID = new Map<string, ActivityQuickShortcut>(
  ACTIVITY_QUICK_SHORTCUT_CATALOG.map((item) => [item.id, item]),
);

export function sanitizeQuickShortcutIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [...DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    if (!CATALOG_BY_ID.has(raw) || seen.has(raw)) continue;
    seen.add(raw);
    valid.push(raw);
    if (valid.length >= MAX_QUICK_SHORTCUTS) break;
  }
  return valid.length > 0 ? valid : [...DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS];
}

export function resolveQuickShortcuts(ids: string[]): ActivityQuickShortcut[] {
  return sanitizeQuickShortcutIds(ids)
    .map((id) => CATALOG_BY_ID.get(id))
    .filter((item): item is ActivityQuickShortcut => Boolean(item));
}

function storageKeyForUser(userId?: string | null): string {
  return `ogeemo_activity_quick_shortcuts_${userId || 'guest'}`;
}

export function readStoredQuickShortcutIds(userId?: string | null): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS];
  try {
    const raw = window.localStorage.getItem(storageKeyForUser(userId));
    if (!raw) return [...DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS];
    return sanitizeQuickShortcutIds(JSON.parse(raw));
  } catch {
    return [...DEFAULT_ACTIVITY_QUICK_SHORTCUT_IDS];
  }
}

export function writeStoredQuickShortcutIds(ids: string[], userId?: string | null): string[] {
  const sanitized = sanitizeQuickShortcutIds(ids);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKeyForUser(userId), JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }
  return sanitized;
}
