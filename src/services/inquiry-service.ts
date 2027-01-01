'use client';

import {
  collection,
  doc,
  getDocs,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/firebase';

export type InquiryStatus = 'new' | 'read' | 'replied' | 'archived';

export interface InquiryRecord {
  id: string;
  /** Which form produced this inquiry: 'contact' | 'partnership'. */
  type: string;
  /** Workflow state: 'new' | 'read' | 'replied' | 'archived'. */
  status: InquiryStatus;
  /** Whether the team notification email was sent for this submission. */
  notified?: boolean;
  notifiedAt?: unknown;
  notifyError?: string | null;
  email?: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  company?: string;
  focus?: string;
  website?: string;
  subject?: string;
  message?: string;
  targetEmail?: string;
  internalNotes?: string;
  linkedContactId?: string | null;
  repliedAt?: Date | null;
  updatedAt?: Date | null;
  createdAt: Date | null;
}

const INQUIRIES_COLLECTION = 'inquiries';

function parseDate(raw: any): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return raw;
  if (typeof raw.toDate === 'function') return raw.toDate();
  if (typeof raw === 'string') {
    const parsed = new Date(raw);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof raw.seconds === 'number') {
    return new Date(raw.seconds * 1000);
  }
  return null;
}

function normalizeStatus(raw: unknown): InquiryStatus {
  if (raw === 'new' || raw === 'read' || raw === 'replied' || raw === 'archived') {
    return raw;
  }
  return 'new';
}

function docToInquiry(snap: any): InquiryRecord {
  const data = snap.data() || {};
  return {
    id: snap.id,
    ...data,
    status: normalizeStatus(data.status),
    createdAt: parseDate(data.createdAt),
    repliedAt: parseDate(data.repliedAt),
    updatedAt: parseDate(data.updatedAt),
  } as InquiryRecord;
}

/**
 * Lists all inquiries (contact + partnership/mentor submissions) for the admin
 * Inquiries inbox. Sorted newest-first. Sorting happens client-side so a
 * single-collection query works no matter how createdAt was stored.
 */
export async function getInquiries(): Promise<InquiryRecord[]> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw new Error('Firestore is not initialized');
  }
  const snapshot = await getDocs(collection(db, INQUIRIES_COLLECTION));
  return snapshot.docs
    .map(docToInquiry)
    .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
}

/** Updates an inquiry's workflow status. */
export async function setInquiryStatus(inquiryId: string, status: InquiryStatus): Promise<void> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw new Error('Firestore is not initialized');
  }
  const now = new Date();
  const payload: Record<string, unknown> = { status, updatedAt: now };
  if (status === 'replied') {
    payload.repliedAt = now;
  }
  await updateDoc(doc(db, INQUIRIES_COLLECTION, inquiryId), payload);
}

/** Marks multiple unread inquiries as read in a single batch. */
export async function markInquiriesAsRead(inquiryIds: string[]): Promise<void> {
  if (inquiryIds.length === 0) return;
  const { db } = getFirebaseServices();
  if (!db) {
    throw new Error('Firestore is not initialized');
  }
  const now = new Date();
  const batch = writeBatch(db);
  for (const id of inquiryIds) {
    batch.update(doc(db, INQUIRIES_COLLECTION, id), { status: 'read', updatedAt: now });
  }
  await batch.commit();
}

/** Saves private internal follow-up notes on an inquiry. */
export async function updateInquiryNotes(inquiryId: string, internalNotes: string): Promise<void> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw new Error('Firestore is not initialized');
  }
  await updateDoc(doc(db, INQUIRIES_COLLECTION, inquiryId), {
    internalNotes: internalNotes.trim(),
    updatedAt: new Date(),
  });
}

/** Links an inquiry to a created Ogeemo Contact/Prospect record so it is not duplicated. */
export async function linkInquiryContact(inquiryId: string, contactId: string): Promise<void> {
  const { db } = getFirebaseServices();
  if (!db) {
    throw new Error('Firestore is not initialized');
  }
  await updateDoc(doc(db, INQUIRIES_COLLECTION, inquiryId), {
    linkedContactId: contactId,
    updatedAt: new Date(),
  });
}
