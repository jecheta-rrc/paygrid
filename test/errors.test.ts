import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiError } from '../src/errors.ts';

test('maps expected API failures', () => {
  assert.deepEqual(apiError(new Error('IDEMPOTENCY_CONFLICT')), {
    status: 409,
    error: 'IDEMPOTENCY_CONFLICT',
  });
  for (const error of [new Error('INVALID_INPUT'), new SyntaxError('invalid JSON')]) {
    assert.deepEqual(apiError(error), { status: 400, error: 'INVALID_INPUT' });
  }
});

test('redacts unexpected internal failures', () => {
  for (const error of [new Error('private database details'), null, 'unknown']) {
    assert.deepEqual(apiError(error), { status: 500, error: 'INTERNAL_ERROR' });
  }
});
