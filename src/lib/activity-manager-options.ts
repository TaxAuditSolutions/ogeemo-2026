/**
 * Pure helpers and routing rules for the modular Activity Manager screens.
 *
 * Key invariant: every Calendar, Contacts Hub, Client Record, and Co-Pilot link
 * that passes query parameters (`eventId`, `logTimeFor`, `startTimer`, `start`,
 * `title`, `notes`, `contactId`, `projectId`, or `view=classic`) opens the
 * classic full Activity Manager form (`TimeManagerView`) directly so zero
 * existing workflows change.
 */

import type { ActivityType, Event as TaskEvent, ProjectUrgency } from '@/types/calendar-types';

/** Master switch: set to false to fall back to the classic single-form Activity Manager everywhere. */
export const ENABLE_MODULAR_ACTIVITY_MANAGER = true;

export type ActivityManagerMode =
  | 'menu'
  | 'create-task'
  | 'schedule-appointment'
  | 'meeting-agenda'
  | 'timer'
  | 'file-note'
  | 'record-idea';

export type PriorityLevel = 'high' | 'medium' | 'low';

export const PRIORITY_OPTIONS: readonly { value: PriorityLevel; label: string; urgency: ProjectUrgency; badgeClass: string }[] = [
  { value: 'high', label: 'High', urgency: 'urgent', badgeClass: 'bg-red-100 text-red-700 border-red-200' },
  { value: 'medium', label: 'Medium', urgency: 'important', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'low', label: 'Low', urgency: 'optional', badgeClass: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
];

export function priorityToUrgency(priority: PriorityLevel): ProjectUrgency {
  switch (priority) {
    case 'high':
      return 'urgent';
    case 'low':
      return 'optional';
    case 'medium':
    default:
      return 'important';
  }
}

export function urgencyToPriority(urgency: ProjectUrgency | undefined | null): PriorityLevel {
  switch (urgency) {
    case 'urgent':
      return 'high';
    case 'optional':
      return 'low';
    case 'important':
    default:
      return 'medium';
  }
}

export const DEFAULT_BILLABLE_RATE = 100;

/**
 * Resolves the hourly billing rate for a selected client contact.
 * Uses the client's `billingRate` when positive, otherwise falls back to the default rate ($100/hr).
 */
export function resolveClientBillingRate(
  contact: { billingRate?: number | null } | undefined | null,
  fallbackRate: number = DEFAULT_BILLABLE_RATE,
): number {
  const rate = Number(contact?.billingRate);
  if (Number.isFinite(rate) && rate > 0) {
    return rate;
  }
  return fallbackRate;
}

/**
 * Parameters used by Calendar, Contacts, Client Record, To-Do, and Co-Pilot deep links
 * to open or pre-fill a work item in CreateWorkScreen.
 */
const WORK_HANDOFF_PARAMS = [
  'eventId',
  'start',
  'title',
  'notes',
  'contactId',
  'projectId',
] as const;

export interface SearchParamsLike {
  get(name: string): string | null;
}

/**
 * Determines which view `/event-manager` should render for the current URL query parameters.
 */
export function resolveActivityManagerView(
  searchParams: SearchParamsLike | null | undefined,
): ActivityManagerMode {
  if (!searchParams) return 'menu';

  const mode = searchParams.get('mode') || searchParams.get('view');
  switch (mode) {
    case 'create-task':
    case 'task':
      return 'create-task';
    case 'schedule-appointment':
    case 'appointment':
      return 'schedule-appointment';
    case 'meeting-agenda':
    case 'agenda':
      return 'meeting-agenda';
    case 'timer':
      return 'timer';
    case 'file-note':
    case 'note':
      return 'file-note';
    case 'record-idea':
    case 'idea':
      return 'record-idea';
  }

  // Calendar "Start timer" or Co-Pilot "?startTimer=true" opens Live Time Tracking directly.
  if (searchParams.get('startTimer') === 'true') {
    return 'timer';
  }

  // Calendar "Log time" (?logTimeFor=...) opens the menu with the Record Completed Work dialog open.
  if (searchParams.get('logTimeFor')) {
    return 'menu';
  }

  // Any Calendar / Contact / Client Record / Project / To-Do deep link opens the work screen.
  for (const key of WORK_HANDOFF_PARAMS) {
    const val = searchParams.get(key);
    if (val !== null && val.trim() !== '') {
      return 'create-task';
    }
  }

  return 'menu';
}

/**
 * Builds a clean File Note activity payload:
 * - Always activityType: 'note'
 * - Always status: 'done' (so it does not pollute active task lists)
 * - Always non-billable (isBillable: false, billableRate: 0)
 * - Never scheduled on the Calendar (isScheduled: false)
 * - Requires a subject and a client (contactId)
 */
export function buildFileNotePayload(input: {
  subject: string;
  contactId: string | null;
  projectId?: string | null;
  note: string;
  userId: string;
  workerId?: string | null;
}): { ok: true; payload: Omit<TaskEvent, 'id'> } | { ok: false; error: string } {
  const title = input.subject.trim();
  if (!title) {
    return { ok: false, error: 'Enter a subject for the file note.' };
  }
  const contactId = input.contactId?.trim() || null;
  const projectId = input.projectId && input.projectId !== 'inbox' ? input.projectId.trim() : null;
  if (!contactId && !projectId) {
    return { ok: false, error: 'Select a client or project this file note belongs to.' };
  }
  const description = input.note.trim();
  if (!description) {
    return { ok: false, error: 'Enter the note details to keep on file.' };
  }

  return {
    ok: true,
    payload: {
      title,
      description,
      contactId,
      projectId,
      workerId: input.workerId || input.userId,
      userId: input.userId,
      activityType: 'note' as ActivityType,
      status: 'done',
      position: 0,
      isScheduled: false,
      isTodoItem: false,
      isBillable: false,
      billableRate: 0,
      duration: 0,
      durationSource: null,
      sessions: [],
    },
  };
}
