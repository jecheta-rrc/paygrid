import pg from 'pg';
import amqp from 'amqplib';
import { retry } from './retry.ts';
import { createMetricsCache } from './cache.ts';
const metrics = process.env.REDIS_URL
  ? await createMetricsCache(process.env.REDIS_URL).catch(() => null)
  : null;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
if (!process.env.DATABASE_URL || !process.env.AMQP_URL)
  throw new Error('DATABASE_URL and AMQP_URL required');
const connection = await retry(() => amqp.connect(process.env.AMQP_URL!), 5, 500);
connection.on('error', (e) => console.error('Broker error', e));
connection.on('close', () => process.exit(1));
const channel = await connection.createConfirmChannel();
await channel.assertQueue('payments.dead', { durable: true });
await channel.assertQueue('payments.events', {
  durable: true,
  arguments: { 'x-dead-letter-exchange': '', 'x-dead-letter-routing-key': 'payments.dead' },
});
await channel.prefetch(8);
if (process.argv[2] === 'consumer') {
  await channel.consume('payments.events', async (msg) => {
    if (!msg) return;
    try {
      const event = JSON.parse(msg.content.toString());
      await retry(() =>
        pool.query(
          'INSERT INTO processed_events(event_id,payment_id) VALUES($1,$2) ON CONFLICT(event_id) DO NOTHING',
          [event.id, event.payment_id],
        ),
      );
      channel.ack(msg);
      void metrics?.record('acknowledged');
    } catch (e) {
      console.error('Event processing failed', e);
      channel.nack(msg, false, false);
      void metrics?.record('dead_lettered');
    }
  });
} else {
  while (true) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        'SELECT * FROM outbox WHERE published_at IS NULL ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED',
      );
      for (const event of rows) {
        channel.sendToQueue('payments.events', Buffer.from(JSON.stringify(event)), {
          persistent: true,
          messageId: event.id,
          contentType: 'application/json',
        });
        await channel.waitForConfirms();
        await client.query('UPDATE outbox SET published_at=now() WHERE id=$1', [event.id]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      console.error('Publish failed', e);
    } finally {
      client.release();
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}
