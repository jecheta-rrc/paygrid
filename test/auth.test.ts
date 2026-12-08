import { test } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { authorize, limiter } from '../src/auth.ts';
const secret = 'test-only-secret-at-least-32-bytes';
const token = (role: string, expiresIn = 60) =>
  'Bearer ' +
  jwt.sign({ role }, secret, {
    issuer: 'paygrid',
    audience: 'paygrid-api',
    subject: 'test',
    expiresIn,
  });
test('missing invalid and expired tokens denied', () => {
  assert.equal(authorize(undefined, secret), 401);
  assert.equal(authorize(token('operator', -1), secret), 401);
  assert.equal(authorize(token('unknown'), secret), 401);
  assert.equal(authorize(token('operator'), 'wrong'), 401);
});
test('auditor read only and operator write', () => {
  assert.equal(authorize(token('auditor'), secret), 200);
  assert.equal(authorize(token('auditor'), secret, true), 403);
  assert.equal(authorize(token('operator'), secret, true), 200);
  assert.equal(authorize(token('admin'), secret, true), 200);
});
test('rate limit resets', () => {
  const allow = limiter(2, 100);
  assert.equal(allow('a', 0), true);
  assert.equal(allow('a', 1), true);
  assert.equal(allow('a', 2), false);
  assert.equal(allow('a', 100), true);
});
