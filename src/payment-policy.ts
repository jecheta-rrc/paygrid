import { DomainError } from './errors.ts';
export const MAX_PAYMENT_CENTS = 100_000_000;
export const RISK_THRESHOLD_CENTS = 1_000_000;
export type Currency = 'CAD' | 'USD';
export type PaymentStatus = 'captured' | 'declined';

/** Validate untrusted payment input before any persistence operation. */
export function validatePayment(key: unknown, amount: unknown, currency: unknown): void {
  if (
    typeof key !== 'string' ||
    !key.trim() ||
    key.length > 128 ||
    typeof amount !== 'number' ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount > MAX_PAYMENT_CENTS ||
    (currency !== 'CAD' && currency !== 'USD')
  ) {
    throw new DomainError('INVALID_INPUT');
  }
}

/** Synthetic risk policy; not a real financial risk assessment. */
export function paymentStatus(amount: number): PaymentStatus {
  return amount > RISK_THRESHOLD_CENTS ? 'declined' : 'captured';
}
