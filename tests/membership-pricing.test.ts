import assert from 'node:assert/strict';
import test from 'node:test';

import { calculateMembershipPrice, calculateSubscriptionPrice } from '../src/core/organization-service';
import { MEMBERSHIP_FEE, SUBSCRIPTION_FEE } from '../src/lib/constants';

test('subscription includes five seats at the current monthly fee', () => {
  assert.equal(SUBSCRIPTION_FEE, 35);
  assert.equal(MEMBERSHIP_FEE, 35);
  for (const seats of [1, 2, 5]) {
    assert.equal(calculateSubscriptionPrice(seats), 35);
    assert.equal(calculateMembershipPrice(seats), 35);
  }
});

test('each additional seat adds $5 per month', () => {
  assert.equal(calculateSubscriptionPrice(6), 40);
  assert.equal(calculateSubscriptionPrice(10), 60);
  assert.equal(calculateSubscriptionPrice(50), 260);
});
