
'use client';

import {
  collection,
  getDocs,
  getDoc,
  doc,
  addDoc,
  updateDoc,
  query,
  where,
  Timestamp,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/firebase';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError, type SecurityRuleContext } from '@/firebase/errors';
import { billedDeleteProblem, billedUpdateProblem, timeLogProblem } from '@/lib/time-entry-lock';

function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (value instanceof Date || value instanceof Timestamp) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefinedDeep(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

export interface WorkdaySiteVisitEntry {
  id: string;
  siteName: string;
  address?: string;
  arrivedAt: string; // ISO timestamp
  workOrderId?: string | null;
  jobVisitId?: string | null;
  contactId?: string | null;
  assignedWork?: string;
}

export interface WorkdayNoteEntry {
  id: string;
  createdAt: string; // ISO timestamp
  siteName?: string;
  workOrderId?: string | null;
  text: string;
}

export interface WorkdayIssueEntry {
  id: string;
  createdAt: string; // ISO timestamp
  siteName: string;
  workOrderId?: string | null;
  jobVisitId?: string | null;
  summary: string;
}

export interface TimesheetChangeEntry {
  id: string;
  changedAt: string; // ISO timestamp
  changedBy: string;
  role: 'employee' | 'manager';
  summary: string;
  reason?: string;
}

export interface WorkdayTaskOutcomeEntry {
  id: string;
  worksite: string;
  taskTitle: string;
  note?: string;
  outcome: 'completed' | 'incomplete' | 'issue';
  taskId?: string | null;
  workOrderId?: string | null;
}

export interface TimeLog {
  id: string;
  workerId: string;
  workerName: string;
  contactId?: string | null;
  contactName?: string | null;
  workOrderId?: string | null;
  jobVisitId?: string | null;
  locationId?: string | null;
  crewId?: string | null;
  startTime: Date;
  endTime: Date;
  /** Original unmodified timestamps captured when employee tapped Start/End Workday. */
  recordedStartTime?: Date | null;
  recordedEndTime?: Date | null;
  durationSeconds: number;
  location?: string;
  subject?: string;
  notes: string;
  userId: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  status: 'unprocessed' | 'processed' | 'ready-for-payroll' | 'returned-for-correction';
  isBillable?: boolean;
  billableRate?: number;
  // Billing state (OG-070): set when this record is placed on an invoice,
  // cleared when that invoice is deleted or the entry is removed from it.
  billedInvoiceId?: string | null;
  billedAt?: Date | null;
  // Simplified Employee Workday & Timesheet Audit metadata (stored directly on timeLogs so Payroll & Management share one source of truth).
  workdaySource?: 'employee-workday' | 'field-timer' | 'manual';
  siteVisits?: WorkdaySiteVisitEntry[];
  workNotes?: WorkdayNoteEntry[];
  reportedIssues?: WorkdayIssueEntry[];
  taskOutcomes?: WorkdayTaskOutcomeEntry[];
  breakMinutes?: number;
  employeeAdjustmentReason?: string;
  managerVerificationNote?: string;
  returnedReason?: string;
  changeHistory?: TimesheetChangeEntry[];
}

const TIME_LOGS_COLLECTION = 'timeLogs';

function getDb() {
  const { db } = getFirebaseServices();
  return db;
}

function getCurrentAuthContext() {
  const { auth } = getFirebaseServices();
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error('User must be logged in.');
  }

  return currentUser;
}

async function getCurrentOrgId(): Promise<string> {
  const currentUser = getCurrentAuthContext();
  let tokenResult;
  try {
    tokenResult = await currentUser.getIdTokenResult();
  } catch (error) {
    console.warn('Time log service: unable to read auth claims; falling back to user profile org lookup.', error);
  }
  const orgId = tokenResult?.claims?.orgId;
  if (typeof orgId === 'string' && orgId.trim()) {
    return orgId;
  }

  const db = getDb();
  const userProfileSnap = await getDoc(doc(db, 'users', currentUser.uid));
  const profileOrgId = userProfileSnap.data()?.orgId;
  if (typeof profileOrgId === 'string' && profileOrgId.trim()) {
    return profileOrgId;
  }

  throw new Error('Authenticated user is missing an orgId claim.');
}

const docToTimeLog = (doc: any): TimeLog => {
  const data = doc.data();
  const toDateSafe = (val: any): Date | null => {
    if (!val) return null;
    if (val instanceof Date) return val;
    if (typeof val?.toDate === 'function') return val.toDate();
    const parsed = new Date(val);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  };
  return {
    id: doc.id,
    ...data,
    startTime: toDateSafe(data.startTime) || new Date(),
    endTime: toDateSafe(data.endTime) || new Date(),
    recordedStartTime: toDateSafe(data.recordedStartTime),
    recordedEndTime: toDateSafe(data.recordedEndTime),
    createdAt: toDateSafe(data.createdAt) ?? data.createdAt,
    updatedAt: toDateSafe(data.updatedAt) ?? data.updatedAt,
    status: data.status || 'unprocessed',
    isBillable: data.isBillable || false,
    billableRate: data.billableRate || 0,
    subject: data.subject || '',
    contactId: data.contactId || null,
    contactName: data.contactName || null,
    billedInvoiceId: data.billedInvoiceId || null,
    billedAt: toDateSafe(data.billedAt),
  } as TimeLog;
};

/**
 * Fetches time logs scoped to the current user's organization.
 */
export async function getTimeLogs(userId?: string): Promise<TimeLog[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, TIME_LOGS_COLLECTION), where("orgId", "==", orgId));

  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToTimeLog).sort((a, b) => b.endTime.getTime() - a.endTime.getTime());
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: TIME_LOGS_COLLECTION,
        operation: 'list',
      } satisfies SecurityRuleContext));
    }
    throw error;
  }
}

export async function addTimeLog(data: Omit<TimeLog, 'id'>): Promise<TimeLog> {
  const problem = timeLogProblem(data);
  if (problem) throw new Error(problem);
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const now = new Date();
  const dataToSave = stripUndefinedDeep({
    ...data,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: now,
    updatedAt: now,
    status: data.status || 'unprocessed',
  });
  const docRef = await addDoc(collection(db, TIME_LOGS_COLLECTION), dataToSave);
  return { id: docRef.id, ...dataToSave };
}

export async function updateTimeLog(id: string, data: Partial<Omit<TimeLog, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const logRef = doc(db, TIME_LOGS_COLLECTION, id);
  const snapshot = await getDoc(logRef);

  if (!snapshot.exists() || snapshot.data()?.orgId !== orgId) {
    throw new Error('Time log not found for the current organization.');
  }
  const blocked = billedUpdateProblem(snapshot.data(), data, 'time log');
  if (blocked) throw new Error(blocked);
  const problem = timeLogProblem(data, snapshot.data());
  if (problem) throw new Error(problem);

  await updateDoc(logRef, stripUndefinedDeep({
    ...data,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  }));
}

export async function deleteTimeLog(id: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const logRef = doc(db, TIME_LOGS_COLLECTION, id);
  const snapshot = await getDoc(logRef);

  if (!snapshot.exists() || snapshot.data()?.orgId !== orgId) {
    throw new Error('Time log not found for the current organization.');
  }
  // An invoiced log is the record the invoice line points back at; deleting it breaks the audit trail.
  const blocked = billedDeleteProblem(snapshot.data(), 'time log');
  if (blocked) throw new Error(blocked);

  await deleteDoc(logRef);
}

export async function updateTimeLogsStatus(logIds: string[], status: TimeLog['status']): Promise<void> {
  if (logIds.length === 0) {
    return;
  }
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const batch = writeBatch(db);
  // Only this workspace's logs: an id from anywhere else is skipped, not written.
  for (const id of logIds) {
    const logRef = doc(db, TIME_LOGS_COLLECTION, id);
    const snapshot = await getDoc(logRef);
    if (snapshot.exists() && snapshot.data()?.orgId === orgId) {
      batch.update(logRef, { status, updatedBy: currentUser.uid, updatedAt: new Date() });
    }
  }
  await batch.commit();
}
