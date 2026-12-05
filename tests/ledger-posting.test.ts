import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { getLedgerPostingNotice } from '../src/lib/ledger-posting';

test('posting buttons choose the entry type independently of the ledger tab', () => {
  const ledger = readFileSync('src/components/accounting/ledgers-view.tsx', 'utf8');
  assert.match(ledger, /onClick=\{\(\) => handleNewTransaction\('income'\)\}>\s*<PlusCircle[^>]*\/> Post Income/);
  assert.match(ledger, /onClick=\{\(\) => handleNewTransaction\('expense'\)\}>\s*<PlusCircle[^>]*\/> Post Expense/);
  assert.match(ledger, /setTransactionToEdit\(null\);\s*setNewTransactionType\(type\);\s*setIsTransactionDialogOpen\(true\)/);
  assert.match(ledger, /initialType=\{newTransactionType\}/);
});

test('switching entry types clears the old category while editing keeps the original type', () => {
  const dialog = readFileSync('src/components/accounting/transaction-dialog.tsx', 'utf8');
  assert.match(dialog, /if \(nextType !== transactionType\) \{\s*form\.setValue\('category', ''/);
  assert.match(dialog, /disabled=\{!!transactionToEdit\}/);
  assert.match(dialog, /if \(transactionToEdit\) \{[\s\S]*?setTransactionType\(type\)/);
});

test('posting notice identifies views that can hide an entry', () => {
  const entry = { type: 'expense' as const, date: '2026-12-05' };
  const view = { activeTab: 'all', showDuplicatesOnly: false };
  assert.equal(getLedgerPostingNotice(entry, view), undefined);
  assert.equal(getLedgerPostingNotice(entry, { ...view, activeTab: 'expenses' }), undefined);
  assert.ok(getLedgerPostingNotice(entry, { ...view, activeTab: 'income' }));
  assert.ok(getLedgerPostingNotice({ ...entry, type: 'income' }, { ...view, activeTab: 'expenses' }));
  assert.ok(getLedgerPostingNotice(entry, { ...view, startDate: new Date(2026, 11, 6) }));
  assert.ok(getLedgerPostingNotice(entry, { ...view, endDate: new Date(2026, 11, 4) }));
  assert.equal(getLedgerPostingNotice(entry, { ...view, endDate: new Date(2026, 11, 5) }), undefined);
  assert.ok(getLedgerPostingNotice(entry, { ...view, showDuplicatesOnly: true }));
});

test('only newly posted ledger entries trigger the filtered-view notice', () => {
  const dialog = readFileSync('src/components/accounting/transaction-dialog.tsx', 'utf8');
  assert.match(dialog, /if \(!transactionToEdit && \(transactionType === 'income' \|\| transactionType === 'expense'\)\) \{\s*onLedgerPosted\?\.\(\{ type: transactionType, date: values\.date \}\)/);
});
