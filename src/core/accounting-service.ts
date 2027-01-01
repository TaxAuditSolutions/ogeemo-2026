
'use client';

import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  writeBatch,
  Timestamp,
  setDoc,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/firebase';
import { claimDocumentNumber } from '@/app/actions/numbering-actions';
import { withServerSession } from '@/lib/server-session';
import { formatBusinessDate } from '@/core/document-numbering';
import { format } from 'date-fns';
import { t2125ExpenseCategories, t2125IncomeCategories } from '@/data/standard-expense-categories';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError, type SecurityRuleContext } from '@/firebase/errors';
import { reconcileSourceRefs, sourceRefsFromLineItems, type EntryRef } from '@/lib/billing-eligibility';
import { addPayment, quoteConversionProblem, storedStatusFor, validatePaymentAmount } from '@/lib/invoice-status';
import { impliedTaxRate, splitPaymentTax } from '@/lib/payment-tax';
import { canMoveWorkOrder, workOrderConversionProblem } from '@/lib/work-orders';
import { applyLoanPayment, removeLoanPayment, validateLoanPayment, type LoanPayment } from '@/lib/loan-payments';
import { calculateDocumentTotals } from '@/lib/document-totals';
import { accountAfterReconcile } from '@/lib/reconcile-account';
import {
  hasEmployeeVisitConflict,
  resolveVisitStatusForWorkOrder,
  validateDirectWorkOrder,
  validateJobVisit,
} from '@/lib/work-order-visits';
import { addTask } from '@/services/project-service';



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

function toClientDate(value: any): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value?.toDate === 'function') return value.toDate();
  return undefined;
}

function toFirestoreDateValue(value: any): Date | null {
  if (value === null) return null;
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

async function getCurrentOrgId(): Promise<string> {
  const currentUser = getCurrentAuthContext();
  const tokenResult = await currentUser.getIdTokenResult();
  const claimedOrgId = tokenResult.claims.orgId;
  if (typeof claimedOrgId === 'string' && claimedOrgId.trim()) {
    return claimedOrgId;
  }

  const db = getDb();
  const userProfileRef = doc(db, 'users', currentUser.uid);
  const userProfileSnap = await getDoc(userProfileRef);
  const profileOrgId = userProfileSnap.data()?.orgId;
  if (typeof profileOrgId === 'string' && profileOrgId.trim()) {
    return profileOrgId;
  }

  throw new Error('Authenticated user is missing an orgId claim and profile orgId.');
}

// --- Base Interface ---
export interface BaseTransaction {
  id: string;
  date: string;
  company: string;
  description: string;
  totalAmount: number;
  quantity?: number;
  unitPrice?: number;
  preTaxAmount?: number;
  taxAmount?: number;
  taxRate?: number;
  taxType?: string; // Descriptive label like HST, GST
  explanation?: string;
  documentNumber?: string;
  documentUrl?: string;
  /** Set when the entry was posted from a scanned receipt (Receipt Processor). */
  receiptId?: string;
  receiptStoragePath?: string;
  /** Where the paper original is filed when no scan was kept. */
  paperReceiptLocation?: string;
  type: 'business' | 'personal';
  paymentMethod?: string;
  userId: string;
  isReconciled?: boolean;
  bankReferenceId?: string;
}

export interface IncomeTransaction extends BaseTransaction {
  incomeCategory: string;
  depositedTo: string; // This will store the InternalAccount ID or name
}

export interface ExpenseTransaction extends BaseTransaction {
  /** True for the payment of net sales tax to CRA; the income statement leaves it out (tax is not an expense). */
  isSalesTaxRemittance?: boolean;
  /** True for the payment of payroll deductions to CRA; the payroll run already expensed the gross pay. */
  isPayrollRemittance?: boolean;
  category: string;
  paidFrom?: string; // This will store the InternalAccount ID or name
}

export interface PayableBill {
  id: string;
  vendor: string;
  invoiceNumber?: string;
  dueDate: string;
  totalAmount: number;
  quantity?: number;
  unitPrice?: number;
  preTaxAmount?: number;
  taxAmount?: number;
  taxRate?: number;
  taxType?: string;
  category: string;
  description?: string;
  documentUrl?: string;
  receiptId?: string;
  receiptStoragePath?: string;
  userId: string;
}

export interface PettyCashTransaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: 'in' | 'out';
  contact: string;
  category: string;
  isPosted: boolean;
  userId: string;
}

export interface TaxType {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  name: string;
  rate: number;
  userId: string;
}

export interface InternalAccount {
  id: string;
  name: string;
  type: 'Bank' | 'Credit Card' | 'Cash' | 'Other';
  userId: string;
  // Registry Extensions
  bankName?: string;
  institutionNumber?: string;
  transitNumber?: string;
  accountNumber?: string;
  businessType?: "Business" | "Personal";
  /** What the account held on openingBalanceDate; cash on the balance sheet is this plus later deposits less payments. */
  openingBalance?: number;
  openingBalanceDate?: string;
}

// --- Invoice Interfaces & Functions ---
export interface InvoiceLineItem {
  id?: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  invoiceId: string;
  description: string;
  internalNotes?: string;
  categoryNumber?: string;
  quantity: number;
  price: number;
  totalAmount?: number;
  preTaxAmount?: number;
  taxAmount?: number;
  taxType?: string;
  taxRate?: number;
  itemType?: 'service' | 'product';
  serviceItemId?: string;
  // Link back to the billable record this line was created from (OG-070
  // duplicate-billing guard). Present only on time-log-derived lines.
  sourceEntryId?: string;
  sourceEntryType?: 'log' | 'event';
  userId: string;
}

export type QuoteStatus = 'requested' | 'draft' | 'sent' | 'approved' | 'declined' | 'invoiced' | 'in_progress' | 'completed' | 'paid';

export interface QuoteLineItem {
  id?: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  quoteId: string;
  description: string;
  internalNotes?: string;
  categoryNumber?: string;
  quantity: number;
  price: number;
  totalAmount?: number;
  preTaxAmount?: number;
  taxAmount?: number;
  taxType?: string;
  taxRate?: number;
  itemType?: 'service' | 'product';
  serviceItemId?: string;
  userId: string;
}

export interface Quote {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  quoteNumber: string;
  /** User-assigned reference (Custom ID) - free text, editable, carries forward to linked documents. */
  customId?: string;
  businessNumber?: string;
  companyName: string;
  contactId: string;
  supplierId?: string | null;
  totalAmount: number;
  quoteDate: Date;
  expirationDate: Date;
  status: QuoteStatus;
  notes: string;
  lineItemDetails?: string;
  shippingAddress?: InvoiceShippingAddress;
  workOrderNumber?: string;
  workOrderId?: string | null;
  taxType: string;
  userId: string;
}

export interface InvoiceShippingAddress {
  mode: 'client' | 'home' | 'custom';
  street?: string;
  city?: string;
  provinceState?: string;
  postalCode?: string;
  country?: string;
}

export interface Invoice {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  invoiceNumber: string;
  /** User-assigned reference (Custom ID) - carries forward from the source quote; editable. */
  customId?: string;
  /** Latest payment receipt number (REC-...), stamped when a payment posts. */
  lastReceiptNumber?: string;
  businessNumber?: string;
  companyName: string;
  contactId: string;
  supplierId?: string | null;
  originalAmount: number;
  amountPaid: number;
  dueDate: Date;
  invoiceDate: Date;
  status: 'draft' | 'outstanding' | 'paid' | 'partially_paid' | 'overdue';
  notes: string;
  lineItemDetails?: string;
  shippingAddress?: InvoiceShippingAddress;
  /** Tracking links - which documents this invoice was converted from (Quote -> Receipt tracking). */
  sourceQuoteId?: string | null;
  sourceQuoteNumber?: string | null;
  sourceWorkOrderId?: string | null;
  sourceWorkOrderNumber?: string | null;
  taxType: string;
  userId: string;
}

export interface ServiceItem {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  description: string;
  price: number;
  taxType?: string;
  taxRate?: number;
  itemType?: 'service' | 'product';
  userId: string;
}

// --- Work Order Interfaces ---
export type WorkOrderStatus = 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export type JobVisitStatus = 'scheduled' | 'dispatched' | 'in_progress' | 'completed' | 'cancelled';

export interface JobVisit {
  id: string;
  orgId: string;
  workOrderId: string;
  contactId: string;
  locationId?: string | null;
  locationName?: string | null;
  title: string;
  notes?: string;
  accessNotes?: string;
  status: JobVisitStatus;
  scheduledStart: Date;
  scheduledEnd: Date;
  arrivedAt?: Date | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
  departedAt?: Date | null;
  assignedEmployeeIds: string[];
  crewId?: string | null;
  calendarEventId?: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
}

export interface WorkOrderLineItem {
  id?: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  workOrderId: string;
  description: string;
  internalNotes?: string;
  categoryNumber?: string;
  quantity: number;
  price: number;
  totalAmount?: number;
  preTaxAmount?: number;
  taxAmount?: number;
  taxType?: string;
  taxRate?: number;
  itemType?: 'service' | 'product';
  serviceItemId?: string;
  userId: string;
}

export interface WorkOrder {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  workOrderNumber: string;
  title?: string | null;
  workType?: 'client' | 'internal';
  projectId?: string | null;
  quoteId?: string | null;
  /** Source quote reference - stamped at conversion so it survives quote deletion. */
  sourceQuoteNumber?: string | null;
  /** Custom ID carried forward from the source quote. */
  customId?: string;
  businessNumber?: string;
  companyName: string;
  contactId: string;
  supplierId?: string | null;
  totalAmount: number;
  status: WorkOrderStatus;
  accessNotes?: string;
  scheduledDate?: Date | null;
  /** Exact window for the primary/next visit. Legacy scheduledDate remains supported. */
  scheduledStart?: Date | null;
  scheduledEnd?: Date | null;
  completedDate?: Date | null;
  /** The invoice made from this work order; set once, so it cannot be invoiced twice. */
  invoiceId?: string | null;
  invoiceNumber?: string | null;
  assignedWorkerId?: string | null;
  assignedWorkerName?: string;
  /** Complete employee and crew assignment model. Legacy assignedWorker fields remain supported. */
  assignedEmployeeIds?: string[];
  crewId?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  arrivedAt?: Date | null;
  startedAt?: Date | null;
  departedAt?: Date | null;
  notes: string;
  lineItemDetails?: string;
  taxType: string;
  userId: string;
}

const INVOICES_COLLECTION = 'invoices';
const LINE_ITEMS_COLLECTION = 'invoiceLineItems';
const QUOTES_COLLECTION = 'quotes';
const QUOTE_LINE_ITEMS_COLLECTION = 'quoteLineItems';
const INCOME_COLLECTION = 'incomeTransactions';
const EXPENSE_COLLECTION = 'expenseTransactions';
const PAYABLES_COLLECTION = 'payableBills';
const ASSETS_COLLECTION = 'assets';
const EQUITY_COLLECTION = 'equityTransactions';
const LOANS_COLLECTION = 'loans';
const COMPANIES_COLLECTION = 'companies';
const INCOME_CATEGORIES_COLLECTION = 'incomeCategories';
const EXPENSE_CATEGORIES_COLLECTION = 'expenseCategories';
const SERVICE_ITEMS_COLLECTION = 'serviceItems';
const TAX_TYPES_COLLECTION = 'taxTypes';
const REMITTANCES_COLLECTION = 'payrollRemittances';
const INTERNAL_ACCOUNT_COLLECTION = 'internalAccounts';
const PETTY_CASH_COLLECTION = 'pettyCashTransactions';
const WORK_ORDERS_COLLECTION = 'workOrders';
const WORK_ORDER_LINE_ITEMS_COLLECTION = 'workOrderLineItems';
const JOB_VISITS_COLLECTION = 'jobVisits';

const docToInvoice = (doc: any): Invoice => {
  const data = doc.data();
  if (!data) throw new Error("Document data is missing.");
  return {
    id: doc.id,
    orgId: data.orgId,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    invoiceNumber: data.invoiceNumber,
    lastReceiptNumber: data.lastReceiptNumber,
    businessNumber: data.businessNumber,
    companyName: data.companyName,
    contactId: data.contactId,
    supplierId: data.supplierId || null,
    originalAmount: data.originalAmount,
    amountPaid: data.amountPaid || 0,
    dueDate: toClientDate(data.dueDate) || new Date(),
    invoiceDate: toClientDate(data.invoiceDate) || new Date(),
    status: data.status,
    notes: data.notes,
    taxType: data.taxType,
    userId: data.userId,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
    shippingAddress: data.shippingAddress || null,
    sourceQuoteId: data.sourceQuoteId || null,
    sourceQuoteNumber: data.sourceQuoteNumber || null,
    customId: data.customId || '',
    sourceWorkOrderId: data.sourceWorkOrderId || null,
    sourceWorkOrderNumber: data.sourceWorkOrderNumber || null,
  } as Invoice;
};

const docToLineItem = (doc: any): InvoiceLineItem => {
  const data = doc.data();
  return {
    id: doc.id,
    orgId: data.orgId,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
    invoiceId: data.invoiceId,
    description: data.description,
    internalNotes: data.internalNotes || '',
    categoryNumber: data.categoryNumber || '',
    quantity: data.quantity,
    price: data.price,
    totalAmount: data.totalAmount,
    preTaxAmount: data.preTaxAmount,
    taxAmount: data.taxAmount,
    taxType: data.taxType || '',
    taxRate: data.taxRate || 0,
    itemType: data.itemType,
    serviceItemId: data.serviceItemId,
    userId: data.userId,
  } as InvoiceLineItem;
};

const docToQuoteLineItem = (doc: any): QuoteLineItem => {
  const data = doc.data();
  return {
    id: doc.id,
    orgId: data.orgId,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
    quoteId: data.quoteId,
    description: data.description,
    internalNotes: data.internalNotes || '',
    categoryNumber: data.categoryNumber || '',
    quantity: data.quantity,
    price: data.price,
    totalAmount: data.totalAmount,
    preTaxAmount: data.preTaxAmount,
    taxAmount: data.taxAmount,
    taxType: data.taxType || '',
    taxRate: data.taxRate || 0,
    itemType: data.itemType,
    serviceItemId: data.serviceItemId,
    userId: data.userId,
  } as QuoteLineItem;
};

const docToQuote = (doc: any): Quote => {
  const data = doc.data();
  if (!data) throw new Error("Document data is missing.");
  return {
    id: doc.id,
    orgId: data.orgId,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    quoteNumber: data.quoteNumber,
    customId: data.customId || '',
    businessNumber: data.businessNumber,
    companyName: data.companyName,
    contactId: data.contactId,
    supplierId: data.supplierId || null,
    totalAmount: data.totalAmount,
    quoteDate: toClientDate(data.quoteDate) || new Date(),
    expirationDate: toClientDate(data.expirationDate) || new Date(),
    status: data.status,
    notes: data.notes,
    taxType: data.taxType,
    workOrderNumber: data.workOrderNumber,
    title: data.title || '',
    workOrderId: data.workOrderId || null,
    userId: data.userId,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
    shippingAddress: data.shippingAddress || null,
  } as Quote;
};

const docToServiceItem = (doc: any): ServiceItem => {
  const data = doc.data();
  return {
    id: doc.id,
    ...data,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
  } as ServiceItem;
};

export async function getInvoices(
  _userId: string,
  opts: { includeDrafts?: boolean } = {}
): Promise<Invoice[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, INVOICES_COLLECTION), where('orgId', '==', orgId));
  try {
    const snapshot = await getDocs(q);
    const invoices = snapshot.docs.map(docToInvoice);
    const visible = invoices.filter(function (inv) { return opts.includeDrafts || inv.status !== 'draft'; });
    return visible.sort(function (a, b) { return (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0); });
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: INVOICES_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function getInvoiceById(
  invoiceId: string,
  opts: { quiet?: boolean } = {}
): Promise<Invoice | null> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(db, INVOICES_COLLECTION, invoiceId);
  try {
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const invoice = docToInvoice(docSnap);
      return invoice.orgId === orgId ? invoice : null;
    }
    return null;
  } catch (error: any) {
    // quiet: the caller owns the failure (the edit-load path clears its stale
    // pointer and shows a friendly toast) - skip the dev-overlay event.
    if (error.code === 'permission-denied' && !opts.quiet) {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'get',
      }));
    }
    throw error;
  }
}

export async function getLineItemsForInvoice(_userId: string, invoiceId: string): Promise<InvoiceLineItem[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(
    collection(db, LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where("invoiceId", "==", invoiceId)
  );
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToLineItem);
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: LINE_ITEMS_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function getQuoteLineItemsForQuote(_userId: string, quoteId: string): Promise<QuoteLineItem[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(
    collection(db, QUOTE_LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where("quoteId", "==", quoteId)
  );
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToQuoteLineItem);
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: QUOTE_LINE_ITEMS_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function getQuotes(_userId: string): Promise<Quote[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, QUOTES_COLLECTION), where('orgId', '==', orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToQuote).sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: QUOTES_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function getQuoteById(
  quoteId: string,
  opts: { quiet?: boolean } = {}
): Promise<Quote | null> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(db, QUOTES_COLLECTION, quoteId);
  try {
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const quote = docToQuote(docSnap);
      return quote.orgId === orgId ? quote : null;
    }
    return null;
  } catch (error: any) {
    // quiet: caller handles the failure itself (see getInvoiceById).
    if (error.code === 'permission-denied' && !opts.quiet) {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'get',
      }));
    }
    throw error;
  }
}

export async function addQuoteWithLineItems(
  quoteData: Omit<Quote, 'id' | 'createdAt'>,
  lineItems: Omit<QuoteLineItem, 'quoteId' | 'id' | 'userId'>[]
): Promise<Quote> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const batch = writeBatch(db);

  const quoteRef = doc(collection(db, QUOTES_COLLECTION));
  const quotePayload = {
    ...quoteData,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: new Date(),
    updatedAt: new Date(),
    quoteDate: toFirestoreDateValue(quoteData.quoteDate),
    expirationDate: toFirestoreDateValue(quoteData.expirationDate),
  };
  batch.set(quoteRef, quotePayload);

  lineItems.forEach(item => {
    const itemRef = doc(collection(db, QUOTE_LINE_ITEMS_COLLECTION));
    batch.set(itemRef, {
      ...item,
      quoteId: quoteRef.id,
      userId: quoteData.userId,
      orgId,
      createdBy: currentUser.uid,
      updatedBy: currentUser.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: { quoteData, lineItems },
      }));
    }
    throw error;
  });

  return docToQuote({ id: quoteRef.id, data: () => quotePayload });
}

export async function updateQuoteWithLineItems(
  quoteId: string,
  quoteData: Partial<Omit<Quote, 'id' | 'userId'>>,
  lineItems: Omit<QuoteLineItem, 'id' | 'quoteId' | 'userId'>[],
  userId: string
): Promise<void> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();

  const quoteRef = doc(db, QUOTES_COLLECTION, quoteId);
  const quoteSnap = await getDoc(quoteRef);
  if (!quoteSnap.exists() || quoteSnap.data().orgId !== orgId) return;

  const existingItemsQuery = query(
    collection(db, QUOTE_LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where('quoteId', '==', quoteId)
  );
  const existingItemsSnapshot = await getDocs(existingItemsQuery);

  const batch = writeBatch(db);

  batch.update(quoteRef, {
    ...quoteData,
    orgId,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
    quoteDate: 'quoteDate' in quoteData ? toFirestoreDateValue((quoteData as any).quoteDate) : quoteSnap.data().quoteDate,
    expirationDate: 'expirationDate' in quoteData ? toFirestoreDateValue((quoteData as any).expirationDate) : quoteSnap.data().expirationDate,
  });

  existingItemsSnapshot.forEach(doc => {
    batch.delete(doc.ref);
  });

  lineItems.forEach(item => {
    const itemRef = doc(collection(db, QUOTE_LINE_ITEMS_COLLECTION));
    batch.set(itemRef, {
      ...item,
      quoteId,
      userId,
      orgId,
      createdBy: currentUser.uid,
      updatedBy: currentUser.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: { quoteData, lineItems },
      }));
    }
    throw error;
  });
}

export async function updateQuoteStatus(quoteId: string, status: QuoteStatus, userId: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const quoteRef = doc(db, QUOTES_COLLECTION, quoteId);
  const quoteSnap = await getDoc(quoteRef);
  if (!quoteSnap.exists() || quoteSnap.data().orgId !== orgId) return;

  await updateDoc(quoteRef, {
    status,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  });
}

export async function deleteQuote(userId: string, quoteId: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();

  const quoteRef = doc(db, QUOTES_COLLECTION, quoteId);
  const quoteSnap = await getDoc(quoteRef);
  if (!quoteSnap.exists() || quoteSnap.data().orgId !== orgId) return;

  const lineItemsQuery = query(
    collection(db, QUOTE_LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where('quoteId', '==', quoteId)
  );
  const lineItemsSnapshot = await getDocs(lineItemsQuery);

  const batch = writeBatch(db);
  batch.delete(quoteRef);
  lineItemsSnapshot.forEach(doc => batch.delete(doc.ref));

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'delete',
      }));
    }
    throw error;
  });
}

/**
 * Claims the next save-time number from the numbering service
 * ({PREFIX}-{YYYYMMDD}-{seq}, Settings > Document Numbering).
 * fallbackPrefix: legacy timestamp fallback so a numbering-service outage never
 * blocks a save; null means the caller should omit the number entirely.
 */
async function claimNextNumber(
  type: 'INV' | 'QTE' | 'REC' | 'WO',
  fallbackPrefix: string | null
): Promise<string | null> {
  try {
    return await withServerSession(() => claimDocumentNumber(type, { businessDate: formatBusinessDate() }));
  } catch (error) {
    if (fallbackPrefix === null) {
      console.error(`[Numbering] Could not claim a ${type} number; omitting it:`, error);
      return null;
    }
    console.error(`[Numbering] Could not claim a ${type} number; using legacy fallback:`, error);
    return `${fallbackPrefix}-${Date.now().toString().slice(-6)}`;
  }
}

export async function convertQuoteToInvoice(quoteId: string, userId: string): Promise<Invoice> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();

  const quote = await getQuoteById(quoteId);
  if (!quote) throw new Error('Quote not found.');
  // Checked before a number is claimed, so a refused conversion never uses up an invoice number.
  const invoiceProblem = quoteConversionProblem(quote.status, 'invoice');
  if (invoiceProblem) throw new Error(invoiceProblem);

  const lineItems = await getQuoteLineItemsForQuote(userId, quoteId);
  const quoteRef = doc(db, QUOTES_COLLECTION, quoteId);

  const invoiceNumber = (await claimNextNumber('INV', 'INV')) as string;
  const now = new Date();
  const dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + 14);

  const invoiceData: any = {
    invoiceNumber,
    businessNumber: quote.businessNumber,
    companyName: quote.companyName,
    contactId: quote.contactId,
    supplierId: quote.supplierId,
    originalAmount: quote.totalAmount,
    amountPaid: 0,
    dueDate,
    invoiceDate: now,
    status: 'outstanding' as const,
    notes: quote.notes || `Converted from quote ${quote.quoteNumber}`,
    sourceQuoteId: quote.id,
    sourceQuoteNumber: quote.quoteNumber,
    ...(quote.workOrderId ? { sourceWorkOrderId: quote.workOrderId } : {}),
    ...(quote.workOrderNumber ? { sourceWorkOrderNumber: quote.workOrderNumber } : {}),
    customId: quote.customId,
    lineItemDetails: quote.lineItemDetails,
    taxType: quote.taxType,
    userId,
  };
  Object.keys(invoiceData).forEach(key => invoiceData[key] === undefined && delete invoiceData[key]);

  const invoiceLineItems = lineItems.map(item => {
    const payload: any = {
      description: item.description,
      internalNotes: item.internalNotes,
      categoryNumber: item.categoryNumber,
      quantity: item.quantity,
      price: item.price,
      totalAmount: item.totalAmount,
      preTaxAmount: item.preTaxAmount,
      taxAmount: item.taxAmount,
      taxType: item.taxType,
      taxRate: item.taxRate,
      itemType: item.itemType,
      serviceItemId: item.serviceItemId,
    };
    Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);
    return payload;
  });

  const invoice = await addInvoiceWithLineItems(invoiceData as any, invoiceLineItems);
  await updateDoc(quoteRef, {
    status: 'invoiced',
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  });
  if (quote.workOrderId) {
    const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, quote.workOrderId);
    const workOrderSnap = await getDoc(workOrderRef);
    if (workOrderSnap.exists() && workOrderSnap.data().orgId === orgId) {
      await updateDoc(workOrderRef, {
        status: 'completed',
        completedDate: workOrderSnap.data().completedDate || now,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        updatedBy: currentUser.uid,
        updatedAt: now,
      });
    }
  }
  return invoice;
}


/**
 * OG-070 duplicate-billing guard: stamps (or unstamps, with invoiceId=null)
 * billedInvoiceId/billedAt onto the source billable records. Refs point at
 * the timeLogs or tasks collection depending on sourceEntryType.
 */
function sourceEntryDoc(db: ReturnType<typeof getDb>, ref: EntryRef) {
  const collectionName = ref.source === 'log' ? 'timeLogs' : 'tasks';
  return doc(db, collectionName, ref.id);
}

function stampSourceEntries(
  batch: ReturnType<typeof writeBatch>,
  refs: EntryRef[],
  invoiceId: string | null,
  orgId: string,
  uid: string
): void {
  refs.forEach((ref) => {
    batch.set(
      sourceEntryDoc(getDb(), ref),
      {
        billedInvoiceId: invoiceId,
        billedAt: invoiceId ? new Date() : null,
        orgId,
        updatedBy: uid,
        updatedAt: new Date(),
      },
      { merge: true }
    );
  });
}

/**
 * Clears billing stamps only on entries currently stamped with THIS invoice,
 * so deleting/editing one invoice can never clobber a stamp owned by another
 * (possible with data that predates the duplicate-billing guard).
 */
async function unstampOwnEntries(
  batch: ReturnType<typeof writeBatch>,
  refs: EntryRef[],
  invoiceId: string,
  orgId: string,
  uid: string
): Promise<void> {
  const db = getDb();
  const snapshots = await Promise.all(refs.map((ref) => getDoc(sourceEntryDoc(db, ref))));
  const owned = refs.filter((ref, i) => snapshots[i].exists() && snapshots[i].data()?.billedInvoiceId === invoiceId);
  stampSourceEntries(batch, owned, null, orgId, uid);
}

export async function addInvoiceWithLineItems(
  invoiceData: Omit<Invoice, 'id' | 'createdAt'>,
  lineItems: Omit<InvoiceLineItem, 'invoiceId' | 'id' | 'userId'>[]
): Promise<Invoice> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const batch = writeBatch(db);

  const invoiceRef = doc(collection(db, INVOICES_COLLECTION));
  const invoicePayload = {
    ...invoiceData,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: new Date(),
    updatedAt: new Date(),
    invoiceDate: toFirestoreDateValue(invoiceData.invoiceDate),
    dueDate: toFirestoreDateValue(invoiceData.dueDate),
  };
  batch.set(invoiceRef, invoicePayload);

  lineItems.forEach(item => {
    const itemRef = doc(collection(db, LINE_ITEMS_COLLECTION));
    batch.set(itemRef, {
      ...item,
      invoiceId: invoiceRef.id,
      userId: invoiceData.userId,
      orgId,
      createdBy: currentUser.uid,
      updatedBy: currentUser.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  // OG-070: stamp the source billable records so they can't be offered for
  // billing again (billedInvoiceId is the duplicate-billing guard).
  stampSourceEntries(batch, sourceRefsFromLineItems(lineItems), invoiceRef.id, orgId, currentUser.uid);

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: { invoiceData, lineItems },
      }));
    }
    throw error;
  });

  return docToInvoice({ id: invoiceRef.id, data: () => invoicePayload });
}

export async function updateInvoiceWithLineItems(
  invoiceId: string,
  invoiceData: Partial<Omit<Invoice, 'id' | 'userId'>>,
  lineItems: Omit<InvoiceLineItem, 'id' | 'invoiceId' | 'userId'>[],
  userId: string
): Promise<void> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();

  const invoiceRef = doc(db, INVOICES_COLLECTION, invoiceId);
  const invoiceSnap = await getDoc(invoiceRef);
  if (!invoiceSnap.exists() || invoiceSnap.data().orgId !== orgId) return;

  // 1. Clear existing items
  const existingItemsQuery = query(
    collection(db, LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where("invoiceId", "==", invoiceId)
  );
  const existingItemsSnapshot = await getDocs(existingItemsQuery);

  const batch = writeBatch(db);

  // 2. Update invoice metadata
  batch.update(invoiceRef, {
    ...invoiceData,
    orgId,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
    invoiceDate: 'invoiceDate' in invoiceData ? toFirestoreDateValue((invoiceData as any).invoiceDate) : invoiceSnap.data().invoiceDate,
    dueDate: 'dueDate' in invoiceData ? toFirestoreDateValue((invoiceData as any).dueDate) : invoiceSnap.data().dueDate,
  });

  // 3. Delete old items
  existingItemsSnapshot.forEach(doc => {
    batch.delete(doc.ref);
  });

  // 4. Set new items
  lineItems.forEach(item => {
    const itemRef = doc(collection(db, LINE_ITEMS_COLLECTION));
    batch.set(itemRef, {
      ...item,
      invoiceId,
      userId,
      orgId,
      createdBy: currentUser.uid,
      updatedBy: currentUser.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  // OG-070: reconcile billing stamps against the OLD line items - entries
  // removed from the invoice become billable again; newly added ones are
  // stamped so no other invoice can offer them.
  const oldRefs = sourceRefsFromLineItems(
    existingItemsSnapshot.docs.map((d) => d.data() as { sourceEntryId?: string; sourceEntryType?: 'log' | 'event' })
  );
  const newRefs = sourceRefsFromLineItems(lineItems);
  const { toStamp, toUnstamp } = reconcileSourceRefs(oldRefs, newRefs);
  stampSourceEntries(batch, toStamp, invoiceId, orgId, currentUser.uid);
  await unstampOwnEntries(batch, toUnstamp, invoiceId, orgId, currentUser.uid);

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: { invoiceData, lineItems },
      }));
    }
    throw error;
  });
}


export async function deleteInvoice(userId: string, invoiceId: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();

  const invoiceRef = doc(db, INVOICES_COLLECTION, invoiceId);
  const invoiceSnap = await getDoc(invoiceRef);
  if (!invoiceSnap.exists() || invoiceSnap.data().orgId !== orgId) return;

  // Find line items first to delete them in batch
  const lineItemsQuery = query(
    collection(db, LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where("invoiceId", "==", invoiceId)
  );
  const lineItemsSnapshot = await getDocs(lineItemsQuery);

  const batch = writeBatch(db);

  batch.delete(invoiceRef);

  lineItemsSnapshot.forEach(doc => {
    batch.delete(doc.ref);
  });

  // OG-070: entries billed by this invoice become billable again when the
  // invoice is deleted (only stamps owned by this invoice are cleared).
  const billedRefs = sourceRefsFromLineItems(
    lineItemsSnapshot.docs.map((d) => d.data() as { sourceEntryId?: string; sourceEntryType?: 'log' | 'event' })
  );
  await unstampOwnEntries(batch, billedRefs, invoiceId, orgId, userId);

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'delete',
      }));
    }
    throw error;
  });
}

export async function postInvoicePayment(userId: string, invoiceId: string, amount: number, date: string, depositAccount: string): Promise<string | null> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const invoiceRef = doc(db, INVOICES_COLLECTION, invoiceId);
  const invoiceSnap = await getDoc(invoiceRef);

  if (!invoiceSnap.exists()) throw new Error("Invoice not found.");
  if (invoiceSnap.data().orgId !== orgId) throw new Error('Invoice not found for current organization.');

  const invoiceData = docToInvoice(invoiceSnap);
  // Refused before a receipt number is claimed: no overpayments, no zero or negative payments.
  const paymentProblem = validatePaymentAmount(amount, invoiceData.originalAmount, invoiceData.amountPaid || 0);
  if (paymentProblem) throw new Error(paymentProblem);
  const newAmountPaid = addPayment(invoiceData.amountPaid || 0, amount);
  // The income entry carries this payment's share of the invoice's sales tax, so Sales Tax
  // Collected is right and the Income Statement can leave the tax out (see lib/payment-tax).
  const paymentTax = splitPaymentTax(
    calculateDocumentTotals(await getLineItemsForInvoice(userId, invoiceId)).tax,
    invoiceData.originalAmount,
    invoiceData.amountPaid || 0,
    amount
  );
  const receiptNumber = await claimNextNumber('REC', null);

  const batch = writeBatch(db);

  batch.update(invoiceRef, {
    amountPaid: newAmountPaid,
    status: storedStatusFor(invoiceData.originalAmount, newAmountPaid),
    ...(receiptNumber ? { lastReceiptNumber: receiptNumber } : {}),
  });

  const incomeRef = doc(collection(db, INCOME_COLLECTION));
  const primaryIncomeLine = t2125IncomeCategories.find(c => c.key === 'sales')?.line;

  const incomeData = {
    userId,
    orgId,
    date,
    company: invoiceData.companyName,
    description: `Payment for Invoice #${invoiceData.invoiceNumber ?? ''}`,
    totalAmount: amount,
    preTaxAmount: paymentTax.preTaxAmount,
    taxAmount: paymentTax.taxAmount,
    taxRate: impliedTaxRate(paymentTax.preTaxAmount, paymentTax.taxAmount),
    incomeCategory: primaryIncomeLine || 'Part 3A',
    depositedTo: depositAccount,
    type: 'business',
    documentNumber: invoiceData.invoiceNumber ?? "",
    ...(receiptNumber ? { receiptNumber } : {}),
    paymentMethod: 'Bank Transfer'
  };
  batch.set(incomeRef, incomeData);

  // Awaited and re-thrown: a payment that did not save must not be reported as posted.
  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: incomeData,
      }));
    }
    throw error;
  });

  return receiptNumber;
}

// --- Reconciliation Orchestration ---

/**
 * Permanently links a ledger entry to a bank transaction.
 */
export async function reconcileLedgerEntry(entryId: string, type: 'income' | 'expense', bankReferenceId: string, statementAccount?: string): Promise<void> {
  const db = getDb();
  const collectionName = type === 'income' ? INCOME_COLLECTION : EXPENSE_COLLECTION;
  const docRef = doc(db, collectionName, entryId);

  const update: Record<string, unknown> = { isReconciled: true, bankReferenceId };
  // The statement proves which account the money moved through. An entry that named no particular
  // account is assigned to it, so the balance sheet can place the cash; one already tied to an
  // account keeps it.
  if (statementAccount) {
    const snap = await getDoc(docRef);
    if (!snap.exists()) throw new Error('The ledger entry for this bank transaction could not be found. It may have been deleted.');
    const field = type === 'income' ? 'depositedTo' : 'paidFrom';
    update[field] = accountAfterReconcile(snap.data()[field], statementAccount);
  }

  await updateDoc(docRef, update).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: update,
      }));
    }
    throw error;
  });
}

/**
 * High-fidelity sync: Posts a payment for an invoice AND reconciles it in one step.
 */
export async function reconcileInvoicePayment(userId: string, invoiceId: string, amount: number, date: string, bankReferenceId: string, account: string): Promise<string | null> {
  const db = getDb();
  const invoiceRef = doc(db, INVOICES_COLLECTION, invoiceId);
  const invoiceSnap = await getDoc(invoiceRef);
  // A missing invoice is an error, not a silent skip: the bank row must not be marked reconciled for nothing.
  if (!invoiceSnap.exists()) throw new Error('The invoice for this bank transaction could not be found. It may have been deleted.');

  const data = invoiceSnap.data();
  const paymentProblem = validatePaymentAmount(amount, data.originalAmount, data.amountPaid || 0);
  if (paymentProblem) throw new Error(paymentProblem);
  const newPaid = addPayment(data.amountPaid || 0, amount);
  const paymentTax = splitPaymentTax(
    calculateDocumentTotals(await getLineItemsForInvoice(userId, invoiceId)).tax,
    data.originalAmount,
    data.amountPaid || 0,
    amount
  );
  const receiptNumber = await claimNextNumber('REC', null);

  const batch = writeBatch(db);
  batch.update(invoiceRef, {
    amountPaid: newPaid,
    status: storedStatusFor(data.originalAmount, newPaid),
    ...(receiptNumber ? { lastReceiptNumber: receiptNumber } : {}),
  });

  const incomeRef = doc(collection(db, INCOME_COLLECTION));
  const primaryIncomeLine = t2125IncomeCategories.find(c => c.key === 'sales')?.line;
  const orgId = await getCurrentOrgId();
  batch.set(incomeRef, {
    userId,
    orgId,
    date,
    company: data.companyName,
    description: `Reconciled payment for Invoice #${data.invoiceNumber}`,
    totalAmount: amount,
    preTaxAmount: paymentTax.preTaxAmount,
    taxAmount: paymentTax.taxAmount,
    taxRate: impliedTaxRate(paymentTax.preTaxAmount, paymentTax.taxAmount),
    incomeCategory: primaryIncomeLine || 'Part 3A',
    depositedTo: account,
    type: 'business',
    isReconciled: true,
    bankReferenceId: bankReferenceId,
    ...(receiptNumber ? { receiptNumber } : {}),
    paymentMethod: 'Bank Transfer'
  });

  await batch.commit();
  return receiptNumber;
}

/**
 * High-fidelity sync: Posts a payment for a bill AND reconciles it in one step.
 */
export async function reconcileBillPayment(userId: string, billId: string, date: string, bankReferenceId: string, account: string): Promise<void> {
  const db = getDb();
  const billRef = doc(db, PAYABLES_COLLECTION, billId);
  const billSnap = await getDoc(billRef);
  if (!billSnap.exists()) throw new Error('The bill for this bank transaction could not be found. It may already have been paid or deleted.');

  const data = billSnap.data();
  const batch = writeBatch(db);

  const expenseRef = doc(collection(db, EXPENSE_COLLECTION));
  const orgId = await getCurrentOrgId();
  batch.set(expenseRef, {
    userId,
    orgId,
    date,
    company: data.vendor,
    description: `Reconciled payment for Bill #${data.invoiceNumber || 'N/A'}`,
    totalAmount: data.totalAmount,
    // Keep the bill's net and tax so the input tax credit is not lost when it is paid through the bank.
    preTaxAmount: data.preTaxAmount ?? data.totalAmount,
    taxAmount: data.taxAmount ?? 0,
    taxRate: data.taxRate ?? 0,
    category: data.category,
    paidFrom: account,
    type: 'business',
    isReconciled: true,
    bankReferenceId: bankReferenceId,
    paymentMethod: 'Bank Transfer',
    ...(data.invoiceNumber ? { documentNumber: data.invoiceNumber } : {}),
    ...(data.receiptId ? { receiptId: data.receiptId } : {}),
    ...(data.receiptStoragePath ? { receiptStoragePath: data.receiptStoragePath } : {}),
  });

  batch.delete(billRef);
  await batch.commit();
}

// --- Income ---
const docToIncome = (doc: any): IncomeTransaction => ({ id: doc.id, ...doc.data() } as IncomeTransaction);

export async function getIncomeTransactions(userId: string): Promise<IncomeTransaction[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, INCOME_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToIncome).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: INCOME_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addIncomeTransaction(data: Omit<IncomeTransaction, 'id'>): Promise<IncomeTransaction> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(collection(db, INCOME_COLLECTION));
  const dataToSave = { ...data, orgId };
  const newTransaction = { id: docRef.id, ...dataToSave };

  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });

  return newTransaction;
}

// The writes below are awaited and their errors re-thrown, so a save or delete that did
// not happen is never reported to the user as done.
export async function updateIncomeTransaction(id: string, data: Partial<Omit<IncomeTransaction, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, INCOME_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

export async function deleteIncomeTransaction(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, INCOME_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}

export async function deleteIncomeTransactions(ids: string[]): Promise<void> {
  const db = getDb();
  const batch = writeBatch(db);
  ids.forEach(id => batch.delete(doc(db, INCOME_COLLECTION, id)));
  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'delete',
      }));
    }
    throw error;
  });
}


// --- Expense ---
const docToExpense = (doc: any): ExpenseTransaction => ({ id: doc.id, ...doc.data() } as ExpenseTransaction);

export async function getExpenseTransactions(userId: string): Promise<ExpenseTransaction[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, EXPENSE_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToExpense).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: EXPENSE_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addExpenseTransaction(data: Omit<ExpenseTransaction, 'id'>): Promise<ExpenseTransaction> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(collection(db, EXPENSE_COLLECTION));
  const dataToSave = { ...data, orgId };
  const newTransaction = { id: docRef.id, ...dataToSave };

  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });

  return newTransaction;
}

export async function updateExpenseTransaction(id: string, data: Partial<Omit<ExpenseTransaction, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, EXPENSE_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

export async function deleteExpenseTransaction(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, EXPENSE_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}

export async function deleteExpenseTransactions(ids: string[]): Promise<void> {
  const db = getDb();
  const batch = writeBatch(db);
  ids.forEach(id => batch.delete(doc(db, EXPENSE_COLLECTION, id)));
  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'delete',
      }));
    }
    throw error;
  });
}

// --- Accounts Payable ---
const docToPayableBill = (doc: any): PayableBill => {
  const data = doc.data();
  return { id: doc.id, ...data, totalAmount: data.totalAmount ?? 0 } as PayableBill;
};

export async function getPayableBills(userId: string): Promise<PayableBill[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, PAYABLES_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToPayableBill).sort((a, b) => new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime());
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: PAYABLES_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addPayableBill(data: Omit<PayableBill, 'id'>): Promise<PayableBill> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(collection(db, PAYABLES_COLLECTION));
  const dataToSave = { ...data, orgId };
  const newBill = { id: docRef.id, ...dataToSave };

  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });

  return newBill;
}

export async function updatePayableBill(id: string, data: Partial<Omit<PayableBill, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, PAYABLES_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

export async function deletePayableBill(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, PAYABLES_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}

export async function postBillPayment(userId: string, billId: string, paymentDate: string, paymentMethod: string): Promise<void> {
  const db = getDb();
  const billRef = doc(db, PAYABLES_COLLECTION, billId);
  const billSnap = await getDoc(billRef);

  if (!billSnap.exists()) throw new Error("Bill not found.");

  const billData = docToPayableBill(billSnap);
  const batch = writeBatch(db);

  const orgId = await getCurrentOrgId();
  const expenseRef = doc(collection(db, EXPENSE_COLLECTION));
  const expenseData = {
    userId,
    orgId,
    date: paymentDate,
    company: billData.vendor,
    description: `Payment for Bill #${billData.invoiceNumber ?? ''}: ${billData.description || ''}`,
    totalAmount: billData.totalAmount,
    preTaxAmount: billData.preTaxAmount ?? billData.totalAmount,
    taxAmount: billData.taxAmount ?? 0,
    taxRate: billData.taxRate ?? 0,
    category: billData.category,
    type: 'business',
    documentNumber: billData.invoiceNumber ?? "",
    documentUrl: billData.documentUrl ?? "",
    // Keep the link to the stored scan when a receipt-based bill is paid.
    ...(billData.receiptId ? { receiptId: billData.receiptId } : {}),
    ...(billData.receiptStoragePath ? { receiptStoragePath: billData.receiptStoragePath } : {}),
    paymentMethod: paymentMethod
  };
  batch.set(expenseRef, expenseData);
  batch.delete(billRef);

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: expenseData,
      }));
    }
    throw error;
  });
}

// --- Petty Cash ---
const docToPettyCash = (doc: any): PettyCashTransaction => ({ id: doc.id, ...doc.data() } as PettyCashTransaction);

export async function getPettyCashTransactions(userId: string): Promise<PettyCashTransaction[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, PETTY_CASH_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToPettyCash).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: PETTY_CASH_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addPettyCashTransaction(data: Omit<PettyCashTransaction, 'id'>): Promise<PettyCashTransaction> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(collection(db, PETTY_CASH_COLLECTION));
  const dataToSave = { ...data, orgId };
  const newTx = { id: docRef.id, ...dataToSave };
  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return newTx;
}

export async function updatePettyCashTransaction(id: string, data: Partial<Omit<PettyCashTransaction, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, PETTY_CASH_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

export async function deletePettyCashTransaction(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, PETTY_CASH_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}

export async function postPettyCashToGL(userId: string, txId: string): Promise<void> {
  const db = getDb();
  const txRef = doc(db, PETTY_CASH_COLLECTION, txId);
  const txSnap = await getDoc(txRef);
  if (!txSnap.exists()) throw new Error("Transaction not found.");

  const txData = docToPettyCash(txSnap);
  const orgId = await getCurrentOrgId();
  // Another workspace's record, or one already posted (double click, second tab), must never reach the ledger.
  if ((txSnap.data() as any).orgId !== orgId) throw new Error('Transaction not found for the current organization.');
  if (txData.isPosted) throw new Error('This transaction has already been posted to the General Ledger.');
  const batch = writeBatch(db);

  if (txData.type === 'in') {
    const incomeRef = doc(collection(db, INCOME_COLLECTION));
    batch.set(incomeRef, {
      userId,
      orgId,
      date: txData.date,
      company: txData.contact,
      description: txData.description,
      totalAmount: txData.amount,
      preTaxAmount: txData.amount,
      taxAmount: 0,
      taxRate: 0,
      incomeCategory: txData.category,
      depositedTo: 'Petty Cash Box',
      type: 'business',
      paymentMethod: 'Cash'
    });
  } else {
    const expenseRef = doc(collection(db, EXPENSE_COLLECTION));
    batch.set(expenseRef, {
      userId,
      orgId,
      date: txData.date,
      company: txData.contact,
      description: txData.description,
      totalAmount: txData.amount,
      preTaxAmount: txData.amount,
      taxAmount: 0,
      taxRate: 0,
      category: txData.category,
      paidFrom: 'Petty Cash Box',
      type: 'business',
      paymentMethod: 'Cash'
    });
  }

  batch.update(txRef, { isPosted: true });
  // Awaited and re-thrown: the screen must not say 'Posted' when nothing was written.
  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
      }));
    }
    throw error;
  });
}

// --- Asset Management ---
export interface DepreciationEntry {
  id: string;
  date: string;
  amount: number;
}

export interface Asset {
  id: string;
  name: string;
  description?: string;
  assetClass?: string;
  purchaseDate: string;
  cost: number;
  undepreciatedCapitalCost: number;
  applyHalfYearRule: boolean;
  depreciationEntries?: DepreciationEntry[];
  userId: string;
}

const docToAsset = (doc: any): Asset => {
  const data = doc.data();
  return {
    id: doc.id,
    ...data,
    applyHalfYearRule: data.applyHalfYearRule !== false,
    depreciationEntries: data.depreciationEntries || []
  } as Asset
};

export async function getAssets(userId: string): Promise<Asset[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, ASSETS_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToAsset).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: ASSETS_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addAsset(data: Omit<Asset, 'id'>): Promise<Asset> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(collection(db, ASSETS_COLLECTION));
  const dataToSave = { ...data, orgId };
  const newAsset = { id: docRef.id, ...dataToSave };
  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return newAsset;
}

export async function updateAsset(id: string, data: Partial<Omit<Asset, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, ASSETS_COLLECTION, id);
  // Awaited and re-thrown so a change that did not save is never reported as saved.
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

export async function deleteAsset(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, ASSETS_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}


// --- Equity ---
export interface EquityTransaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: 'contribution' | 'draw';
  userId: string;
}

const docToEquityTransaction = (doc: any): EquityTransaction => ({ id: doc.id, ...doc.data() } as EquityTransaction);

export async function getEquityTransactions(userId: string): Promise<EquityTransaction[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, EQUITY_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToEquityTransaction).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: EQUITY_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addEquityTransaction(data: Omit<EquityTransaction, 'id'>): Promise<EquityTransaction> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(collection(db, EQUITY_COLLECTION));
  const dataToSave = { ...data, orgId };
  const newTransaction = { id: docRef.id, ...dataToSave };
  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return newTransaction;
}

export async function updateEquityTransaction(id: string, data: Partial<Omit<EquityTransaction, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, EQUITY_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

export async function deleteEquityTransaction(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, EQUITY_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}

// --- Loan ---
export interface Loan {
  id: string;
  loanType: 'payable' | 'receivable';
  counterparty: string;
  originalAmount: number;
  outstandingBalance: number;
  interestRate?: number;
  termMonths?: number;
  monthlyPayment?: number;
  startDate: string;
  /** Payments made so far; each lowers the balance by its principal. */
  payments?: LoanPayment[];
  userId: string;
}

const docToLoan = (doc: any): Loan => ({ id: doc.id, ...doc.data() } as Loan);

export async function getLoans(userId: string): Promise<Loan[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, LOANS_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToLoan).sort((a, b) => a.counterparty.localeCompare(b.counterparty));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: LOANS_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addLoan(data: Omit<Loan, 'id'>): Promise<Loan> {
  const db = getDb();
  // The workspace id is stamped on the loan: getLoans only returns loans for the current workspace, and the
  // security rules require it, so a loan saved without it was never listed and could not be created.
  const orgId = await getCurrentOrgId();
  const loanData = { ...data, orgId };
  const docRef = collection(db, LOANS_COLLECTION);
  const newLoanDoc = await addDoc(docRef, loanData).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: LOANS_COLLECTION,
        operation: 'create',
        requestResourceData: loanData,
      }));
    }
    throw error;
  });
  return { id: newLoanDoc.id, ...loanData };
}

export async function updateLoan(id: string, data: Partial<Omit<Loan, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, LOANS_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

/**
 * Records a loan payment: the balance goes down by the PRINCIPAL, the payment is added to the loan's list, and the
 * INTEREST is written to the ledger (an expense on a loan you owe, income on a loan owed to you) - all in one batch, so
 * a failure saves none of it. The date is a plain local day. Refused when the loan is paid off or the principal is more
 * than is owing.
 */
export async function recordLoanPayment(
  loanId: string,
  input: { date: string; total: string | number; interest: string | number; note?: string }
): Promise<{ outstandingBalance: number; payment: LoanPayment }> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const loanRef = doc(db, LOANS_COLLECTION, loanId);
  const snap = await getDoc(loanRef);
  if (!snap.exists() || snap.data().orgId !== orgId) throw new Error('Loan not found for the current organization.');
  const loan = docToLoan(snap);

  const checked = validateLoanPayment({ balance: loan.outstandingBalance, date: input.date, total: input.total, interest: input.interest });
  if (checked.error !== null) throw new Error(checked.error);

  const batch = writeBatch(db);
  let ledgerEntryId: string | null = null;
  if (checked.interest > 0) {
    const ledgerRef = doc(collection(db, loan.loanType === 'payable' ? EXPENSE_COLLECTION : INCOME_COLLECTION));
    ledgerEntryId = ledgerRef.id;
    const base = {
      userId: currentUser.uid,
      orgId,
      date: input.date,
      company: loan.counterparty,
      description: 'Loan interest - ' + loan.counterparty,
      totalAmount: checked.interest,
      preTaxAmount: checked.interest,
      taxAmount: 0,
      taxRate: 0,
      type: 'business',
      paymentMethod: 'Bank Transfer',
      loanId,
      isLoanInterest: true,
    };
    batch.set(ledgerRef, loan.loanType === 'payable'
      ? { ...base, category: '8710', paidFrom: 'Bank Account' }
      : { ...base, incomeCategory: 'Part 3D', depositedTo: 'Bank Account' });
  }

  const payment: LoanPayment = {
    id: 'pay_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    date: input.date,
    principal: checked.principal,
    interest: checked.interest,
    ...(input.note ? { note: input.note } : {}),
    ledgerEntryId,
  };
  const next = applyLoanPayment(loan, payment);
  batch.update(loanRef, { outstandingBalance: next.outstandingBalance, payments: next.payments, updatedBy: currentUser.uid, updatedAt: new Date() });
  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'batch', operation: 'write' }));
    }
    throw error;
  });
  return { outstandingBalance: next.outstandingBalance, payment };
}

/** Removes a payment: its principal goes back onto the balance and its interest entry leaves the ledger, in one batch. */
export async function removeLoanPaymentRecord(loanId: string, paymentId: string): Promise<{ outstandingBalance: number }> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const loanRef = doc(db, LOANS_COLLECTION, loanId);
  const snap = await getDoc(loanRef);
  if (!snap.exists() || snap.data().orgId !== orgId) throw new Error('Loan not found for the current organization.');
  const loan = docToLoan(snap);
  const result = removeLoanPayment(loan, paymentId);
  if (!result.removed) throw new Error('That payment was not found. It may already have been removed.');

  const batch = writeBatch(db);
  if (result.removed.ledgerEntryId) {
    batch.delete(doc(db, loan.loanType === 'payable' ? EXPENSE_COLLECTION : INCOME_COLLECTION, result.removed.ledgerEntryId));
  }
  batch.update(loanRef, { outstandingBalance: result.outstandingBalance, payments: result.payments, updatedBy: currentUser.uid, updatedAt: new Date() });
  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'batch', operation: 'write' }));
    }
    throw error;
  });
  return { outstandingBalance: result.outstandingBalance };
}

export async function deleteLoan(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, LOANS_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}


// --- Company ---
export interface Company {
  id: string;
  orgId?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: Date;
  updatedAt?: Date;
  name: string;
  userId: string;
}

const docToCompany = (doc: any): Company => {
  const data = doc.data();
  return {
    id: doc.id,
    ...data,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
  } as Company;
};

export async function getCompanies(_userId: string): Promise<Company[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, COMPANIES_COLLECTION), where('orgId', '==', orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToCompany).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: COMPANIES_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addCompany(data: Omit<Company, 'id'>): Promise<Company> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const dataToSave = {
    ...data,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: data.createdAt || new Date(),
    updatedAt: new Date(),
  };
  const docRef = collection(db, COMPANIES_COLLECTION);
  const newCompanyDoc = await addDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: COMPANIES_COLLECTION,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return docToCompany({ id: newCompanyDoc.id, data: () => dataToSave });
}

// --- Category Base ---
export interface BaseCategory {
  id: string;
  name: string;
  userId: string;
  isArchived?: boolean;
  categoryNumber?: string;
  explanation?: string;
}
export interface IncomeCategory extends BaseCategory { }
export interface ExpenseCategory extends BaseCategory { }

const docToIncomeCategory = (doc: any): IncomeCategory => ({ id: doc.id, ...doc.data() } as IncomeCategory);
const docToExpenseCategory = (doc: any): ExpenseCategory => ({ id: doc.id, ...doc.data() } as ExpenseCategory);


async function getCategories<T extends BaseCategory>(
  userId: string,
  collectionName: string,
  standardCategories: any[],
  docConverter: (doc: any) => T,
  transactionCollectionName: string,
  categoryFieldName: string
): Promise<T[]> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, collectionName), where('orgId', '==', orgId));
  let existingCategories: T[] = [];
  try {
    const snapshot = await getDocs(q);
    existingCategories = snapshot.docs.map(docConverter);
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: collectionName,
        operation: 'list',
      }));
    }
    throw error;
  }

  const batch = writeBatch(db);
  let hasWrites = false;

  const existingByNumber = new Map(existingCategories.map(c => [c.categoryNumber, c]));

  for (const stdCat of standardCategories) {
    if (!existingByNumber.has(stdCat.line)) {
      const docRef = doc(collection(db, collectionName));
      batch.set(docRef, {
        name: stdCat.description,
        userId,
        orgId,
        createdBy: currentUser.uid,
        updatedBy: currentUser.uid,
        createdAt: new Date(),
        updatedAt: new Date(),
        categoryNumber: stdCat.line,
        explanation: stdCat.explanation,
        isArchived: false
      });
      hasWrites = true;
    }
  }

  if (hasWrites) {
    await batch.commit().catch(async (error) => {
      if (error.code === 'permission-denied') {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'batch',
          operation: 'write',
        }));
      }
    });

    // Re-fetch to get the newly created IDs or just update the list
    const updatedSnapshot = await getDocs(q);
    return updatedSnapshot.docs.map(docConverter).sort((a, b) => a.name.localeCompare(b.name));
  }

  return existingCategories.sort((a, b) => a.name.localeCompare(b.name));
}


export async function getIncomeCategories(userId: string): Promise<IncomeCategory[]> {
  return getCategories<IncomeCategory>(userId, INCOME_CATEGORIES_COLLECTION, t2125IncomeCategories, docToIncomeCategory, INCOME_COLLECTION, 'incomeCategory');
}

export async function addIncomeCategory(data: { name: string, userId: string, categoryNumber?: string }): Promise<IncomeCategory> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const { name, userId, categoryNumber } = data;
  const allCategories = await getIncomeCategories(userId);

  let finalCategoryNumber = categoryNumber?.trim();
  if (!finalCategoryNumber) {
    const customCategories = allCategories.filter(c => c.categoryNumber && c.categoryNumber.startsWith('C-'));
    const highestCustomNum = customCategories.reduce((max, cat) => {
      const num = parseInt(cat.categoryNumber!.substring(2));
      return num > max ? num : max;
    }, 0);
    finalCategoryNumber = `C-${highestCustomNum + 1}`;
  }

  const dataToSave = {
    name: name.trim(),
    userId,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: new Date(),
    updatedAt: new Date(),
    categoryNumber: finalCategoryNumber,
    isArchived: false,
  };
  const docRef = doc(collection(db, INCOME_CATEGORIES_COLLECTION));
  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return { id: docRef.id, ...dataToSave };
}

export async function updateIncomeCategory(id: string, data: Partial<Omit<IncomeCategory, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, INCOME_CATEGORIES_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}
export async function deleteIncomeCategory(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, INCOME_CATEGORIES_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}

export async function getExpenseCategories(userId: string): Promise<ExpenseCategory[]> {
  return getCategories<ExpenseCategory>(userId, EXPENSE_CATEGORIES_COLLECTION, t2125ExpenseCategories, docToExpenseCategory, EXPENSE_COLLECTION, 'category');
}

export async function addExpenseCategory(data: { name: string, userId: string, categoryNumber?: string }): Promise<ExpenseCategory> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const { name, userId, categoryNumber } = data;
  const allCategories = await getExpenseCategories(userId);

  let finalCategoryNumber = categoryNumber?.trim();
  if (!finalCategoryNumber) {
    const customCategories = allCategories.filter(c => c.categoryNumber && c.categoryNumber.startsWith('C-'));
    const highestCustomNum = customCategories.reduce((max, cat) => {
      const num = parseInt(cat.categoryNumber!.substring(2));
      return num > max ? num : max;
    }, 0);
    finalCategoryNumber = `C-${highestCustomNum + 1}`;
  }

  const dataToSave = {
    name: name.trim(),
    userId,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: new Date(),
    updatedAt: new Date(),
    categoryNumber: finalCategoryNumber,
    isArchived: false,
  };
  const docRef = doc(collection(db, EXPENSE_CATEGORIES_COLLECTION));
  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return { id: docRef.id, ...dataToSave };
}
export async function updateExpenseCategory(id: string, data: Partial<Omit<ExpenseCategory, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, EXPENSE_CATEGORIES_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}
export async function deleteExpenseCategory(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, EXPENSE_CATEGORIES_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}


export async function getServiceItems(_userId: string): Promise<ServiceItem[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, SERVICE_ITEMS_COLLECTION), where('orgId', '==', orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToServiceItem).sort((a, b) => a.description.localeCompare(b.description));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: SERVICE_ITEMS_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addServiceItem(data: Omit<ServiceItem, 'id'>): Promise<ServiceItem> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const dataToSave = {
    ...data,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: data.createdAt || new Date(),
    updatedAt: new Date(),
  };
  const docRef = await addDoc(collection(db, SERVICE_ITEMS_COLLECTION), dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: SERVICE_ITEMS_COLLECTION,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return docToServiceItem({ id: docRef.id, data: () => dataToSave });
}

export async function updateServiceItem(id: string, data: Partial<Omit<ServiceItem, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const docRef = doc(db, SERVICE_ITEMS_COLLECTION, id);
  const docSnap = await getDoc(docRef);
  // A missing item is an error, not a silent no-op that still reports 'Item Updated'.
  if (!docSnap.exists() || docSnap.data().orgId !== orgId) throw new Error('That item was not found. It may have been deleted.');
  await updateDoc(docRef, {
    ...data,
    orgId,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  }).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
    throw error;
  });
}

export async function deleteServiceItem(id: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(db, SERVICE_ITEMS_COLLECTION, id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists() || docSnap.data().orgId !== orgId) throw new Error('That item was not found. It may already have been deleted.');
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
    throw error;
  });
}

const docToTaxType = (doc: any): TaxType => {
  const data = doc.data();
  return {
    id: doc.id,
    ...data,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
  } as TaxType;
};

export async function getTaxTypes(_userId: string): Promise<TaxType[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, TAX_TYPES_COLLECTION), where('orgId', '==', orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToTaxType).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: TAX_TYPES_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addTaxType(data: Omit<TaxType, 'id'>): Promise<TaxType> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const dataToSave = {
    ...data,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: data.createdAt || new Date(),
    updatedAt: new Date(),
  };
  const docRef = await addDoc(collection(db, TAX_TYPES_COLLECTION), dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: TAX_TYPES_COLLECTION,
        operation: 'create',
        requestResourceData: dataToSave,
      }));
    }
    throw error;
  });
  return docToTaxType({ id: docRef.id, data: () => dataToSave });
}

export async function updateTaxType(id: string, data: Partial<Omit<TaxType, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const docRef = doc(db, TAX_TYPES_COLLECTION, id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists() || docSnap.data().orgId !== orgId) return;
  await updateDoc(docRef, {
    ...data,
    orgId,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  }).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      }));
    }
  });
}

export async function deleteTaxType(id: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(db, TAX_TYPES_COLLECTION, id);
  const docSnap = await getDoc(docRef);
  if (!docSnap.exists() || docSnap.data().orgId !== orgId) return;
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      }));
    }
  });
}

export async function addRemittance(remittance: any) {
  const db = getDb();
  const docRef = doc(collection(db, REMITTANCES_COLLECTION));
  setDoc(docRef, remittance).catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: remittance,
      }));
    }
  });
}

export async function archiveIncomeCategory(userId: string, id: string): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, INCOME_CATEGORIES_COLLECTION, id), { isArchived: true });
}

export async function restoreIncomeCategory(id: string): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, INCOME_CATEGORIES_COLLECTION, id), { isArchived: false });
}

export async function archiveExpenseCategory(userId: string, id: string): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, EXPENSE_CATEGORIES_COLLECTION, id), { isArchived: true });
}

export async function restoreExpenseCategory(id: string): Promise<void> {
  const db = getDb();
  await updateDoc(doc(db, EXPENSE_CATEGORIES_COLLECTION, id), { isArchived: false });
}

export async function mergeCategories(userId: string, sourceId: string, targetCategoryNumber: string, type: 'income' | 'expense'): Promise<void> {
  const db = getDb();
  const batch = writeBatch(db);

  const transactionCol = type === 'income' ? INCOME_COLLECTION : EXPENSE_COLLECTION;
  const categoryField = type === 'income' ? 'incomeCategory' : 'category';
  const categoryCol = type === 'income' ? INCOME_CATEGORIES_COLLECTION : EXPENSE_CATEGORIES_COLLECTION;

  const sourceRef = doc(db, categoryCol, sourceId);
  const sourceSnap = await getDoc(sourceRef);
  if (!sourceSnap.exists()) return;
  const sourceData = sourceSnap.data();

  const orgId = await getCurrentOrgId();
  const q = query(collection(db, transactionCol), where("orgId", "==", orgId), where(categoryField, "==", sourceData.categoryNumber));
  const snapshot = await getDocs(q);

  snapshot.forEach(tDoc => {
    batch.update(tDoc.ref, { [categoryField]: targetCategoryNumber });
  });

  batch.delete(sourceRef);
  await batch.commit();
}

export async function deleteIncomeCategories(ids: string[]): Promise<void> {
  const db = getDb();
  const batch = writeBatch(db);
  ids.forEach(id => batch.delete(doc(db, INCOME_CATEGORIES_COLLECTION, id)));
  await batch.commit();
}

export async function deleteExpenseCategories(ids: string[]): Promise<void> {
  const db = getDb();
  const batch = writeBatch(db);
  ids.forEach(id => batch.delete(doc(db, EXPENSE_CATEGORIES_COLLECTION, id)));
  await batch.commit();
}

export async function getInternalAccounts(userId: string): Promise<InternalAccount[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, INTERNAL_ACCOUNT_COLLECTION), where("orgId", "==", orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as InternalAccount)).sort((a, b) => a.name.localeCompare(b.name));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: INTERNAL_ACCOUNT_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addInternalAccount(data: Omit<InternalAccount, 'id'>): Promise<InternalAccount> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(collection(db, INTERNAL_ACCOUNT_COLLECTION));
  const dataToSave = { ...data, orgId };
  const newAcc = { id: docRef.id, ...dataToSave };

  await setDoc(docRef, dataToSave).catch(async (error) => {
    if (error.code === 'permission-denied') {
      const permissionError = new FirestorePermissionError({
        path: docRef.path,
        operation: 'create',
        requestResourceData: dataToSave,
      } satisfies SecurityRuleContext);
      errorEmitter.emit('permission-error', permissionError);
    }
    throw error;
  });

  return newAcc;
}

export async function updateInternalAccount(id: string, data: Partial<Omit<InternalAccount, 'id' | 'userId'>>): Promise<void> {
  const db = getDb();
  const docRef = doc(db, INTERNAL_ACCOUNT_COLLECTION, id);
  await updateDoc(docRef, data).catch(async (error) => {
    if (error.code === 'permission-denied') {
      const permissionError = new FirestorePermissionError({
        path: docRef.path,
        operation: 'update',
        requestResourceData: data,
      } satisfies SecurityRuleContext);
      errorEmitter.emit('permission-error', permissionError);
    }
    throw error;
  });
}

export async function deleteInternalAccount(id: string): Promise<void> {
  const db = getDb();
  const docRef = doc(db, INTERNAL_ACCOUNT_COLLECTION, id);
  await deleteDoc(docRef).catch(async (error) => {
    if (error.code === 'permission-denied') {
      const permissionError = new FirestorePermissionError({
        path: docRef.path,
        operation: 'delete',
      } satisfies SecurityRuleContext);
      errorEmitter.emit('permission-error', permissionError);
    }
    throw error;
  });
}
// --- Work Order Functions ---

const docToWorkOrder = (doc: any): WorkOrder => {
  const data = doc.data();
  if (!data) throw new Error("Document data is missing.");
  return {
    id: doc.id,
    orgId: data.orgId,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    workOrderNumber: data.workOrderNumber,
    title: data.title || '',
    workType: data.workType === 'internal' ? 'internal' : 'client',
    projectId: data.projectId || null,
    quoteId: data.quoteId || null,
    sourceQuoteNumber: data.sourceQuoteNumber || null,
    customId: data.customId || '',
    businessNumber: data.businessNumber,
    companyName: data.companyName || (data.workType === 'internal' ? 'Internal' : ''),
    contactId: data.contactId || '',
    supplierId: data.supplierId || null,
    totalAmount: data.totalAmount,
    status: data.status || 'pending',
    accessNotes: data.accessNotes || '',
    scheduledDate: toClientDate(data.scheduledDate) || null,
    scheduledStart: toClientDate(data.scheduledStart) || null,
    scheduledEnd: toClientDate(data.scheduledEnd) || null,
    completedDate: toClientDate(data.completedDate) || null,
    invoiceId: data.invoiceId || null,
    invoiceNumber: data.invoiceNumber || null,
    assignedWorkerId: data.assignedWorkerId || null,
    assignedWorkerName: data.assignedWorkerName || '',
    assignedEmployeeIds: Array.isArray(data.assignedEmployeeIds)
      ? data.assignedEmployeeIds.filter((id: unknown): id is string => typeof id === 'string')
      : (data.assignedWorkerId ? [data.assignedWorkerId] : []),
    crewId: data.crewId || null,
    locationId: data.locationId || null,
    locationName: data.locationName || '',
    arrivedAt: toClientDate(data.arrivedAt) || null,
    startedAt: toClientDate(data.startedAt) || null,
    departedAt: toClientDate(data.departedAt) || null,
    notes: data.notes || '',
    lineItemDetails: data.lineItemDetails,
    taxType: data.taxType || 'gst_hst',
    userId: data.userId,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
  } as WorkOrder;
};

const docToWorkOrderLineItem = (doc: any): WorkOrderLineItem => {
  const data = doc.data();
  return {
    id: doc.id,
    orgId: data.orgId,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
    workOrderId: data.workOrderId,
    description: data.description,
    internalNotes: data.internalNotes || '',
    categoryNumber: data.categoryNumber || '',
    quantity: data.quantity,
    price: data.price,
    totalAmount: data.totalAmount,
    preTaxAmount: data.preTaxAmount,
    taxAmount: data.taxAmount,
    taxType: data.taxType || '',
    taxRate: data.taxRate || 0,
    itemType: data.itemType,
    serviceItemId: data.serviceItemId,
    userId: data.userId,
  } as WorkOrderLineItem;
};

export async function getWorkOrders(_userId: string): Promise<WorkOrder[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(collection(db, WORK_ORDERS_COLLECTION), where('orgId', '==', orgId));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToWorkOrder).sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: WORK_ORDERS_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function getWorkOrderById(workOrderId: string): Promise<WorkOrder | null> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const docRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  try {
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const workOrder = docToWorkOrder(docSnap);
      return workOrder.orgId === orgId ? workOrder : null;
    }
    return null;
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: docRef.path,
        operation: 'get',
      }));
    }
    throw error;
  }
}

const docToJobVisit = (snapshot: any): JobVisit => {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    orgId: data.orgId,
    workOrderId: data.workOrderId,
    contactId: data.contactId,
    locationId: data.locationId || null,
    locationName: data.locationName || '',
    title: data.title,
    notes: data.notes || '',
    accessNotes: data.accessNotes || '',
    status: data.status || 'scheduled',
    scheduledStart: toClientDate(data.scheduledStart),
    scheduledEnd: toClientDate(data.scheduledEnd),
    arrivedAt: toClientDate(data.arrivedAt) || null,
    startedAt: toClientDate(data.startedAt) || null,
    completedAt: toClientDate(data.completedAt) || null,
    departedAt: toClientDate(data.departedAt) || null,
    assignedEmployeeIds: Array.isArray(data.assignedEmployeeIds)
      ? data.assignedEmployeeIds.filter((id: unknown): id is string => typeof id === 'string')
      : [],
    crewId: data.crewId || null,
    calendarEventId: data.calendarEventId || null,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    createdAt: toClientDate(data.createdAt),
    updatedAt: toClientDate(data.updatedAt),
    userId: data.userId,
  } as JobVisit;
};

export async function getJobVisits(workOrderId: string): Promise<JobVisit[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(
    collection(db, JOB_VISITS_COLLECTION),
    where('orgId', '==', orgId),
    where('workOrderId', '==', workOrderId),
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docToJobVisit).sort(
    (a, b) => a.scheduledStart.getTime() - b.scheduledStart.getTime(),
  );
}

export async function getAllOrgJobVisits(): Promise<JobVisit[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(
    collection(db, JOB_VISITS_COLLECTION),
    where('orgId', '==', orgId),
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docToJobVisit).sort(
    (a, b) => a.scheduledStart.getTime() - b.scheduledStart.getTime(),
  );
}

export async function addJobVisit(
  visitData: Omit<JobVisit, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>,
): Promise<JobVisit> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const problem = validateJobVisit({
    workOrderId: visitData.workOrderId,
    contactId: visitData.contactId,
    title: visitData.title,
    status: visitData.status,
    scheduledStart: visitData.scheduledStart,
    scheduledEnd: visitData.scheduledEnd,
    assignedEmployeeIds: visitData.assignedEmployeeIds,
    crewId: visitData.crewId,
  });
  if (problem) throw new Error(problem);
  const existingVisits = await getAllOrgJobVisits();
  if (hasEmployeeVisitConflict(existingVisits, {
    workOrderId: visitData.workOrderId,
    contactId: visitData.contactId,
    title: visitData.title,
    status: visitData.status,
    scheduledStart: visitData.scheduledStart,
    scheduledEnd: visitData.scheduledEnd,
    assignedEmployeeIds: visitData.assignedEmployeeIds,
  })) {
    throw new Error('An assigned employee already has an overlapping visit at this time.');
  }

  const payload: Record<string, unknown> = {
    ...visitData,
    orgId,
    scheduledStart: toFirestoreDateValue(visitData.scheduledStart),
    scheduledEnd: toFirestoreDateValue(visitData.scheduledEnd),
    arrivedAt: toFirestoreDateValue(visitData.arrivedAt),
    startedAt: toFirestoreDateValue(visitData.startedAt),
    completedAt: toFirestoreDateValue(visitData.completedAt),
    departedAt: toFirestoreDateValue(visitData.departedAt),
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  Object.keys(payload).forEach((key) => {
    if (payload[key] === undefined) delete payload[key];
  });
  const ref = await addDoc(collection(db, JOB_VISITS_COLLECTION), payload);
  return docToJobVisit({ id: ref.id, data: () => payload });
}

export async function updateJobVisit(
  visitId: string,
  visitData: Partial<Omit<JobVisit, 'id' | 'orgId' | 'createdAt' | 'createdBy' | 'updatedAt' | 'updatedBy' | 'userId'>>,
): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const ref = doc(db, JOB_VISITS_COLLECTION, visitId);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists() || snapshot.data().orgId !== orgId) {
    throw new Error('This job visit no longer exists in the active workspace.');
  }

  const current = snapshot.data();
  const scheduledStart = visitData.scheduledStart ?? toClientDate(current.scheduledStart) ?? new Date(0);
  const scheduledEnd = visitData.scheduledEnd ?? toClientDate(current.scheduledEnd) ?? new Date(0);
  const candidate = {
    id: visitId,
    workOrderId: typeof visitData.workOrderId === 'string' ? visitData.workOrderId : current.workOrderId,
    contactId: typeof visitData.contactId === 'string' ? visitData.contactId : current.contactId,
    title: typeof visitData.title === 'string' ? visitData.title : current.title,
    status: (typeof visitData.status === 'string' ? visitData.status : current.status) as JobVisitStatus,
    scheduledStart,
    scheduledEnd,
    assignedEmployeeIds: Array.isArray(visitData.assignedEmployeeIds)
      ? visitData.assignedEmployeeIds
      : (Array.isArray(current.assignedEmployeeIds) ? current.assignedEmployeeIds : []),
    crewId: typeof visitData.crewId === 'string' || visitData.crewId === null
      ? visitData.crewId
      : current.crewId,
  };
  const problem = validateJobVisit(candidate);
  if (problem) throw new Error(problem);
  const existingVisits = await getAllOrgJobVisits();
  if (hasEmployeeVisitConflict(existingVisits, candidate, visitId)) {
    throw new Error('An assigned employee already has an overlapping visit at this time.');
  }

  const payload: Record<string, unknown> = {
    ...visitData,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  };
  for (const field of ['scheduledStart', 'scheduledEnd', 'arrivedAt', 'startedAt', 'completedAt', 'departedAt'] as const) {
    if (field in visitData) {
      payload[field] = toFirestoreDateValue((visitData as any)[field]);
    }
  }
  Object.keys(payload).forEach((key) => {
    if (payload[key] === undefined) delete payload[key];
  });
  await updateDoc(ref, payload);
}

export async function deleteJobVisit(visitId: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const ref = doc(db, JOB_VISITS_COLLECTION, visitId);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists() || snapshot.data().orgId !== orgId) {
    throw new Error('This job visit no longer exists in the active workspace.');
  }
  await deleteDoc(ref);
}

export async function getWorkOrderLineItems(_userId: string, workOrderId: string): Promise<WorkOrderLineItem[]> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const q = query(
    collection(db, WORK_ORDER_LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where("workOrderId", "==", workOrderId)
  );
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(docToWorkOrderLineItem);
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: WORK_ORDER_LINE_ITEMS_COLLECTION,
        operation: 'list',
      }));
    }
    throw error;
  }
}

export async function addWorkOrderWithLineItems(
  workOrderData: Omit<WorkOrder, 'id' | 'createdAt'>,
  lineItems: Omit<WorkOrderLineItem, 'workOrderId' | 'id' | 'userId'>[]
): Promise<WorkOrder> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();
  const batch = writeBatch(db);

  const workOrderRef = doc(collection(db, WORK_ORDERS_COLLECTION));
  const workOrderPayload = {
    ...workOrderData,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: new Date(),
    updatedAt: new Date(),
    scheduledDate: toFirestoreDateValue(workOrderData.scheduledDate),
    scheduledStart: toFirestoreDateValue(workOrderData.scheduledStart),
    scheduledEnd: toFirestoreDateValue(workOrderData.scheduledEnd),
    completedDate: toFirestoreDateValue(workOrderData.completedDate),
    arrivedAt: toFirestoreDateValue(workOrderData.arrivedAt),
    startedAt: toFirestoreDateValue(workOrderData.startedAt),
    departedAt: toFirestoreDateValue(workOrderData.departedAt),
  };
  // Firestore rejects undefined field values. Optional source fields (e.g.
  // lineItemDetails when converting a quote that never set it) can arrive as
  // undefined, so strip them the same way the invoice/quote converters do.
  Object.keys(workOrderPayload).forEach((key) => {
    if ((workOrderPayload as any)[key] === undefined) delete (workOrderPayload as any)[key];
  });
  batch.set(workOrderRef, workOrderPayload);

  lineItems.forEach(item => {
    const itemRef = doc(collection(db, WORK_ORDER_LINE_ITEMS_COLLECTION));
    batch.set(itemRef, {
      ...item,
      workOrderId: workOrderRef.id,
      userId: workOrderData.userId,
      orgId,
      createdBy: currentUser.uid,
      updatedBy: currentUser.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: { workOrderData, lineItems },
      }));
    }
    throw error;
  });

  return docToWorkOrder({ id: workOrderRef.id, data: () => workOrderPayload });
}

export async function updateWorkOrderFields(
  workOrderId: string,
  workOrderData: Partial<Omit<WorkOrder, 'id' | 'userId'>>,
): Promise<void> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();

  const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  const workOrderSnap = await getDoc(workOrderRef);
  if (!workOrderSnap.exists() || workOrderSnap.data().orgId !== orgId) {
    throw new Error('Work order not found for the current organization.');
  }

  const updatePayload: Record<string, unknown> = {
    ...workOrderData,
    orgId,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  };
  if ('scheduledDate' in workOrderData) {
    updatePayload.scheduledDate = toFirestoreDateValue((workOrderData as any).scheduledDate);
  }
  if ('completedDate' in workOrderData) {
    updatePayload.completedDate = toFirestoreDateValue((workOrderData as any).completedDate);
  }
  for (const field of ['scheduledStart', 'scheduledEnd', 'arrivedAt', 'startedAt', 'departedAt'] as const) {
    if (field in workOrderData) {
      updatePayload[field] = toFirestoreDateValue((workOrderData as any)[field]);
    }
  }
  Object.keys(updatePayload).forEach((key) => {
    if (updatePayload[key] === undefined) delete updatePayload[key];
  });
  await updateDoc(workOrderRef, updatePayload);
}

export async function updateWorkOrderWithLineItems(
  workOrderId: string,
  workOrderData: Partial<Omit<WorkOrder, 'id' | 'userId'>>,
  lineItems: Omit<WorkOrderLineItem, 'id' | 'workOrderId' | 'userId'>[],
  userId: string
): Promise<void> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();

  const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  const workOrderSnap = await getDoc(workOrderRef);
  if (!workOrderSnap.exists() || workOrderSnap.data().orgId !== orgId) return;

  const existingItemsQuery = query(
    collection(db, WORK_ORDER_LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where('workOrderId', '==', workOrderId)
  );
  const existingItemsSnapshot = await getDocs(existingItemsQuery);

  const batch = writeBatch(db);

  const updatePayload: any = {
    ...workOrderData,
    orgId,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  };
  if ('scheduledDate' in workOrderData) {
    updatePayload.scheduledDate = toFirestoreDateValue((workOrderData as any).scheduledDate);
  }
  if ('completedDate' in workOrderData) {
    updatePayload.completedDate = toFirestoreDateValue((workOrderData as any).completedDate);
  }
  for (const field of ['scheduledStart', 'scheduledEnd', 'arrivedAt', 'startedAt', 'departedAt'] as const) {
    if (field in workOrderData) {
      updatePayload[field] = toFirestoreDateValue((workOrderData as any)[field]);
    }
  }
  Object.keys(updatePayload).forEach((key) => {
    if (updatePayload[key] === undefined) delete updatePayload[key];
  });
  batch.update(workOrderRef, updatePayload);

  existingItemsSnapshot.forEach(doc => {
    batch.delete(doc.ref);
  });

  lineItems.forEach(item => {
    const itemRef = doc(collection(db, WORK_ORDER_LINE_ITEMS_COLLECTION));
    const itemPayload: Record<string, unknown> = {
      ...item,
      workOrderId,
      userId,
      orgId,
      createdBy: currentUser.uid,
      updatedBy: currentUser.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    Object.keys(itemPayload).forEach((key) => {
      if (itemPayload[key] === undefined) delete itemPayload[key];
    });
    batch.set(itemRef, itemPayload);
  });


  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'write',
        requestResourceData: { workOrderData, lineItems },
      }));
    }
    throw error;
  });
}

export async function appendWorkOrderLineItem(
  workOrderId: string,
  item: Omit<WorkOrderLineItem, 'id' | 'workOrderId' | 'userId'>,
  userId: string,
): Promise<WorkOrderLineItem[]> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();

  const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  const workOrderSnap = await getDoc(workOrderRef);
  if (!workOrderSnap.exists() || workOrderSnap.data().orgId !== orgId) {
    throw new Error('Work order not found for the current organization.');
  }

  const existingItems = await getWorkOrderLineItems(userId, workOrderId);
  const nextForTotals = [
    ...existingItems.map(({ id: _id, workOrderId: _woId, userId: _uId, ...rest }) => rest),
    item,
  ];
  const totals = calculateDocumentTotals(nextForTotals);

  const batch = writeBatch(db);
  const itemRef = doc(collection(db, WORK_ORDER_LINE_ITEMS_COLLECTION));
  const now = new Date();
  const itemPayload: Record<string, unknown> = {
    ...item,
    workOrderId,
    userId,
    orgId,
    createdBy: currentUser.uid,
    updatedBy: currentUser.uid,
    createdAt: now,
    updatedAt: now,
  };
  Object.keys(itemPayload).forEach((key) => {
    if (itemPayload[key] === undefined) delete itemPayload[key];
  });
  batch.set(itemRef, itemPayload);
  batch.update(workOrderRef, {
    totalAmount: totals.subtotal + totals.tax,
    updatedBy: currentUser.uid,
    updatedAt: now,
  });

  await batch.commit();
  return getWorkOrderLineItems(userId, workOrderId);
}

export async function appendWorkOrderFieldNote(
  workOrderId: string,
  noteStamp: string,
  departedAt?: Date,
): Promise<void> {
  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();

  const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  const workOrderSnap = await getDoc(workOrderRef);
  if (!workOrderSnap.exists() || workOrderSnap.data().orgId !== orgId) {
    throw new Error('Work order not found for the current organization.');
  }

  const freshData = workOrderSnap.data();
  const existingNotes = typeof freshData.notes === 'string' ? freshData.notes.trim() : '';
  const trimmedStamp = noteStamp.trim();
  const nextNotes = trimmedStamp
    ? existingNotes
      ? `${existingNotes}\n\n--- Field Log ---\n${trimmedStamp}`
      : `--- Field Log ---\n${trimmedStamp}`
    : existingNotes;

  const updatePayload: Record<string, unknown> = {
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  };
  if (trimmedStamp) {
    updatePayload.notes = nextNotes;
  }
  if (departedAt) {
    updatePayload.departedAt = toFirestoreDateValue(departedAt);
  }
  await updateDoc(workOrderRef, updatePayload);
}

export async function updateWorkOrderStatus(workOrderId: string, status: WorkOrderStatus, userId: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();
  const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  const workOrderSnap = await getDoc(workOrderRef);
  // A missing work order is an error, not a silent no-op that still reports success.
  if (!workOrderSnap.exists() || workOrderSnap.data().orgId !== orgId) throw new Error('Work order not found for the current organization.');
  const currentStatus = workOrderSnap.data().status || 'pending';
  if (!canMoveWorkOrder(currentStatus, status)) {
    throw new Error('A work order cannot move from ' + String(currentStatus).replace(/_/g, ' ') + ' to ' + String(status).replace(/_/g, ' ') + '.');
  }

  const now = new Date();
  const updateData: any = {
    status,
    updatedBy: currentUser.uid,
    updatedAt: now,
  };
  if (status === 'in_progress') {
    updateData.startedAt = now;
  }
  if (status === 'completed') {
    updateData.completedDate = now;
    updateData.departedAt = now;
  }

  await updateDoc(workOrderRef, updateData);

  // Sync active job visits for this work order so visit status stays aligned with the job lifecycle.
  try {
    const visits = await getJobVisits(workOrderId);
    for (const visit of visits) {
      const nextVisitStatus = resolveVisitStatusForWorkOrder(status, visit.status);
      if (nextVisitStatus) {
        const visitRef = doc(db, JOB_VISITS_COLLECTION, visit.id);
        const visitPatch: Record<string, unknown> = {
          status: nextVisitStatus,
          updatedBy: currentUser.uid,
          updatedAt: now,
        };
        if (nextVisitStatus === 'in_progress' && !visit.startedAt) {
          visitPatch.startedAt = now;
          if (!visit.arrivedAt) visitPatch.arrivedAt = now;
        }
        if (nextVisitStatus === 'completed') {
          visitPatch.completedAt = now;
          visitPatch.departedAt = now;
        }
        await updateDoc(visitRef, visitPatch);
      }
    }
  } catch {
    // Non-fatal: work order status update already succeeded.
  }

  // Carry completion forward to the linked quote so the Quote Manager shows
  // Completed instead of stalling at Work in Progress. Guarded: an already
  // invoiced/paid quote is never downgraded.
  const quoteId = workOrderSnap.data().quoteId as string | undefined;
  if (status === 'completed' && quoteId) {
    const quoteRef = doc(db, QUOTES_COLLECTION, quoteId);
    const quoteSnap = await getDoc(quoteRef);
    if (
      quoteSnap.exists() &&
      quoteSnap.data().orgId === orgId &&
      quoteSnap.data().status === 'in_progress'
    ) {
      await updateDoc(quoteRef, {
        status: 'completed',
        updatedBy: currentUser.uid,
        updatedAt: new Date(),
      });
    }
  }
}

export async function deleteWorkOrder(userId: string, workOrderId: string): Promise<void> {
  const db = getDb();
  const orgId = await getCurrentOrgId();

  const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  const workOrderSnap = await getDoc(workOrderRef);
  if (!workOrderSnap.exists() || workOrderSnap.data().orgId !== orgId) return;

  const lineItemsQuery = query(
    collection(db, WORK_ORDER_LINE_ITEMS_COLLECTION),
    where('orgId', '==', orgId),
    where('workOrderId', '==', workOrderId)
  );
  const lineItemsSnapshot = await getDocs(lineItemsQuery);

  const batch = writeBatch(db);
  batch.delete(workOrderRef);
  lineItemsSnapshot.forEach(doc => batch.delete(doc.ref));

  await batch.commit().catch(async (error) => {
    if (error.code === 'permission-denied') {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'batch',
        operation: 'delete',
      }));
    }
    throw error;
  });
}

export interface DirectWorkOrderVisitInput {
  title?: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  assignedEmployeeIds?: string[];
}

export interface CreateDirectWorkOrderInput {
  workType?: 'client' | 'internal';
  contactId: string;
  projectId?: string | null;
  title: string;
  companyName: string;
  notes: string;
  accessNotes?: string;
  locationName?: string;
  scheduledStart?: Date | null;
  scheduledEnd?: Date | null;
  assignedEmployeeIds?: string[];
  assignedWorkerName?: string;
  totalAmount?: number;
  taxType?: string;
  lineItems?: Omit<WorkOrderLineItem, 'workOrderId' | 'id' | 'userId'>[];
  visits?: DirectWorkOrderVisitInput[];
}

export async function createDirectWorkOrder(input: CreateDirectWorkOrderInput): Promise<WorkOrder> {
  const workType: 'client' | 'internal' = input.workType === 'internal' ? 'internal' : 'client';
  const assignedEmployeeIds = Array.from(new Set((input.assignedEmployeeIds ?? []).filter(Boolean)));
  const normalizedVisits: DirectWorkOrderVisitInput[] =
    input.visits && input.visits.length > 0
      ? [...input.visits].sort((a, b) => a.scheduledStart.getTime() - b.scheduledStart.getTime())
      : input.scheduledStart && input.scheduledEnd
        ? [
            {
              title: input.title.trim(),
              scheduledStart: input.scheduledStart,
              scheduledEnd: input.scheduledEnd,
              assignedEmployeeIds,
            },
          ]
        : [];

  const firstVisit = normalizedVisits[0] ?? null;
  const problem = validateDirectWorkOrder({
    workType,
    contactId: input.contactId,
    title: input.title,
    scheduledStart: firstVisit?.scheduledStart ?? input.scheduledStart,
    scheduledEnd: firstVisit?.scheduledEnd ?? input.scheduledEnd,
    assignedEmployeeIds,
  });
  if (problem) throw new Error(problem);

  for (const v of normalizedVisits) {
    const vProblem = validateDirectWorkOrder({
      workType,
      contactId: input.contactId,
      title: v.title || input.title,
      scheduledStart: v.scheduledStart,
      scheduledEnd: v.scheduledEnd,
      assignedEmployeeIds: v.assignedEmployeeIds?.length ? v.assignedEmployeeIds : assignedEmployeeIds,
    });
    if (vProblem) throw new Error(vProblem);
  }

  const db = getDb();
  const currentUser = getCurrentAuthContext();
  const orgId = await getCurrentOrgId();

  // Check employee scheduling conflict up front across all planned visits before claiming a WO number.
  if (normalizedVisits.length > 0 && assignedEmployeeIds.length > 0) {
    const existingVisits = await getAllOrgJobVisits();
    const accumulatedVisits = [...existingVisits];
    for (let i = 0; i < normalizedVisits.length; i++) {
      const v = normalizedVisits[i];
      const vEmployees = v.assignedEmployeeIds?.length ? v.assignedEmployeeIds : assignedEmployeeIds;
      const candidate = {
        id: `pending-visit-${i}`,
        workOrderId: 'pending-new-wo',
        contactId: input.contactId,
        title: (v.title || input.title).trim(),
        status: 'scheduled' as const,
        scheduledStart: v.scheduledStart,
        scheduledEnd: v.scheduledEnd,
        assignedEmployeeIds: vEmployees,
      };
      if (hasEmployeeVisitConflict(accumulatedVisits, candidate)) {
        throw new Error(
          normalizedVisits.length > 1
            ? `Visit #${i + 1} conflicts with another scheduled visit for an assigned employee.`
            : 'An assigned employee already has an overlapping visit at this time.',
        );
      }
      accumulatedVisits.push(candidate as JobVisit);
    }
  }

  const workOrderNumber = (await claimNextNumber('WO', 'WO')) as string;
  const initialLineItems = input.lineItems ?? [];
  const calculatedTotals = initialLineItems.length > 0 ? calculateDocumentTotals(initialLineItems) : null;
  const resolvedTotal = calculatedTotals
    ? calculatedTotals.subtotal + calculatedTotals.tax
    : (Number.isFinite(input.totalAmount) ? Number(input.totalAmount) : 0);

  const workOrderData: Omit<WorkOrder, 'id' | 'createdAt'> = {
    workOrderNumber,
    title: input.title.trim(),
    workType,
    projectId: input.projectId || null,
    quoteId: null,
    sourceQuoteNumber: null,
    customId: '',
    businessNumber: '',
    companyName: input.companyName.trim() || (workType === 'internal' ? 'Internal' : ''),
    contactId: input.contactId || '',
    supplierId: null,
    totalAmount: resolvedTotal,
    status: firstVisit ? 'scheduled' : 'pending',
    accessNotes: input.accessNotes?.trim() || '',
    scheduledDate: firstVisit?.scheduledStart ?? null,
    scheduledStart: firstVisit?.scheduledStart ?? null,
    scheduledEnd: firstVisit?.scheduledEnd ?? null,
    completedDate: null,
    invoiceId: null,
    invoiceNumber: null,
    assignedWorkerId: assignedEmployeeIds[0] ?? null,
    assignedWorkerName: input.assignedWorkerName || '',
    assignedEmployeeIds,
    crewId: null,
    locationId: null,
    locationName: input.locationName?.trim() || '',
    notes: input.notes.trim(),
    lineItemDetails: '',
    taxType: input.taxType || 'gst_hst',
    userId: currentUser.uid,
  };
  const createdWorkOrder = await addWorkOrderWithLineItems(workOrderData, initialLineItems);

  // Create every scheduled JobVisit and linked Calendar task automatically.
  for (let idx = 0; idx < normalizedVisits.length; idx++) {
    const v = normalizedVisits[idx];
    const vEmployees = v.assignedEmployeeIds?.length ? v.assignedEmployeeIds : assignedEmployeeIds;
    const visitTitle =
      v.title?.trim() ||
      (normalizedVisits.length > 1
        ? `${input.title.trim()} — Visit ${idx + 1} of ${normalizedVisits.length}`
        : input.title.trim());

    const visit = await addJobVisit({
      orgId,
      workOrderId: createdWorkOrder.id,
      contactId: input.contactId,
      locationId: null,
      locationName: input.locationName?.trim() || null,
      title: visitTitle,
      notes: input.notes.trim(),
      accessNotes: input.accessNotes?.trim() || '',
      status: 'scheduled',
      scheduledStart: v.scheduledStart,
      scheduledEnd: v.scheduledEnd,
      assignedEmployeeIds: vEmployees,
      crewId: null,
      calendarEventId: null,
      userId: currentUser.uid,
    });
    try {
      const calendarTitle =
        normalizedVisits.length > 1
          ? `${createdWorkOrder.workOrderNumber} (Visit ${idx + 1}/${normalizedVisits.length}) - ${createdWorkOrder.companyName}`
          : `${createdWorkOrder.workOrderNumber} - ${createdWorkOrder.companyName}`;
      const task = await addTask({
        title: calendarTitle,
        description: input.notes.trim() || `${visitTitle} for ${createdWorkOrder.companyName}`,
        start: v.scheduledStart,
        end: v.scheduledEnd,
        status: 'todo',
        position: 0,
        projectId: null,
        stepId: null,
        userId: currentUser.uid,
        attendees: [],
        contactId: input.contactId,
        workerId: vEmployees[0] || undefined,
        isScheduled: true,
        isTodoItem: false,
        workOrderId: createdWorkOrder.id,
        jobVisitId: visit.id,
      });
      await updateJobVisit(visit.id, { calendarEventId: task.id });
    } catch {
      // Calendar sync is best-effort; visit and work order are already persisted.
    }
  }

  return createdWorkOrder;
}

export async function convertQuoteToWorkOrder(quoteId: string, userId: string): Promise<WorkOrder> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();

  const quote = await getQuoteById(quoteId);
  if (!quote) throw new Error('Quote not found.');
  const workOrderProblem = quoteConversionProblem(quote.status, 'work order', { hasWorkOrder: !!quote.workOrderId });
  if (workOrderProblem) throw new Error(workOrderProblem);

  const lineItems = await getQuoteLineItemsForQuote(userId, quoteId);
  const quoteRef = doc(db, QUOTES_COLLECTION, quoteId);

  const workOrderNumber = (await claimNextNumber('WO', 'WO')) as string;
  const now = new Date();

  const workOrderData: Omit<WorkOrder, 'id' | 'createdAt'> = {
    workOrderNumber,
    quoteId: quoteId,
    sourceQuoteNumber: quote.quoteNumber,
    customId: quote.customId,
    businessNumber: quote.businessNumber,
    companyName: quote.companyName,
    contactId: quote.contactId,
    supplierId: quote.supplierId,
    totalAmount: quote.totalAmount,
    status: 'pending',
    scheduledDate: null,
    scheduledStart: null,
    scheduledEnd: null,
    completedDate: null,
    assignedWorkerId: null,
    assignedWorkerName: '',
    assignedEmployeeIds: [],
    crewId: null,
    locationId: null,
    notes: quote.notes || `Converted from quote ${quote.quoteNumber}`,
    lineItemDetails: quote.lineItemDetails,
    taxType: quote.taxType,
    userId,
  };

  const workOrderLineItems = lineItems.map(item => {
    const payload: any = {
      description: item.description,
      internalNotes: item.internalNotes,
      categoryNumber: item.categoryNumber,
      quantity: item.quantity,
      price: item.price,
      totalAmount: item.totalAmount,
      preTaxAmount: item.preTaxAmount,
      taxAmount: item.taxAmount,
      taxType: item.taxType,
      taxRate: item.taxRate,
      itemType: item.itemType,
      serviceItemId: item.serviceItemId,
    };
    Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);
    return payload;
  });

  const workOrder = await addWorkOrderWithLineItems(workOrderData, workOrderLineItems);

  // Mark quote as work in progress and link the work order number
  await updateDoc(quoteRef, {
    status: 'in_progress',
    workOrderNumber: workOrder.workOrderNumber,
    workOrderId: workOrder.id,
    updatedBy: currentUser.uid,
    updatedAt: new Date(),
  });

  return workOrder;
}

export async function convertWorkOrderToInvoice(workOrderId: string, userId: string): Promise<Invoice> {
  const db = getDb();
  const orgId = await getCurrentOrgId();
  const currentUser = getCurrentAuthContext();

  const workOrder = await getWorkOrderById(workOrderId);
  if (!workOrder) throw new Error('Work order not found.');
  // One work order becomes one invoice. A completed work order stays 'completed' after invoicing, so it is
  // stamped with its invoice and a second conversion is refused before an invoice number is claimed.
  const workOrderProblem = workOrderConversionProblem(workOrder.status, workOrder.invoiceNumber);
  if (workOrderProblem) throw new Error(workOrderProblem);

  const lineItems = await getWorkOrderLineItems(userId, workOrderId);
  const workOrderRef = doc(db, WORK_ORDERS_COLLECTION, workOrderId);
  const sourceQuote = workOrder.quoteId ? await getQuoteById(workOrder.quoteId, { quiet: true }) : null;

  const invoiceNumber = (await claimNextNumber('INV', 'INV')) as string;
  const now = new Date();
  const dueDate = new Date(now);
  dueDate.setDate(dueDate.getDate() + 14);

  const invoiceData: any = {
    invoiceNumber,
    businessNumber: workOrder.businessNumber,
    companyName: workOrder.companyName,
    contactId: workOrder.contactId,
    supplierId: workOrder.supplierId,
    originalAmount: workOrder.totalAmount,
    amountPaid: 0,
    dueDate,
    invoiceDate: now,
    status: 'outstanding' as const,
    notes: workOrder.notes || `Converted from work order ${workOrder.workOrderNumber}`,
    sourceWorkOrderId: workOrder.id,
    sourceWorkOrderNumber: workOrder.workOrderNumber,
    sourceQuoteId: workOrder.quoteId || null,
    sourceQuoteNumber: sourceQuote?.quoteNumber || workOrder.sourceQuoteNumber || null,
    customId: sourceQuote?.customId || workOrder.customId || '',
    lineItemDetails: workOrder.lineItemDetails,
    taxType: workOrder.taxType,
    userId,
  };
  Object.keys(invoiceData).forEach(key => invoiceData[key] === undefined && delete invoiceData[key]);

  const invoiceLineItems = lineItems.map(item => {
    const payload: any = {
      description: item.description,
      internalNotes: item.internalNotes,
      categoryNumber: item.categoryNumber,
      quantity: item.quantity,
      price: item.price,
      totalAmount: item.totalAmount,
      preTaxAmount: item.preTaxAmount,
      taxAmount: item.taxAmount,
      taxType: item.taxType,
      taxRate: item.taxRate,
      itemType: item.itemType,
      serviceItemId: item.serviceItemId,
    };
    Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);
    return payload;
  });

  const invoice = await addInvoiceWithLineItems(invoiceData, invoiceLineItems);

  // Mark work order as completed and link it to the invoice that was made from it
  await updateDoc(workOrderRef, {
    status: 'completed',
    completedDate: now,
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    updatedBy: currentUser.uid,
    updatedAt: now,
  });

  // The invoice exists now - flip the linked quote to Invoiced (same as the
  // quote->invoice converter) so the Quote Manager shows Open Invoice instead
  // of offering a second conversion.
  if (workOrder.quoteId) {
    const quoteRef = doc(db, QUOTES_COLLECTION, workOrder.quoteId);
    const quoteSnap = await getDoc(quoteRef);
    const quoteStatus = quoteSnap.exists() ? quoteSnap.data().status : null;
    if (
      quoteSnap.exists() &&
      quoteSnap.data().orgId === orgId &&
      quoteStatus !== 'invoiced' &&
      quoteStatus !== 'paid'
    ) {
      await updateDoc(quoteRef, {
        status: 'invoiced',
        updatedBy: currentUser.uid,
        updatedAt: new Date(),
      });
    }
  }

  return invoice;
}
