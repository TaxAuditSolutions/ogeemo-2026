export type JobVisitStatus = 'scheduled' | 'dispatched' | 'in_progress' | 'completed' | 'cancelled';

export interface JobVisitLike {
  id?: string;
  workOrderId: string;
  contactId: string;
  title: string;
  status: JobVisitStatus;
  scheduledStart: Date;
  scheduledEnd: Date;
  assignedEmployeeIds?: readonly string[];
  crewId?: string | null;
  locationId?: string | null;
  arrivedAt?: Date | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
  departedAt?: Date | null;
}

export interface DirectWorkOrderInputLike {
  workType?: 'client' | 'internal';
  contactId: string;
  title: string;
  scheduledStart?: Date | null;
  scheduledEnd?: Date | null;
  assignedEmployeeIds?: readonly string[];
}

export function validateDirectWorkOrder(input: DirectWorkOrderInputLike): string | null {
  const isInternal = input.workType === 'internal';
  if (!isInternal && !input.contactId.trim()) return 'Select a client.';
  if (!input.title.trim()) return 'Enter a work description.';
  if (input.scheduledStart || input.scheduledEnd) {
    if (!input.scheduledStart || !input.scheduledEnd) return 'Choose both a start and end time.';
    if (!Number.isFinite(input.scheduledStart.getTime()) || !Number.isFinite(input.scheduledEnd.getTime())) return 'Choose a valid visit time.';
    if (input.scheduledEnd <= input.scheduledStart) return 'Visit end time must be after start time.';
    if (!input.assignedEmployeeIds?.length) return 'Assign at least one employee.';
  }
  return null;
}

export function validateJobVisit(input: JobVisitLike): string | null {
  if (!input.workOrderId.trim()) return 'The visit must belong to a work order.';
  if (!input.contactId.trim()) return 'The visit must belong to a contact.';
  if (!input.title.trim()) return 'Enter a visit title.';
  if (!Number.isFinite(input.scheduledStart.getTime())) return 'Choose a valid start time.';
  if (!Number.isFinite(input.scheduledEnd.getTime())) return 'Choose a valid end time.';
  if (input.scheduledEnd.getTime() <= input.scheduledStart.getTime()) {
    return 'Visit end time must be after its start time.';
  }
  if (!input.assignedEmployeeIds?.length && !input.crewId?.trim()) {
    return 'Assign at least one employee or crew.';
  }
  return null;
}

export function hasEmployeeVisitConflict(
  visits: readonly JobVisitLike[],
  candidate: JobVisitLike,
  ignoreVisitId?: string,
): boolean {
  const employeeIds = new Set(candidate.assignedEmployeeIds ?? []);
  if (employeeIds.size === 0) return false;

  return visits.some((visit) => {
    if (visit.id && visit.id === ignoreVisitId) return false;
    if (visit.status === 'cancelled' || candidate.status === 'cancelled') return false;
    if (!visit.assignedEmployeeIds?.some((id) => employeeIds.has(id))) return false;
    return candidate.scheduledStart < visit.scheduledEnd && candidate.scheduledEnd > visit.scheduledStart;
  });
}

/** A visit that has started means the job itself is under way. */
export function shouldStartWorkOrderFromVisits(
  workOrderStatus: string,
  visits: ReadonlyArray<{ status: JobVisitStatus }>,
): boolean {
  return (
    (workOrderStatus === 'pending' || workOrderStatus === 'scheduled') &&
    visits.some((visit) => visit.status === 'in_progress')
  );
}

/** True when every non-cancelled visit is done, so the work order can be completed. */
export function areAllVisitsDone(visits: ReadonlyArray<{ status: JobVisitStatus }>): boolean {
  const active = visits.filter((visit) => visit.status !== 'cancelled');
  return active.length > 0 && active.every((visit) => visit.status === 'completed');
}

/**
 * Maps a work order status transition onto its active visits so scheduled visits
 * do not stay stuck in 'scheduled' when the job starts, completes, or cancels.
 */
export function resolveVisitStatusForWorkOrder(
  workOrderStatus: 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled',
  currentVisitStatus: JobVisitStatus,
): JobVisitStatus | null {
  if (currentVisitStatus === 'cancelled' && workOrderStatus !== 'pending') return null;
  if (workOrderStatus === 'in_progress' && (currentVisitStatus === 'scheduled' || currentVisitStatus === 'dispatched')) {
    return 'in_progress';
  }
  if (workOrderStatus === 'completed' && currentVisitStatus !== 'completed') {
    return 'completed';
  }
  if (workOrderStatus === 'cancelled' && currentVisitStatus !== 'cancelled') {
    return 'cancelled';
  }
  if (workOrderStatus === 'pending' && currentVisitStatus === 'cancelled') {
    return 'scheduled';
  }
  return null;
}

