'use client';

import {
  getExpenseTransactions,
  getIncomeTransactions,
  getInvoices,
  getPayableBills,
  type BaseTransaction,
  type Invoice,
  type PayableBill,
} from '@/core/accounting-service';
import { prepareAuditTransactions } from '@/lib/audit/dataset';
import type {
  AuditDatasetKind,
  AuditDateRange,
  AuditTransaction,
  PreparedAuditDataset,
} from '@/lib/audit/types';

function ledgerRecord(
  record: BaseTransaction,
  kind: 'income' | 'expense',
): AuditTransaction {
  const sourceCollection = kind === 'income' ? 'incomeTransactions' : 'expenseTransactions';
  return {
    sourceCollection,
    sourceId: record.id,
    kind,
    date: record.date,
    company: record.company || 'Not specified',
    description: record.description || record.explanation || `${kind} transaction`,
    totalAmount: record.totalAmount,
    documentNumber: record.documentNumber,
    documentUrl: record.documentUrl,
    receiptId: record.receiptId,
    receiptStoragePath: record.receiptStoragePath,
    bankReferenceId: record.bankReferenceId,
    sourceHref: kind === 'income' ? '/accounting/ledgers?tab=income' : '/accounting/ledgers?tab=expenses',
  };
}

function payableRecord(record: PayableBill): AuditTransaction {
  return {
    sourceCollection: 'payableBills',
    sourceId: record.id,
    kind: 'ap_bill',
    date: record.dueDate,
    company: record.vendor || 'Not specified',
    description: record.description || `Bill ${record.invoiceNumber || record.id}`,
    totalAmount: record.totalAmount,
    documentNumber: record.invoiceNumber,
    documentUrl: record.documentUrl,
    receiptId: record.receiptId,
    receiptStoragePath: record.receiptStoragePath,
    sourceHref: '/accounting/accounts-payable',
  };
}

function invoiceRecord(record: Invoice): AuditTransaction {
  return {
    sourceCollection: 'invoices',
    sourceId: record.id,
    kind: 'ar_invoice',
    date: record.invoiceDate,
    company: record.companyName || record.contactId || 'Not specified',
    description: record.notes || `Invoice ${record.invoiceNumber}`,
    totalAmount: record.originalAmount,
    documentNumber: record.invoiceNumber,
    sourceHref: '/accounting/accounts-receivable',
  };
}

async function loadRawDataset(dataset: AuditDatasetKind, userId: string): Promise<AuditTransaction[]> {
  if (dataset === 'journal') {
    const [income, expenses] = await Promise.all([
      getIncomeTransactions(userId),
      getExpenseTransactions(userId),
    ]);
    return [
      ...income.map((record) => ledgerRecord(record, 'income')),
      ...expenses.map((record) => ledgerRecord(record, 'expense')),
    ];
  }
  if (dataset === 'expenses') {
    const expenses = await getExpenseTransactions(userId);
    return expenses.map((record) => ledgerRecord(record, 'expense'));
  }
  if (dataset === 'ap') {
    const bills = await getPayableBills(userId);
    return bills.map(payableRecord);
  }
  if (dataset === 'ar') {
    const invoices = await getInvoices(userId);
    return invoices.map(invoiceRecord);
  }

  const [income, expenses, bills, invoices] = await Promise.all([
    getIncomeTransactions(userId),
    getExpenseTransactions(userId),
    getPayableBills(userId),
    getInvoices(userId),
  ]);
  return [
    ...income.map((record) => ledgerRecord(record, 'income')),
    ...expenses.map((record) => ledgerRecord(record, 'expense')),
    ...bills.map(payableRecord),
    ...invoices.map(invoiceRecord),
  ];
}

/** Loads only the signed-in workspace's financial records and prepares them for analysis. */
export async function loadPreparedAuditDataset(
  dataset: AuditDatasetKind,
  range: AuditDateRange,
  userId: string,
): Promise<PreparedAuditDataset> {
  if (!userId) throw new Error('Please sign in to run an accounting audit.');
  const records = await loadRawDataset(dataset, userId);
  return prepareAuditTransactions(records, range);
}
