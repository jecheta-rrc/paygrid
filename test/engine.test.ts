import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PaymentEngine } from '../src/engine.ts';
test('duplicate requests produce one payment and one balanced journal', () => {
  const e = new PaymentEngine();
  const a = e.create('key', 2500, 'CAD');
  assert.deepEqual(e.create('key', 2500, 'CAD'), a);
  assert.equal(e.list().length, 1);
  assert.equal(e.entries().length, 2);
  assert.equal(e.reconcile()[0].balanced, true);
});
test('changed payload conflicts', () => {
  const e = new PaymentEngine();
  e.create('key', 100, 'CAD');
  assert.throws(() => e.create('key', 101, 'CAD'), /IDEMPOTENCY_CONFLICT/);
});
test('invalid amounts are rejected', () => {
  const e = new PaymentEngine();
  for (const n of [0, -1, 1.5, NaN, Infinity])
    assert.throws(() => e.create('key', n, 'CAD'), /INVALID_INPUT/);
});
test('risk decline creates no ledger entries', () => {
  const e = new PaymentEngine();
  assert.equal(e.create('risk', 1000001, 'CAD').status, 'declined');
  assert.equal(e.entries().length, 0);
});
test('returned records cannot mutate internal state', () => {
  const e = new PaymentEngine();
  const p = e.create('key', 100, 'USD');
  p.amount = 999;
  assert.equal(e.list()[0].amount, 100);
});
