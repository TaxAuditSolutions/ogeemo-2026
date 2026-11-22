/**
 * Which workers are not employees, and what may be deleted with them (pure; see tests/non-employee-workers.test.ts).
 *
 * Used by scripts/clean-non-employee-workers.ts. Workers are employees; a contractor is a Supplier who invoices
 * their own clients and tracks their own hours. The rules are deliberately cautious: a contact is only deleted
 * when nothing belonging to someone else's business still names it.
 */

export interface WorkerCandidate {
  id: string;
  name?: string;
  orgId?: string;
  folderId?: string | null;
  workerType?: string | null;
}

/** A non-employee worker has a worker type other than "employee", or is filed under the Contractors folder. */
export function isNonEmployeeWorker(contact: WorkerCandidate, contractorFolderIds: ReadonlySet<string>): boolean {
  const type = typeof contact.workerType === 'string' ? contact.workerType.trim().toLowerCase() : '';
  if (type && type !== 'employee') return true;
  return !!contact.folderId && contractorFolderIds.has(contact.folderId);
}

/** Records that exist only because of the worker (their hours, leave and assigned tasks), so they go with them. */
export const OWNED_REFERENCES: readonly { collection: string; field: string }[] = [
  { collection: 'timeLogs', field: 'workerId' },
  { collection: 'leaveRequests', field: 'workerId' },
  { collection: 'tasks', field: 'workerId' },
];

export const isOwnedReference = (collection: string, field: string): boolean =>
  OWNED_REFERENCES.some((ref) => ref.collection === collection && ref.field === field);

export interface PurgePlan {
  /** Contacts that can be deleted, with their owned records. */
  deletable: string[];
  /** Contacts held back, because other business records still name them (e.g. an invoice or a project). */
  heldBack: { id: string; keptLinks: Record<string, number> }[];
}

/**
 * Splits the non-employee workers into those that can be deleted and those held back.
 * `keptLinks` counts, per contact id, the records that name it but are NOT owned by the worker.
 */
export function planPurge(
  targets: readonly { id: string }[],
  keptLinks: Readonly<Record<string, Record<string, number>>>,
): PurgePlan {
  const plan: PurgePlan = { deletable: [], heldBack: [] };
  for (const target of targets) {
    const links = keptLinks[target.id];
    const total = Object.values(links ?? {}).reduce((sum, count) => sum + count, 0);
    if (total > 0) plan.heldBack.push({ id: target.id, keptLinks: links });
    else plan.deletable.push(target.id);
  }
  return plan;
}
