import { DomainError } from './errors.ts';
import { validatePayment, paymentStatus } from './payment-policy.ts';
import { randomUUID } from 'node:crypto';
export type Payment = {
  id: string;
  amount: number;
  currency: 'CAD' | 'USD';
  status: 'captured' | 'declined';
  createdAt: string;
};
export class PaymentEngine {
  private records = new Map<string, Payment>();
  private keys = new Map<string, { fingerprint: string; payment: Payment }>();
  private ledger: { paymentId: string; account: string; amount: number; currency: string }[] = [];
  create(key: string, amount: number, currency: 'CAD' | 'USD'): Payment {
    validatePayment(key, amount, currency);
    const fingerprint = JSON.stringify([amount, currency]);
    const previous = this.keys.get(key);
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new DomainError('IDEMPOTENCY_CONFLICT');
      return { ...previous.payment };
    }
    const payment: Payment = {
      id: randomUUID(),
      amount,
      currency,
      status: paymentStatus(amount),
      createdAt: new Date().toISOString(),
    };
    if (payment.status === 'captured')
      this.ledger.push(
        { paymentId: payment.id, account: 'processor_receivable', amount, currency },
        { paymentId: payment.id, account: 'merchant_payable', amount: -amount, currency },
      );
    this.records.set(payment.id, payment);
    this.keys.set(key, { fingerprint, payment });
    return { ...payment };
  }
  list() {
    return [...this.records.values()].map((p) => ({ ...p }));
  }
  entries() {
    return this.ledger.map((e) => ({ ...e }));
  }
  reconcile() {
    return this.list()
      .filter((p) => p.status === 'captured')
      .map((p) => {
        const entries = this.ledger.filter((e) => e.paymentId === p.id);
        return {
          paymentId: p.id,
          balanced:
            entries.length === 2 &&
            entries.every((e) => e.currency === p.currency) &&
            entries.some((e) => e.account === 'processor_receivable' && e.amount === p.amount) &&
            entries.some((e) => e.account === 'merchant_payable' && e.amount === -p.amount),
        };
      });
  }
}
