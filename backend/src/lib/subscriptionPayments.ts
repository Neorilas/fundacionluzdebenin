import Stripe from 'stripe';

// Subscription renewals are not stored in the DB (Donation.paidAt is only the
// first charge), so the payment history is always read from Stripe.

export interface SubscriptionPayment {
  id: string;
  period: string;   // ISO date of the renewal this charge belongs to
  paidAt: string;   // ISO date the money was actually collected (retries can take days)
  amount: number;   // cents, net of refunds
  refunded: number; // cents
}

export interface SubscriptionSummary {
  total: number;    // cents, net of refunds
  payments: SubscriptionPayment[]; // newest first
}

type InvoiceLike = Pick<Stripe.Invoice, 'id' | 'status' | 'amount_paid' | 'created'> & {
  status_transitions: Pick<Stripe.Invoice.StatusTransitions, 'paid_at'>;
  payments?: { data: { payment: { payment_intent?: string | { id: string } | null } }[] };
};
type ChargeLike = Pick<Stripe.Charge, 'amount_refunded'> & {
  payment_intent: string | { id: string } | null;
};

const idOf = (ref: string | { id: string } | null | undefined) => (typeof ref === 'string' ? ref : ref?.id);
const toIso = (seconds: number) => new Date(seconds * 1000).toISOString();

export function summarizePayments(invoices: InvoiceLike[], charges: ChargeLike[]): SubscriptionSummary {
  const refundedByIntent = new Map<string, number>();
  for (const charge of charges) {
    const intent = idOf(charge.payment_intent);
    if (intent) refundedByIntent.set(intent, (refundedByIntent.get(intent) ?? 0) + charge.amount_refunded);
  }

  const payments = invoices
    .filter(i => i.status === 'paid' && i.amount_paid > 0)
    .sort((a, b) => b.created - a.created)
    .map(i => {
      const refunded = (i.payments?.data ?? []).reduce(
        (sum, p) => sum + (refundedByIntent.get(idOf(p.payment.payment_intent) ?? '') ?? 0), 0);
      return {
        id: i.id as string,
        period: toIso(i.created),
        paidAt: toIso(i.status_transitions.paid_at ?? i.created),
        amount: Math.max(0, i.amount_paid - refunded),
        refunded,
      };
    });

  return { total: payments.reduce((sum, p) => sum + p.amount, 0), payments };
}

export async function fetchSubscriptionSummary(
  stripe: Stripe,
  subscriptionId: string,
  customerId: string | null,
): Promise<SubscriptionSummary> {
  const options = { timeout: 10_000 };
  const [invoices, charges] = await Promise.all([
    stripe.invoices
      .list({ subscription: subscriptionId, status: 'paid', limit: 100, expand: ['data.payments'] }, options)
      .autoPagingToArray({ limit: 1000 }),
    customerId
      ? stripe.charges.list({ customer: customerId, limit: 100 }, options).autoPagingToArray({ limit: 1000 })
      : [],
  ]);
  return summarizePayments(invoices, charges);
}
