import { isLedgerDateInRange, parseLedgerDate } from '@/lib/ledger-date';
import {
  EMPTY_AUDIT_EXCLUSIONS,
  type AuditDateRange,
  type AuditExclusions,
  type AuditTransaction,
  type PreparedAuditDataset,
} from './types';

export type AuditRangeSelection = 'current_year' | 'previous_year' | 'last_12_months' | 'custom';

export function buildAuditDateRange(
  selection: AuditRangeSelection,
  options: { now?: Date; customFrom?: string; customTo?: string } = {},
): AuditDateRange {
  const now = options.now ?? new Date();
  const year = now.getFullYear();
  if (selection === 'previous_year') {
    return {
      from: new Date(year - 1, 0, 1),
      to: new Date(year - 1, 11, 31),
      label: `Previous calendar year (${year - 1})`,
    };
  }
  if (selection === 'last_12_months') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    from.setFullYear(from.getFullYear() - 1);
    from.setDate(from.getDate() + 1);
    return { from, to: now, label: 'Last 12 months (inclusive)' };
  }
  if (selection === 'custom') {
    const from = options.customFrom ? parseLedgerDate(options.customFrom) : null;
    const to = options.customTo ? parseLedgerDate(options.customTo) : null;
    return {
      from,
      to,
      label: `Custom range: ${options.customFrom || 'beginning'} to ${options.customTo || 'today'}`,
    };
  }
  return {
    from: new Date(year, 0, 1),
    to: new Date(year, 11, 31),
    label: `Current calendar year (${year})`,
  };
}

function amountCents(amount: number): number {
  return Math.round(Math.abs(amount) * 100);
}

function evidenceKey(transaction: AuditTransaction): string | null {
  if (transaction.receiptId) return `receipt:${transaction.receiptId}`;
  if (transaction.bankReferenceId) return `bank:${transaction.bankReferenceId}`;
  if (transaction.documentUrl) return `document:${transaction.documentUrl}`;
  return null;
}

function duplicateFallbackKey(transaction: AuditTransaction): string | null {
  if (!transaction.documentNumber) return null;
  const day = parseLedgerDate(transaction.date);
  if (!day) return null;
  return [
    transaction.documentNumber.trim().toLowerCase(),
    transaction.company.trim().toLowerCase(),
    day.getTime(),
    amountCents(transaction.totalAmount),
  ].join('|');
}

/**
 * Prepares absolute transaction totals for analysis. Evidence-keyed records are
 * de-duplicated; records without evidence are retained so legitimate repeated
 * payments are not silently removed.
 */
export function prepareAuditTransactions(
  records: AuditTransaction[],
  range: AuditDateRange,
): PreparedAuditDataset {
  const exclusions: AuditExclusions = { ...EMPTY_AUDIT_EXCLUSIONS };
  const transactions: AuditTransaction[] = [];
  const seenEvidence = new Map<string, AuditTransaction>();
  const seenCrossCollectionDocuments = new Set<string>();

  for (const record of records) {
    const numericAmount = Number(record.totalAmount);
    if (!Number.isFinite(numericAmount)) {
      exclusions.invalidAmount += 1;
      continue;
    }
    if (numericAmount === 0) {
      exclusions.zeroAmount += 1;
      continue;
    }
    if (Math.abs(numericAmount) < 1) {
      exclusions.belowOne += 1;
      continue;
    }
    if (!parseLedgerDate(record.date) || !isLedgerDateInRange(record.date, range.from, range.to)) {
      exclusions.invalidDate += 1;
      continue;
    }

    const normalized: AuditTransaction = { ...record, totalAmount: Math.abs(numericAmount) };
    const key = evidenceKey(normalized);
    if (key && seenEvidence.has(key)) {
      exclusions.duplicates += 1;
      continue;
    }
    const fallback = duplicateFallbackKey(normalized);
    if (fallback && seenCrossCollectionDocuments.has(fallback)) {
      exclusions.duplicates += 1;
      continue;
    }

    if (key) seenEvidence.set(key, normalized);
    if (fallback) {
      const hasOtherCollectionDocument = transactions.some((existing) => {
        const existingKey = duplicateFallbackKey(existing);
        return existingKey === fallback && existing.sourceCollection !== normalized.sourceCollection;
      });
      if (hasOtherCollectionDocument) {
        exclusions.duplicates += 1;
        continue;
      }
      seenCrossCollectionDocuments.add(fallback);
    }
    transactions.push(normalized);
  }

  return { loadedCount: records.length, transactions, exclusions };
}

export function exclusionTotal(exclusions: AuditExclusions): number {
  return Object.values(exclusions).reduce((sum, count) => sum + count, 0);
}
