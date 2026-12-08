import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retry } from '../src/retry.ts';
test('recovers from transient failure', async () => {
  let n = 0;
  assert.equal(
    await retry(
      async () => {
        if (++n < 3) throw Error('temporary');
        return 42;
      },
      4,
      1,
    ),
    42,
  );
  assert.equal(n, 3);
});
test('retry budget is bounded', async () => {
  let n = 0;
  await assert.rejects(
    retry(
      async () => {
        n++;
        throw Error('failure');
      },
      3,
      1,
    ),
    /failure/,
  );
  assert.equal(n, 3);
});
