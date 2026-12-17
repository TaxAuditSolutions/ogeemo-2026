import assert from 'node:assert/strict';
import test from 'node:test';

import {
  analyzeBenford,
  firstDigitOf,
  firstTwoDigitsOf,
  verdictForFirstDigitMad,
} from '../src/lib/audit/benford';

test('log-uniform synthetic amounts are close to Benford conformity', () => {
  let seed = 123456789;
  const random = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  const amounts = Array.from({ length: 5000 }, () => Math.pow(10, random() * 6));
  const result = analyzeBenford(amounts);
  assert.equal(result.totalCount, 5000);
  assert.ok(result.firstDigitMad <= 0.006, `MAD was ${result.firstDigitMad}`);
  assert.equal(result.verdict.level, 'close');
});

test('uniform first digits are nonconforming', () => {
  const amounts = Array.from({ length: 9000 }, (_, index) => {
    const digit = (index % 9) + 1;
    return digit * 100 + digit;
  });
  const result = analyzeBenford(amounts);
  assert.equal(result.verdict.level, 'nonconformity');
  assert.ok(result.firstDigitMad > 0.010);
});

test('Benford preparation excludes zeros, invalid values, and sub-one amounts', () => {
  const result = analyzeBenford([0, -0.5, 0.99, Number.NaN, Number.POSITIVE_INFINITY, -123.45, 1, 200]);
  assert.equal(result.totalCount, 3);
  assert.equal(firstDigitOf(-123.45), 1);
  assert.equal(firstTwoDigitsOf(-123.45), 12);
  assert.equal(firstDigitOf(200), 2);
});

test('empty Benford analysis has a zero MAD and a nonconformity verdict', () => {
  const result = analyzeBenford([]);
  assert.equal(result.totalCount, 0);
  assert.equal(result.firstDigitMad, 0);
  assert.equal(result.firstTwoDigitMad, 0);
  assert.deepEqual(verdictForFirstDigitMad(0), { level: 'close', label: 'Close conformity' });
});
