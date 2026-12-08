import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { readJsonBody } from '../src/http-body.ts';

const parse = (value: string) => readJsonBody(Readable.from([Buffer.from(value)]));

test('parses JSON objects and rejects invalid shapes', async () => {
  assert.deepEqual(await parse('{"amount":100}'), { amount: 100 });
  for (const value of ['null', '[]', '1', '"text"']) {
    await assert.rejects(parse(value), /INVALID_INPUT/);
  }
  await assert.rejects(parse('{'), SyntaxError);
});

test('enforces the request limit in bytes', async () => {
  assert.equal(await parse('é'.repeat(4097)), null);
  assert.equal(await parse('x'.repeat(8193)), null);
});
