import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import amqp from 'amqplib';
import { createClient } from 'redis';
import { PostgresEngine } from '../src/postgres.ts';
async function until(fn: () => Promise<boolean>) {
  for (let i = 0; i < 120; i++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw Error('Timed out waiting for event');
}
test(
  'outbox delivery, replay, worker restart, dead letter and Redis',
  {
    skip:
      !process.env.TEST_AMQP_URL || !process.env.TEST_REDIS_URL || !process.env.TEST_DATABASE_URL,
    timeout: 120000,
  },
  async () => {
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const broker = await amqp.connect(process.env.TEST_AMQP_URL!);
    const ch = await broker.createConfirmChannel();
    const redis = createClient({ url: process.env.TEST_REDIS_URL });
    await redis.connect();
    const workers: ReturnType<typeof spawn>[] = [];
    const start = (role: string) => {
      const p = spawn(process.execPath, ['src/events.ts', role], {
        env: {
          ...process.env,
          DATABASE_URL: process.env.TEST_DATABASE_URL,
          AMQP_URL: process.env.TEST_AMQP_URL,
          REDIS_URL: process.env.TEST_REDIS_URL,
        },
        stdio: 'inherit',
      });
      workers.push(p);
      return p;
    };
    try {
      for (const name of ['001_init', '002_outbox'])
        await pool.query(
          await readFile(new URL('../db/' + name + '.sql', import.meta.url), 'utf8'),
        );
      await ch.assertQueue('payments.dead', { durable: true });
      await ch.assertQueue('payments.events', {
        durable: true,
        arguments: { 'x-dead-letter-exchange': '', 'x-dead-letter-routing-key': 'payments.dead' },
      });
      const engine = new PostgresEngine(pool),
        p = await engine.create(randomUUID(), 2500, 'CAD');
      const event = (await pool.query('SELECT * FROM outbox WHERE payment_id=$1', [p.id])).rows[0];
      const publisher = start('publisher');
      await until(
        async () =>
          !!(await pool.query('SELECT published_at FROM outbox WHERE id=$1', [event.id])).rows[0]
            .published_at,
      );
      const consumer = start('consumer');
      const processed = async () =>
        Number(
          (await pool.query('SELECT count(*) FROM processed_events WHERE event_id=$1', [event.id]))
            .rows[0].count,
        );
      await until(async () => (await processed()) === 1);
      await until(async () => Number(await redis.get('paygrid:metrics:acknowledged')) >= 1);
      const before = Number(await redis.get('paygrid:metrics:acknowledged'));
      const stopped = new Promise((resolve) => consumer.once('exit', resolve));
      consumer.kill();
      await stopped;
      ch.sendToQueue('payments.events', Buffer.from(JSON.stringify(event)), { persistent: true });
      await ch.waitForConfirms();
      start('consumer');
      await until(async () => Number(await redis.get('paygrid:metrics:acknowledged')) > before);
      assert.equal(await processed(), 1);
      const deadBefore = (await ch.checkQueue('payments.dead')).messageCount;
      ch.sendToQueue('payments.events', Buffer.from('invalid json'));
      await ch.waitForConfirms();
      await until(async () => (await ch.checkQueue('payments.dead')).messageCount > deadBefore);
      await until(async () => Number(await redis.get('paygrid:metrics:dead_lettered')) >= 1);
      assert.equal(publisher.exitCode, null);
    } finally {
      for (const w of workers) w.kill();
      await redis.quit();
      await broker.close();
      await pool.end();
    }
  },
);
