import { describe, it, expect } from 'vitest';
import { summarizePayments } from '../lib/subscriptionPayments';

const at = (iso: string) => Date.parse(iso) / 1000;
const invoice = (id: string, created: string, over: Record<string, unknown> = {}) => ({
  id,
  status: 'paid' as const,
  amount_paid: 5000,
  created: at(created),
  status_transitions: { paid_at: at(created) },
  payments: { data: [{ payment: { payment_intent: `pi_${id}` } }] },
  ...over,
});

describe('summarizePayments', () => {
  it('adds up every charge and lists them newest first', () => {
    const { total, payments } = summarizePayments([
      invoice('jun', '2026-06-16T18:30:00Z'),
      invoice('aug', '2026-08-16T18:30:00Z'),
      invoice('jul', '2026-07-16T18:30:00Z'),
    ], []);
    expect(total).toBe(15000);
    expect(payments.map(p => p.id)).toEqual(['aug', 'jul', 'jun']);
  });

  it('keeps the renewal month apart from the day it was collected', () => {
    const { payments } = summarizePayments([
      invoice('oct', '2026-10-31T10:00:00Z', { status_transitions: { paid_at: at('2026-11-02T10:00:00Z') } }),
    ], []);
    expect(payments[0].period).toBe('2026-10-31T10:00:00.000Z');
    expect(payments[0].paidAt).toBe('2026-11-02T10:00:00.000Z');
  });

  it('ignores unpaid and zero invoices', () => {
    const { total, payments } = summarizePayments([
      invoice('open', '2026-11-19T10:00:00Z', { status: 'open', amount_paid: 0 }),
      invoice('zero', '2026-10-19T10:00:00Z', { amount_paid: 0 }),
    ], []);
    expect(total).toBe(0);
    expect(payments).toEqual([]);
  });

  it('subtracts refunds only from the refunded charge', () => {
    const { total, payments } = summarizePayments(
      [invoice('jul', '2026-07-16T10:00:00Z'), invoice('jun', '2026-06-16T10:00:00Z')],
      [
        { payment_intent: 'pi_jul', amount_refunded: 2000 },
        { payment_intent: { id: 'pi_jun' }, amount_refunded: 0 },
        { payment_intent: 'pi_other', amount_refunded: 5000 },
        { payment_intent: null, amount_refunded: 100 },
      ],
    );
    expect(total).toBe(8000);
    expect(payments.map(p => [p.amount, p.refunded])).toEqual([[3000, 2000], [5000, 0]]);
  });

  it('returns an empty summary without invoices', () => {
    expect(summarizePayments([], [])).toEqual({ total: 0, payments: [] });
  });
});
