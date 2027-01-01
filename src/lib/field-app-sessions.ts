import { isSameDay } from 'date-fns';
import type { TimeLog } from '@/services/timelog-service';

export function getMySessionsToday(
  logs: TimeLog[],
  workerIds: (string | null | undefined)[],
  today: Date,
): TimeLog[] {
  const ids = new Set(workerIds.filter((id): id is string => Boolean(id)));
  return logs.filter((log) => ids.has(log.workerId) && isSameDay(new Date(log.startTime), today));
}

export function getWorkOrderSessions(logs: TimeLog[], workOrderId: string): TimeLog[] {
  return logs.filter((log) => log.workOrderId === workOrderId);
}

export interface AssignableWorkOrderLike {
  assignedWorkerId?: string | null;
  assignedEmployeeIds?: string[] | null;
}

export interface AssignableVisitLike {
  workOrderId: string;
  status: string;
  assignedEmployeeIds: string[];
}

/**
 * Matches "My Jobs" strictly by employee/contact/user IDs on the work order or its non-cancelled visits
 * (never by substring on display names, which falsely matched e.g. "Dan" inside "Jordan" or "Daniel").
 */
export function isWorkOrderAssignedToWorkerIds(
  wo: AssignableWorkOrderLike & { id: string },
  visits: ReadonlyArray<AssignableVisitLike>,
  workerIds: ReadonlyArray<string | null | undefined>,
): boolean {
  const candidateIds = new Set(workerIds.filter((v): v is string => typeof v === 'string' && v.trim().length > 0));
  if (candidateIds.size === 0) return false;
  if (wo.assignedWorkerId && candidateIds.has(wo.assignedWorkerId)) return true;
  if (wo.assignedEmployeeIds?.some((id) => candidateIds.has(id))) return true;
  const woVisits = visits.filter((v) => v.workOrderId === wo.id && v.status !== 'cancelled');
  return woVisits.some((v) => v.assignedEmployeeIds.some((id) => candidateIds.has(id)));
}

/**
 * Resolves the sequence of status transitions needed to move a work order to a target status
 * while respecting canMoveWorkOrder (e.g. pending -> scheduled -> in_progress -> completed).
 */
export function resolveWorkOrderStatusSteps(
  currentStatus: 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled',
  targetStatus: 'in_progress' | 'completed',
): Array<'scheduled' | 'in_progress' | 'completed'> {
  if (targetStatus === 'in_progress') {
    if (currentStatus === 'pending') return ['scheduled', 'in_progress'];
    if (currentStatus === 'scheduled') return ['in_progress'];
    return [];
  }
  if (currentStatus === 'pending') return ['scheduled', 'in_progress', 'completed'];
  if (currentStatus === 'scheduled') return ['in_progress', 'completed'];
  if (currentStatus === 'in_progress') return ['completed'];
  return [];
}

