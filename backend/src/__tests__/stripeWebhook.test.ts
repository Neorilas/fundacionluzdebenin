import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import Stripe from 'stripe';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

type Row = { stripeSubscriptionId: string; status: string };

// Minimal in-memory donation table: enough to apply the webhook's real filters.
const db = vi.hoisted(() => ({ rows: [] as { stripeSubscriptionId: string; status: string }[] }));

vi.mock('../lib/prisma', () => {
  const matches = (row: Row, where: { stripeSubscriptionId: string; status?: string | { not: string } }) =>
    row.stripeSubscriptionId === where.stripeSubscriptionId &&
    (where.status === undefined ||
      (typeof where.status === 'string' ? row.status === where.status : row.status !== where.status.not));
  return {
    default: {
      donation: {
        findFirst: async ({ where }: { where: Parameters<typeof matches>[1] }) =>
          db.rows.find(r => matches(r, where)) ?? null,
        updateMany: async ({ where, data }: { where: Parameters<typeof matches>[1]; data: Partial<Row> }) => {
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

const SECRET = 'whsec_test';
const stripe = new Stripe('sk_test_dummy');
let server: Server;
let url: string;

async function send(type: string, subscription: string | null) {
  const payload = JSON.stringify({
    id: 'evt_test',
    object: 'event',
    type,
    data: { object: { parent: subscription ? { subscription_details: { subscription } } : null } },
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

  beforeEach(() => { db.rows = []; });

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
