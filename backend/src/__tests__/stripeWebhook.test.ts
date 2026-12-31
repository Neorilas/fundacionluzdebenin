import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import Stripe from 'stripe';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

type Row = { stripeSubscriptionId: string; status: string; donorEmail?: string; id?: string; donorFullName?: string | null };
type Where = { stripeSubscriptionId: string; status?: string | { not?: string; notIn?: string[] } };

// Minimal in-memory donation table: enough to apply the webhook's real filters.
const db = vi.hoisted(() => ({ rows: [] as { stripeSubscriptionId: string; status: string; donorEmail?: string; id?: string; donorFullName?: string | null }[] }));

vi.mock('../lib/prisma', () => {
  const matches = (row: Row, { stripeSubscriptionId, status }: Where) => {
    if (row.stripeSubscriptionId !== stripeSubscriptionId) return false;
    if (status === undefined) return true;
    if (typeof status === 'string') return row.status === status;
    return row.status !== status.not && !status.notIn?.includes(row.status);
  };
  return {
    default: {
      donation: {
        findFirst: async ({ where }: { where: Where }) =>
          db.rows.find(r => matches(r, where)) ?? null,
        findUnique: async ({ where }: { where: { id: string } }) => db.rows.find(r => r.id === where.id) ?? null,
        update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) =>
          Object.assign(db.rows.find(r => r.id === where.id)!, data),
        updateMany: async ({ where, data }: { where: Where; data: Partial<Row> }) => {
          const hit = db.rows.filter(r => matches(r, where));
          hit.forEach(r => Object.assign(r, data));
          return { count: hit.length };
        },
      },
    },
  };
});

vi.mock('../lib/mailer', () => ({
  sendPaymentFailedNotification: vi.fn(),
  sendDonationThankYou: vi.fn(),
}));

import webhookRouter from '../routes/public/stripeWebhook';
import { sendPaymentFailedNotification } from '../lib/mailer';

const SECRET = 'whsec_test';
const stripe = new Stripe('sk_test_dummy');
let server: Server;
let url: string;

const send = (type: string, subscription: string | null) =>
  sendObject(type, { parent: subscription ? { subscription_details: { subscription } } : null });

async function sendObject(type: string, object: unknown) {
  const payload = JSON.stringify({
    id: 'evt_test',
    object: 'event',
    type,
    data: { object },
  });
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET }),
    },
    body: payload,
  });
  return res.status;
}

describe('Stripe webhook: subscription renewals', () => {
  beforeAll(async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_dummy');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', SECRET);
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const app = express();
    app.use('/', webhookRouter);
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  });

  afterAll(async () => {
    await new Promise(resolve => server.close(resolve));
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    db.rows = [];
    vi.mocked(sendPaymentFailedNotification).mockClear();
  });

  it('stores the cardholder full name when the checkout is paid', async () => {
    db.rows = [{ id: 'd_1', stripeSubscriptionId: '', status: 'pending' }];
    expect(await sendObject('checkout.session.completed', {
      metadata: { donationId: 'd_1' }, subscription: 'sub_1', customer_details: { name: 'ANA RUIZ GIL' },
    })).toBe(200);
    expect(db.rows[0]).toMatchObject({ status: 'completed', stripeSubscriptionId: 'sub_1', donorFullName: 'Ana Ruiz Gil' });
  });

  it('recovers a failed subscription when a retry is charged', async () => {
    db.rows = [{ stripeSubscriptionId: 'sub_1', status: 'completed' }];
    expect(await send('invoice.payment_failed', 'sub_1')).toBe(200);
    expect(db.rows[0].status).toBe('failed');
    expect(await send('invoice.payment_succeeded', 'sub_1')).toBe(200);
    expect(db.rows[0].status).toBe('completed');
  });

  it.each(['pending', 'canceled', 'expired', 'completed'])('leaves a %s donation untouched', async status => {
    db.rows = [{ stripeSubscriptionId: 'sub_1', status }];
    expect(await send('invoice.payment_succeeded', 'sub_1')).toBe(200);
    expect(db.rows[0].status).toBe(status);
  });

  it('keeps a canceled subscription canceled when a late failure arrives, without emailing', async () => {
    db.rows = [{ stripeSubscriptionId: 'sub_1', status: 'canceled', donorEmail: 'a@b.com' }];
    expect(await send('invoice.payment_failed', 'sub_1')).toBe(200);
    expect(db.rows[0].status).toBe('canceled');
    expect(sendPaymentFailedNotification).not.toHaveBeenCalled();
  });

  it('notifies the admin once per failure streak', async () => {
    db.rows = [{ stripeSubscriptionId: 'sub_1', status: 'completed', donorEmail: 'a@b.com' }];
    await send('invoice.payment_failed', 'sub_1');
    await send('invoice.payment_failed', 'sub_1');
    expect(sendPaymentFailedNotification).toHaveBeenCalledTimes(1);
  });

  it('does not touch other subscriptions', async () => {
    db.rows = [{ stripeSubscriptionId: 'sub_2', status: 'failed' }];
    await send('invoice.payment_succeeded', 'sub_1');
    expect(db.rows[0].status).toBe('failed');
  });

  it('ignores invoices without a subscription', async () => {
    db.rows = [{ stripeSubscriptionId: 'sub_1', status: 'failed' }];
    expect(await send('invoice.payment_succeeded', null)).toBe(200);
    expect(db.rows[0].status).toBe('failed');
  });
});
