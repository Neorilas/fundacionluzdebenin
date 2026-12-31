import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

const h = vi.hoisted(() => ({ role: 'admin', where: null as Record<string, unknown> | null }));

const rows = [
  { id: 'd_ok', type: 'subscription', status: 'completed', stripeSubscriptionId: 'sub_1', stripeCustomerId: 'cus_1',
    donorName: 'Ana Ruiz para el orfanato', donorFullName: 'Ana Ruiz' as string | null, donorEmail: 'a@b.com', donorDni: '12345678Z', amount: 5000, currency: 'eur', createdAt: new Date() },
  { id: 'd_canceled', type: 'subscription', status: 'canceled', stripeSubscriptionId: 'sub_2', stripeCustomerId: 'cus_2',
    donorName: 'Ana', donorFullName: 'Ana María Ruiz López' as string | null, donorEmail: 'b@b.com', donorDni: '12345678z ', amount: 1500, currency: 'eur', createdAt: new Date() },
];

vi.mock('../middleware/authMiddleware', () => ({
  authMiddleware: (req: { adminRole?: string }, _res: unknown, next: () => void) => { req.adminRole = h.role; next(); },
}));
vi.mock('../lib/prisma', () => ({
  default: {
    donation: {
      count: async () => rows.length,
      findMany: async ({ where }: { where: { status?: string } }) => {
        if ('donorFullName' in where) return rows;
        h.where = where;
        return rows.filter(r => !where.status || r.status === where.status);
      },
    },
  },
}));
vi.mock('../lib/subscriptionPayments', () => ({
  fetchSubscriptionSummary: async (_stripe: unknown, id: string) => {
    if (id === 'sub_broken') throw new Error('Stripe down');
    return { total: 35000, payments: [{ id: 'in_1', period: 'x', paidAt: 'x', amount: 35000, refunded: 0 }] };
  },
}));

import donationsRouter from '../routes/admin/donations';

let server: Server;
let base: string;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const get = async (path: string): Promise<any> => (await fetch(base + path)).json();

describe('admin donations route by role', () => {
  beforeAll(async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_dummy');
    const app = express();
    app.use('/', donationsRouter);
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise(resolve => server.close(resolve));
    vi.unstubAllEnvs();
  });
  beforeEach(() => { h.role = 'admin'; h.where = null; });

  it('gives the admin total and breakdown for any subscription', async () => {
    const body = await get('/payments?ids=d_ok,d_canceled');
    expect(Object.keys(body)).toEqual(['d_ok', 'd_canceled']);
    expect(body.d_ok.total).toBe(35000);
    expect(body.d_ok.payments).toHaveLength(1);
  });

  it('gives the viewer the breakdown, but only for completed ones', async () => {
    h.role = 'donations_viewer';
    const body = await get('/payments?ids=d_ok,d_canceled');
    expect(Object.keys(body)).toEqual(['d_ok']);
    expect(body.d_ok).toMatchObject({ total: 35000, payments: [{ amount: 35000 }] });
    expect(h.where).toMatchObject({ status: 'completed' });
  });

  it('never exposes Stripe ids or status to the viewer in the list', async () => {
    h.role = 'donations_viewer';
    const { data } = await get('/?status=canceled');
    expect(data.map((d: { id: string }) => d.id)).toEqual(['d_ok']);
    expect(Object.keys(data[0]).sort()).toEqual(
      ['amount', 'concept', 'createdAt', 'currency', 'donorDni', 'donorEmail', 'donorFullName', 'donorName', 'id', 'type']);
  });

  it('shows the fullest name known for that DNI and the purpose apart', async () => {
    for (const role of ['admin', 'donations_viewer']) {
      h.role = role;
      expect((await get('/')).data[0]).toMatchObject({
        donorFullName: 'Ana María Ruiz López', concept: 'para el orfanato',
      });
    }
  });

  it('returns null when Stripe cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    rows[0].stripeSubscriptionId = 'sub_broken';
    expect((await get('/payments?ids=d_ok')).d_ok).toBeNull();
    rows[0].stripeSubscriptionId = 'sub_1';
    vi.restoreAllMocks();
  });
});
