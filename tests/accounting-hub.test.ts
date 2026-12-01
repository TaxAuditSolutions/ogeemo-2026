import assert from 'node:assert/strict';
import test from 'node:test';

import { ACCOUNTING_HUB_GROUPS, getAccountingBackLabel, resolveAccountingHubMode } from '../src/lib/accounting-hub-options';
import { accountingMenuItems } from '../src/data/accounting-menu-items';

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

  assert.equal(ACCOUNTING_HUB_GROUPS.length, 5);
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
});

test('back navigation labels identify the nearest parent destination', () => {
  assert.equal(getAccountingBackLabel('Quote Manager'), 'Back to Quote Manager');
  assert.equal(getAccountingBackLabel('Accounting Hub'), 'Back to Accounting Hub');
  assert.equal(getAccountingBackLabel('Accounts Receivable'), 'Back to Accounts Receivable');
});
