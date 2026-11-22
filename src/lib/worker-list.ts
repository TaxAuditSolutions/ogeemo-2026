/**
 * Workers are employees (pure; see tests/worker-list.test.ts).
 *
 * Contractors are Suppliers: they invoice their clients and track their own hours, so they are never
 * offered for payroll, time logs or assigning work. Their contact records are not deleted or changed;
 * they stay in Contacts, and anything already logged against them still shows their name.
 */
export interface WorkerLike {
  workerType?: string | null;
}

export const isEmployeeWorker = (worker: WorkerLike): boolean => worker.workerType === 'employee';