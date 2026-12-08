import { DomainError } from './errors.ts';
import { validatePayment, paymentStatus } from './payment-policy.ts';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
export class PostgresEngine {
  constructor(privatePool: pg.Pool) {
    this.pool = privatePool;
  }
  private pool: pg.Pool;
  async create(key: string, amount: number, currency: string) {
    validatePayment(key, amount, currency);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        'INSERT INTO payments(id,idempotency_key,amount,currency,status) VALUES($1,$2,$3,$4,$5) ON CONFLICT(idempotency_key) DO NOTHING RETURNING *',
        [randomUUID(), key, amount, currency, paymentStatus(amount)],
      );
      const p =
        inserted.rows[0] ??
        (await client.query('SELECT * FROM payments WHERE idempotency_key=$1', [key])).rows[0];
      if (p.amount !== amount || p.currency !== currency)
        throw new DomainError('IDEMPOTENCY_CONFLICT');
      if (inserted.rowCount) {
        if (p.status === 'captured')
          await client.query(
            "INSERT INTO ledger_entries(payment_id,account,amount,currency) VALUES($1,'processor_receivable',$2,$3),($1,'merchant_payable',-$2,$3)",
            [p.id, amount, currency],
          );
        await client.query('INSERT INTO audit_events(payment_id,event_type) VALUES($1,$2)', [
          p.id,
          p.status,
        ]);
        await client.query(
          'INSERT INTO outbox(id,payment_id,event_type,payload) VALUES($1,$2,$3,$4)',
          [
            randomUUID(),
            p.id,
            'payment.' + p.status,
            JSON.stringify({ amount, currency, status: p.status }),
          ],
        );
      }
      await client.query('COMMIT');
      return {
        id: p.id,
        amount: p.amount,
        currency: p.currency,
        status: p.status,
        createdAt: p.created_at,
      };
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
  async list() {
    return (
      await this.pool.query(
        'SELECT id,amount,currency,status,created_at AS "createdAt" FROM payments ORDER BY created_at',
      )
    ).rows;
  }
  async entries() {
    return (
      await this.pool.query(
        'SELECT payment_id AS "paymentId",account,amount,currency FROM ledger_entries',
      )
    ).rows;
  }
  async reconcile() {
    return (
      await this.pool.query(
        `SELECT p.id AS "paymentId", (count(l.account)=2 AND count(*) FILTER (WHERE l.account='processor_receivable' AND l.amount=p.amount AND l.currency=p.currency)=1 AND count(*) FILTER (WHERE l.account='merchant_payable' AND l.amount=-p.amount AND l.currency=p.currency)=1) AS balanced FROM payments p LEFT JOIN ledger_entries l ON l.payment_id=p.id WHERE p.status='captured' GROUP BY p.id`,
      )
    ).rows;
  }
}
