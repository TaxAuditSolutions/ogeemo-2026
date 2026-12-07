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
