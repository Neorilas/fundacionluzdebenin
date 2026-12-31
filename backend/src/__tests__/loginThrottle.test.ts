import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import express from 'express';
import bcrypt from 'bcryptjs';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

const passwordHash = bcrypt.hashSync('right', 4);
vi.mock('../lib/prisma', () => ({
  default: {
    adminUser: {
      findUnique: async ({ where }: { where: { email?: string } }) =>
        where.email === 'admin@x.org' || where.email === 'visor'
          ? { id: where.email, email: where.email, name: 'A', role: 'admin', passwordHash }
          : null,
    },
  },
}));

import authRouter from '../routes/admin/auth';
import { FREE_ATTEMPTS, countAttempt, forgiveAccount, lockDuration, secondsLocked } from '../lib/loginThrottle';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const fail = (ip: string, times: number, now: number) => { for (let i = 0; i < times; i++) countAttempt(ip, 'admin', now); };

describe('login lockout', () => {
  beforeEach(() => ['a', 'b'].forEach(ip => ['admin', 'visor'].forEach(account => forgiveAccount(ip, account))));

  it('waits 1 minute after the free attempts and doubles up to 1 hour', () => {
    const minutes = [0, 1, 2, 3, 4, 5, 6, 20].map(extra => lockDuration(FREE_ATTEMPTS + extra) / MIN);
    expect(lockDuration(FREE_ATTEMPTS - 1)).toBe(0);
    expect(minutes).toEqual([1, 2, 4, 8, 16, 32, 60, 60]);
  });

  it('locks only the IP that fails, and only while the wait lasts', () => {
    fail('a', FREE_ATTEMPTS - 1, 0);
    expect(secondsLocked('a', 0)).toBe(0);
    countAttempt('a', 'admin', 0);
    expect(secondsLocked('a', 0)).toBe(60);
    expect(secondsLocked('a', 59_500)).toBe(1);
    expect(secondsLocked('a', MIN)).toBe(0);
    expect(secondsLocked('b', 0)).toBe(0);
  });

  it('keeps growing after the wait, and forgets on success or after a day', () => {
    fail('a', FREE_ATTEMPTS, 0);
    countAttempt('a', 'admin', MIN);
    expect(secondsLocked('a', MIN)).toBe(120);
    countAttempt('a', 'admin', MIN + DAY + 1);
    expect(secondsLocked('a', MIN + DAY + 1)).toBe(0);
    fail('b', FREE_ATTEMPTS, 0);
    forgiveAccount('b', ' ADMIN ');
    expect(secondsLocked('b', 0)).toBe(0);
  });

  it('adds up failures across accounts, and a success forgives only its own', () => {
    fail('a', FREE_ATTEMPTS - 1, 0);
    countAttempt('a', 'visor', 0);
    expect(secondsLocked('a', 0)).toBe(60);
    forgiveAccount('a', 'visor');
    expect(secondsLocked('a', 0)).toBe(0);
    countAttempt('a', 'admin', 0);
    expect(secondsLocked('a', 0)).toBe(60);
  });
});

describe('POST /login', () => {
  let server: Server;
  let base: string;
  const login = (ip: string, password: string, email = 'admin@x.org') =>
    fetch(`${base}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify({ email, password }),
    });

  beforeAll(async () => {
    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.use('/', authRouter);
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => { await new Promise(resolve => server.close(resolve)); });

  it('answers 401 while attempts remain, then 429 even with the right password', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < FREE_ATTEMPTS; i++) statuses.push((await login('10.0.0.1', 'wrong')).status);
    expect(statuses).toEqual([...Array(FREE_ATTEMPTS - 1).fill(401), 429]);

    const locked = await login('10.0.0.1', 'right');
    expect(locked.status).toBe(429);
    const { retryAfter } = await locked.json() as { retryAfter: number };
    expect(retryAfter).toBeGreaterThan(55);
    expect(locked.headers.get('retry-after')).toBe(String(retryAfter));

    expect((await login('10.0.0.2', 'right')).status).toBe(200);
  });

  it('starts from zero after a correct login', async () => {
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < FREE_ATTEMPTS - 1; i++) expect((await login('10.0.0.3', 'wrong')).status).toBe(401);
      expect((await login('10.0.0.3', 'right')).status).toBe(200);
    }
  });

  it('does not let another valid account reset the count', async () => {
    for (let i = 0; i < FREE_ATTEMPTS - 1; i++) expect((await login('10.0.0.5', 'wrong')).status).toBe(401);
    expect((await login('10.0.0.5', 'right', 'visor')).status).toBe(200);
    expect((await login('10.0.0.5', 'wrong')).status).toBe(429);
  });

  it('rejects form posts from other websites without counting them', async () => {
    for (let i = 0; i < FREE_ATTEMPTS + 1; i++) {
      const res = await fetch(`${base}/login`, {
        method: 'POST',
        headers: { 'X-Forwarded-For': '10.0.0.6' },
        body: new URLSearchParams({ email: 'admin@x.org', password: 'wrong' }),
      });
      expect(res.status).toBe(415);
    }
    expect((await login('10.0.0.6', 'right')).status).toBe(200);
  });

  it('counts unknown users too, and does not let a parallel burst through', async () => {
    const burst = await Promise.all(Array.from({ length: 20 }, () => login('10.0.0.4', 'wrong', 'nobody')));
    expect(burst.filter(r => r.status === 401).length).toBeLessThan(FREE_ATTEMPTS);
    expect(burst.filter(r => r.status === 429).length).toBeGreaterThan(20 - FREE_ATTEMPTS);
  });
});
