import { test } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PostgresEngine } from '../src/postgres.ts';
test(
  'persistent concurrent idempotency and balanced ledger',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      await pool.query(await readFile(new URL('../db/001_init.sql', import.meta.url), 'utf8'));
      await pool.query(await readFile(new URL('../db/002_outbox.sql', import.meta.url), 'utf8'));
      const e = new PostgresEngine(pool),
        key = randomUUID();
      const results = await Promise.all(
        Array.from({ length: 8 }, () => e.create(key, 2500, 'CAD')),
      );
      assert.equal(new Set(results.map((p) => p.id)).size, 1);
      assert.equal((await e.entries()).filter((x) => x.paymentId === results[0].id).length, 2);
      assert.equal((await e.reconcile()).find((x) => x.paymentId === results[0].id).balanced, true);
      await assert.rejects(e.create(key, 2501, 'CAD'), /IDEMPOTENCY_CONFLICT/);
      assert.equal(
        (
          await pool.query('SELECT count(*)::int AS n FROM audit_events WHERE payment_id=$1', [
            results[0].id,
          ])
        ).rows[0].n,
        1,
      );
      assert.equal(
        (
          await pool.query('SELECT count(*)::int AS n FROM outbox WHERE payment_id=$1', [
            results[0].id,
          ])
        ).rows[0].n,
        1,
      );
    } finally {
      await pool.end();
    }
  },
);
