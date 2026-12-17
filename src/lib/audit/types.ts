export type AuditDatasetKind = 'journal' | 'expenses' | 'ap' | 'ar' | 'all';

export type AuditSourceKind = 'income' | 'expense' | 'ap_bill' | 'ar_invoice';

export interface AuditTransaction {
  sourceCollection: 'incomeTransactions' | 'expenseTransactions' | 'payableBills' | 'invoices';
  sourceId: string;
  kind: AuditSourceKind;
  date: unknown;
  company: string;
  description: string;
  totalAmount: number;
  documentNumber?: string;
  documentUrl?: string;
  receiptId?: string;
  receiptStoragePath?: string;
  bankReferenceId?: string;
  sourceHref: string;
}

export interface AuditDateRange {
  from?: Date | null;
  to?: Date | null;
  label: string;
}

export interface AuditExclusions {
  invalidAmount: number;
  zeroAmount: number;
  belowOne: number;
  invalidDate: number;
  duplicates: number;
}

export interface PreparedAuditDataset {
  loadedCount: number;
  transactions: AuditTransaction[];
  exclusions: AuditExclusions;
}

export const EMPTY_AUDIT_EXCLUSIONS: AuditExclusions = {
  invalidAmount: 0,
  zeroAmount: 0,
  belowOne: 0,
  invalidDate: 0,
  duplicates: 0,
};
