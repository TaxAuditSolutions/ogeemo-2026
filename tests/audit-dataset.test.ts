import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAuditDateRange, prepareAuditTransactions } from '../src/lib/audit/dataset';
import type { AuditTransaction } from '../src/lib/audit/types';

function record(overrides: Partial<AuditTransaction> = {}): AuditTransaction {
  return {
    sourceCollection: 'expenseTransactions',
    sourceId: 'expense-1',
    kind: 'expense',
    date: '2026-01-15',
    company: 'Vendor',
    description: 'Test expense',
    totalAmount: 123.45,
    sourceHref: '/accounting/ledgers?tab=expenses',
    ...overrides,
  };
}

test('audit date ranges use Canadian-safe local calendar dates', () => {
  const current = buildAuditDateRange('current_year', { now: new Date(2026, 5, 10) });
  assert.equal(current.from?.getFullYear(), 2026);
  assert.equal(current.from?.getMonth(), 0);
  assert.equal(current.to?.getMonth(), 11);

  const custom = buildAuditDateRange('custom', {
    customFrom: '2026-01-01',
    customTo: '2026-12-31',
  });
  assert.equal(custom.from?.getFullYear(), 2026);
  assert.equal(custom.to?.getFullYear(), 2026);
});

test('dataset preparation reports exclusions and keeps credits by absolute value', () => {
  const prepared = prepareAuditTransactions([
    record({ sourceId: '1', totalAmount: 0 }),
    record({ sourceId: '2', totalAmount: 0.5 }),
    record({ sourceId: '3', totalAmount: Number.NaN }),
    record({ sourceId: '4', date: 'not-a-date', totalAmount: 100 }),
    record({ sourceId: '5', totalAmount: -123.45 }),
  ], {
    from: new Date(2026, 0, 1),
    to: new Date(2026, 11, 31),
    label: '2026',
  });

  assert.equal(prepared.loadedCount, 5);
  assert.equal(prepared.transactions.length, 1);
  assert.equal(prepared.transactions[0].totalAmount, 123.45);
  assert.equal(prepared.exclusions.zeroAmount, 1);
  assert.equal(prepared.exclusions.belowOne, 1);
  assert.equal(prepared.exclusions.invalidAmount, 1);
  assert.equal(prepared.exclusions.invalidDate, 1);
});

test('draft invoices are excluded by the existing invoice reader and evidence deduplicates records', () => {
  const prepared = prepareAuditTransactions([
    record({ sourceId: 'income-1', sourceCollection: 'incomeTransactions', kind: 'income', receiptId: 'receipt-1' }),
    record({ sourceId: 'expense-1', sourceCollection: 'expenseTransactions', kind: 'expense', receiptId: 'receipt-1' }),
  ], { label: 'All dates' });
  assert.equal(prepared.transactions.length, 1);
  assert.equal(prepared.exclusions.duplicates, 1);
});
