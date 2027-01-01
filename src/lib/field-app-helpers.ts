import { addDays, endOfWeek, format, startOfWeek } from 'date-fns';
import type { Contact } from '@/services/contact-service';
import type { TimeLog } from '@/services/timelog-service';
import type { UserProfile } from '@/core/user-profile-service';
import type { Worker } from '@/services/payroll-service';
import type { Event as TaskEvent } from '@/types/calendar-types';
import type { JobVisit, WorkOrder } from '@/core/accounting-service';

export interface CrewMemberOption {
  key: string;
  label: string;
  subtitle?: string;
  email?: string;
  ids: string[];
}

export interface UnifiedFieldTask {
  id: string;
  source: 'task' | 'visit';
  title: string;
  worksite: string;
  address: string;
  workOrderId: string | null;
  workOrderNumber: string | null;
  projectId: string | null;
  contactId: string | null;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  routeOrder: number;
  status: 'todo' | 'inProgress' | 'done';
  assignedEmployeeIds: string[];
  assignedWorkerName: string;
  notes: string;
  accessNotes: string;
  problemNote: string;
  rawTask?: TaskEvent;
  rawVisit?: JobVisit;
  workOrder?: WorkOrder | null;
}

export function formatContactAddress(contact?: Contact | null): string {
  if (!contact) return '';
  const parts = [contact.streetAddress, contact.city, contact.provinceState].filter(
    (p): p is string => Boolean(p && p.trim()),
  );
  if (parts.length > 0) return parts.join(', ');
  if (contact.homeAddress) {
    const homeParts = [
      contact.homeAddress.street,
      contact.homeAddress.city,
      contact.homeAddress.provinceState,
    ].filter((p): p is string => Boolean(p && p.trim()));
    return homeParts.join(', ');
  }
  return '';
}

export function mergeCrewMembers(workers: Worker[], orgUsers: UserProfile[]): CrewMemberOption[] {
  const byEmail = new Map<string, CrewMemberOption>();
  const standalone: CrewMemberOption[] = [];

  for (const w of workers) {
    const emailKey = w.email?.trim().toLowerCase();
    const ids = [w.id, w.employeeNumber].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    const option: CrewMemberOption = {
      key: w.id,
      label: w.name || w.email || 'Unnamed Employee',
      subtitle: w.jobRole || w.email || undefined,
      email: w.email || undefined,
      ids,
    };
    if (emailKey) byEmail.set(emailKey, option);
    else standalone.push(option);
  }

  for (const u of orgUsers) {
    if (u.accessLevel === 'none') continue;
    const emailKey = u.email?.trim().toLowerCase();
    const uIds = [u.id, u.employeeNumber].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    const existing = emailKey ? byEmail.get(emailKey) : undefined;
    if (existing) {
      existing.ids = Array.from(new Set([...existing.ids, ...uIds]));
    } else {
      const option: CrewMemberOption = {
        key: u.id,
        label: u.displayName || u.email || 'Team Member',
        subtitle: u.email || undefined,
        email: u.email || undefined,
        ids: uIds,
      };
      if (emailKey) byEmail.set(emailKey, option);
      else standalone.push(option);
    }
  }

  return [...byEmail.values(), ...standalone].sort((a, b) => a.label.localeCompare(b.label));
}

export function resolveCrewForIds(
  crew: CrewMemberOption[],
  ids: readonly string[],
  fallbackName?: string | null,
): CrewMemberOption | null {
  if (ids.length > 0) {
    const match = crew.find((c) => c.ids.some((id) => ids.includes(id)));
    if (match) return match;
  }
  if (fallbackName?.trim()) {
    const lower = fallbackName.trim().toLowerCase();
    const byName = crew.find((c) => c.label.toLowerCase() === lower);
    if (byName) return byName;
  }
  return null;
}

/** Weekly pay period helpers (Monday to Sunday). */
export function getWeeklyPayPeriod(anchorDate: Date): { start: Date; end: Date; label: string } {
  const start = startOfWeek(anchorDate, { weekStartsOn: 1 });
  const end = endOfWeek(anchorDate, { weekStartsOn: 1 });
  const sameYear = start.getFullYear() === end.getFullYear();
  const label = sameYear
    ? `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`
    : `${format(start, 'MMM d, yyyy')} – ${format(end, 'MMM d, yyyy')}`;
  return { start, end, label };
}

export function shiftWeeklyPayPeriod(anchorDate: Date, deltaWeeks: number): Date {
  return addDays(anchorDate, deltaWeeks * 7);
}

/** Timesheet adjustment & approval gating helpers matching Section 8. */
export interface TimeAdjustmentInfo {
  startAdjusted: boolean;
  endAdjusted: boolean;
  anyAdjusted: boolean;
  deltaSummary: string;
  hasEmployeeExplanation: boolean;
  hasManagerExplanation: boolean;
  requiresManagerNoteBeforeApproval: boolean;
}

export function analyzeTimesheetAdjustment(log: TimeLog): TimeAdjustmentInfo {
  const startMs = log.startTime ? new Date(log.startTime).getTime() : 0;
  const endMs = log.endTime ? new Date(log.endTime).getTime() : 0;
  const recStartMs = log.recordedStartTime ? new Date(log.recordedStartTime).getTime() : startMs;
  const recEndMs = log.recordedEndTime ? new Date(log.recordedEndTime).getTime() : endMs;

  // Treat differences >= 60 seconds as meaningful adjustments
  const startAdjusted = Boolean(log.recordedStartTime) && Math.abs(startMs - recStartMs) >= 60_000;
  const endAdjusted = Boolean(log.recordedEndTime) && Math.abs(endMs - recEndMs) >= 60_000;
  const anyAdjusted = startAdjusted || endAdjusted;

  const parts: string[] = [];
  if (startAdjusted && log.recordedStartTime) {
    parts.push(
      `Start time: ${format(new Date(log.recordedStartTime), 'h:mm a')} recorded → ${format(new Date(log.startTime), 'h:mm a')} submitted`,
    );
  }
  if (endAdjusted && log.recordedEndTime) {
    parts.push(
      `End time: ${format(new Date(log.recordedEndTime), 'h:mm a')} recorded → ${format(new Date(log.endTime), 'h:mm a')} submitted`,
    );
  }

  const hasEmployeeExplanation = Boolean(log.employeeAdjustmentReason && log.employeeAdjustmentReason.trim().length > 0);
  const hasManagerExplanation = Boolean(log.managerVerificationNote && log.managerVerificationNote.trim().length > 0);
  const requiresManagerNoteBeforeApproval = anyAdjusted && !hasEmployeeExplanation && !hasManagerExplanation;

  return {
    startAdjusted,
    endAdjusted,
    anyAdjusted,
    deltaSummary: parts.join(' · '),
    hasEmployeeExplanation,
    hasManagerExplanation,
    requiresManagerNoteBeforeApproval,
  };
}

export function formatNetWorkTime(durationSeconds: number): string {
  const totalMinutes = Math.max(0, Math.round(durationSeconds / 60));
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} h`;
  return `${hrs} h ${mins} min`;
}

export function formatHoursDecimal(durationSeconds: number): string {
  return (Math.max(0, durationSeconds) / 3600).toFixed(2);
}

/** Detects overlapping time windows for tasks assigned to the same employee on a day. */
export function detectOverlappingTaskIds(tasks: readonly UnifiedFieldTask[]): Set<string> {
  const conflictingIds = new Set<string>();
  const timed = tasks.filter(
    (t) => t.status !== 'done' && t.scheduledStart && t.scheduledEnd && t.scheduledEnd > t.scheduledStart,
  );
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      const a = timed[i];
      const b = timed[j];
      if (a.scheduledStart! < b.scheduledEnd! && a.scheduledEnd! > b.scheduledStart!) {
        conflictingIds.add(a.id);
        conflictingIds.add(b.id);
      }
    }
  }
  return conflictingIds;
}

export function combineDateStringAndTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
}

export function toTimeInputValue(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
