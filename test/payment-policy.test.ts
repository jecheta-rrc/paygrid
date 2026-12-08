import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePayment, paymentStatus } from '../src/payment-policy.ts';

test('payment validation rejects invalid boundaries and types', () => {
  for (const amount of [0, -1, 1.5, NaN, Infinity, 100_000_001, '100']) {
    assert.throws(() => validatePayment('key', amount, 'CAD'), /INVALID_INPUT/);
  }
  for (const key of ['', ' ', 'x'.repeat(129), undefined]) {
    assert.throws(() => validatePayment(key, 100, 'CAD'), /INVALID_INPUT/);
  }
  assert.throws(() => validatePayment('key', 100, 'EUR'), /INVALID_INPUT/);
  assert.doesNotThrow(() => validatePayment('key', 100_000_000, 'USD'));
});

test('synthetic risk threshold is consistent', () => {
  assert.equal(paymentStatus(1_000_000), 'captured');
  assert.equal(paymentStatus(1_000_001), 'declined');
});
