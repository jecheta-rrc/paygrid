import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiError, DomainError } from '../src/errors.ts';

test('maps expected API failures', () => {
  assert.deepEqual(apiError(new DomainError('IDEMPOTENCY_CONFLICT')), {
    status: 409,
    error: 'IDEMPOTENCY_CONFLICT',
  });
  for (const error of [new DomainError('INVALID_INPUT'), new SyntaxError('invalid JSON')]) {
    assert.deepEqual(apiError(error), { status: 400, error: 'INVALID_INPUT' });
  }
});

test('redacts unexpected internal failures', () => {
  for (const error of [
    new Error('private database details'),
    new Error('INVALID_INPUT'),
    null,
    'unknown',
  ]) {
    assert.deepEqual(apiError(error), { status: 500, error: 'INTERNAL_ERROR' });
  }
});
