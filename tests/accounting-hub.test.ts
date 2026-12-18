import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { ACCOUNTING_HUB_GROUPS, getAccountingBackLabel, resolveAccountingHubMode } from '../src/lib/accounting-hub-options';
import { accountingMenuItems } from '../src/data/accounting-menu-items';
import { FIELD_OPERATIONS_CARDS } from '../src/lib/field-operations-options';
import { allMenuItems } from '../src/lib/menu-items';

const params = (query: Record<string, string>) => ({
  get(key: string) {
    return key in query ? query[key] : null;
  },
});

test('opening /accounting with no query params shows the action cards view', () => {
  assert.equal(resolveAccountingHubMode(params({})), 'cards');
  assert.equal(resolveAccountingHubMode(null), 'cards');
});

test('opening /accounting?view=quick-nav shows the Quick Navigation shortcuts grid', () => {
  assert.equal(resolveAccountingHubMode(params({ view: 'quick-nav' })), 'quick-nav');
  assert.equal(resolveAccountingHubMode(params({ mode: 'shortcuts' })), 'quick-nav');
});

test('every Accounting Hub card group has balanced 2-column rows and resolves to a valid accounting destination', () => {
  const validHrefs = new Set([
    ...accountingMenuItems.map((item) => item.href),
    '/accounting/manage-navigation',
  ]);

  assert.equal(ACCOUNTING_HUB_GROUPS.length, 6);
  for (const group of ACCOUNTING_HUB_GROUPS) {
    assert.ok(group.items.length > 0 && group.items.length % 2 === 0, `${group.heading} should have an even number of cards`);
    for (const card of group.items) {
      assert.ok(card.title.trim().length > 0);
      assert.ok(card.description.trim().length > 0);
      if (card.href) {
        assert.ok(validHrefs.has(card.href), `${card.href} must be a valid accounting route`);
      } else {
        assert.equal(card.mode, 'quick-nav');
      }
    }
  }

  const quoteCard = ACCOUNTING_HUB_GROUPS.flatMap((g) => g.items).find((c) => c.id === 'manage-quotes');
  assert.ok(quoteCard, 'expected Manage Quotes & Work Orders card on Accounting Hub');
  assert.equal(quoteCard.title, 'Manage Quotes & Work Orders');
  assert.equal(quoteCard.href, '/accounting/quotes');

  const loanCard = ACCOUNTING_HUB_GROUPS.flatMap((g) => g.items).find((c) => c.id === 'loan-manager');
  assert.ok(loanCard, 'expected Loan Manager card on Accounting Hub');
  assert.equal(loanCard.href, '/accounting/loan-manager');

  const bankCard = ACCOUNTING_HUB_GROUPS.flatMap((g) => g.items).find((c) => c.id === 'bank-statements');
  assert.ok(bankCard, 'expected Bank & Credit Card Accounts card on Accounting Hub');
  assert.equal(bankCard.title, 'Bank & Credit Card Accounts');
  assert.equal(bankCard.href, '/accounting/bank-statements');

  const aiAuditCard = ACCOUNTING_HUB_GROUPS.flatMap((g) => g.items).find((c) => c.id === 'ai-audit');
  assert.ok(aiAuditCard, 'expected AI Accounting Audit card on Accounting Hub');
  assert.equal(aiAuditCard.title, 'AI Accounting Audit');
  assert.equal(aiAuditCard.href, '/accounting/ai-audit');
  assert.ok(accountingMenuItems.some((item) => item.href === '/accounting/ai-audit' && item.label === 'AI Accounting Audit'));
});

test('the Auditor checklist offers a route to the AI accounting audit', () => {
  const auditReadiness = readFileSync('src/app/(app)/accounting/audit-readiness/page.tsx', 'utf8');
  assert.match(auditReadiness, /Check Audit Readiness/);
  assert.match(auditReadiness, /href="\/accounting\/ai-audit"/);
});

test('back navigation labels identify the nearest parent destination', () => {
  assert.equal(getAccountingBackLabel('Quote Manager'), 'Back to Quote Manager');
  assert.equal(getAccountingBackLabel('Accounting Hub'), 'Back to Accounting Hub');
  assert.equal(getAccountingBackLabel('Accounts Receivable'), 'Back to Accounts Receivable');
});

test('the financial snapshot card leads to the income statement report', () => {
  const card = ACCOUNTING_HUB_GROUPS.flatMap((group) => group.items).find((item) => item.id === 'financial-snapshot');
  assert.equal(card?.href, '/accounting/financial-snapshot');
  const snapshot = readFileSync('src/components/accounting/financial-snapshot-view.tsx', 'utf8');
  assert.match(snapshot, /<Link href="\/accounting\/reports\/income-statement">View Income Statement<\/Link>/);
});

test('the financial snapshot does not show a back button to the loan manager', () => {
  const snapshot = readFileSync('src/components/accounting/financial-snapshot-view.tsx', 'utf8');
  assert.doesNotMatch(snapshot, /showLoanManagerButton/);
});

test('Field Operations hub exposes the existing work, field, schedule, report, and worker destinations', () => {
  assert.equal(FIELD_OPERATIONS_CARDS.length, 6);
  assert.deepEqual(
    FIELD_OPERATIONS_CARDS.map((card) => card.href),
    [
      '/accounting/work-orders',
      '/field-operations/dispatch',
      '/field-app',
      '/calendar',
      '/reports/work-activity',
      '/workers',
    ],
  );
});

test('all menu destinations are unique React key values and Field Operations is not duplicated', () => {
  const hrefs = allMenuItems.map((item) => item.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.equal(hrefs.filter((href) => href === '/field-operations').length, 0);
});
