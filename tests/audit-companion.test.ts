import assert from 'node:assert/strict';
import test from 'node:test';

import {
  findMissingEvidence,
  findPossibleDuplicates,
  findThresholdProximity,
  isFullHundred,
  isRoundDollar,
  isWeekendPosting,
} from '../src/lib/audit/companion-checks';
import type { AuditTransaction } from '../src/lib/audit/types';

function record(overrides: Partial<AuditTransaction> = {}): AuditTransaction {
  return {
    sourceCollection: 'expenseTransactions',
    sourceId: '1',
    kind: 'expense',
    date: '2026-01-12',
    company: 'Office Supply Co',
    description: 'Purchase',
    totalAmount: 499.00,
    sourceHref: '/accounting/ledgers?tab=expenses',
    ...overrides,
  };
}

test('possible duplicates use company and integer cents within 30 days', () => {
  const groups = findPossibleDuplicates([
    record({ sourceId: '1', date: '2026-01-10', totalAmount: 499 }),
    record({ sourceId: '2', date: '2026-01-25', totalAmount: 499 }),
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].cents, 49900);
});

test('round-dollar and approval-threshold companion checks use cents', () => {
  const records = [
    record({ sourceId: '1', totalAmount: 500 }),
    record({ sourceId: '2', totalAmount: 499.99 }),
    record({ sourceId: '3', totalAmount: 1000 }),
  ];
  assert.equal(isRoundDollar(records[0]), true);
  assert.equal(isFullHundred(records[0]), true);
  assert.equal(isFullHundred(records[2]), true);

  const below500 = findThresholdProximity(records, [500])[0];
  assert.equal(below500.transactions.length, 1);
});

test('weekend and missing evidence checks identify review candidates', () => {
  const saturday = record({ date: '2026-01-10' });
  assert.equal(isWeekendPosting(saturday), true);
  assert.equal(isWeekendPosting(record({ date: '2026-01-12' })), false);

  const missing = findMissingEvidence([
    record({ sourceId: 'missing' }),
    record({ sourceId: 'linked', documentUrl: 'https://example.com/receipt.pdf' }),
  ]);
  assert.equal(missing.length, 1);
  assert.equal(missing[0].sourceId, 'missing');
});
