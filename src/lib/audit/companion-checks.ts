import { parseLedgerDate } from '@/lib/ledger-date';
import type { AuditTransaction } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

export function centsOf(transaction: AuditTransaction): number {
  return Math.round(Math.abs(transaction.totalAmount) * 100);
}

function dayOf(transaction: AuditTransaction): number | null {
  return parseLedgerDate(transaction.date)?.getTime() ?? null;
}

export interface DuplicateGroup {
  company: string;
  cents: number;
  transactions: AuditTransaction[];
}

/** Possible duplicates share normalized vendor and exact cents within the review window. */
export function findPossibleDuplicates(
  records: AuditTransaction[],
  windowDays = 30,
): DuplicateGroup[] {
  const groups = new Map<string, AuditTransaction[]>();
  for (const record of records) {
    const key = `${record.company.trim().toLowerCase()}|${centsOf(record)}`;
    groups.set(key, [...(groups.get(key) || []), record]);
  }

  const duplicates: DuplicateGroup[] = [];
  for (const [key, candidates] of groups) {
    if (candidates.length < 2) continue;
    const near = candidates.filter((candidate, index) =>
      candidates.some((other, otherIndex) => {
        if (index === otherIndex) return false;
        const a = dayOf(candidate);
        const b = dayOf(other);
        return a !== null && b !== null && Math.abs(a - b) <= windowDays * DAY_MS;
      }),
    );
    if (near.length > 1) {
      duplicates.push({
        company: candidates[0].company,
        cents: Number(key.split('|')[1]),
        transactions: near.sort((a, b) => (dayOf(a) || 0) - (dayOf(b) || 0)),
      });
    }
  }
  return duplicates.sort((a, b) => b.transactions.length - a.transactions.length);
}

export function isRoundDollar(transaction: AuditTransaction): boolean {
  return centsOf(transaction) % 100 === 0;
}

export function isFullHundred(transaction: AuditTransaction): boolean {
  return centsOf(transaction) % 10_000 === 0;
}

export interface ThresholdFinding {
  limit: number;
  transactions: AuditTransaction[];
}

/** Amounts in the top 5% below each approval limit (the limit itself is excluded). */
export function findThresholdProximity(
  records: AuditTransaction[],
  limits: number[] = [500, 1000, 5000],
): ThresholdFinding[] {
  return limits.map((limit) => {
    const limitCents = Math.round(limit * 100);
    const lowerBound = Math.floor(limitCents * 0.95);
    return {
      limit,
      transactions: records.filter((record) => {
        const cents = centsOf(record);
        return cents >= lowerBound && cents < limitCents;
      }),
    };
  });
}

export function isWeekendPosting(transaction: AuditTransaction): boolean {
  const day = parseLedgerDate(transaction.date)?.getDay();
  return day === 0 || day === 6;
}

/** Expense-side entries with no linked receipt or source document. */
export function findMissingEvidence(records: AuditTransaction[]): AuditTransaction[] {
  return records.filter((record) =>
    (record.kind === 'expense' || record.kind === 'ap_bill') &&
    !record.documentUrl && !record.receiptId && !record.receiptStoragePath,
  );
}
