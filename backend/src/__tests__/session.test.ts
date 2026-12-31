import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';

type User = { id: string; email: string; name: string; role: string; passwordHash: string };
const db = vi.hoisted(() => ({ user: null as User | null }));
vi.mock('../lib/prisma', () => ({
  default: { adminUser: { findUnique: async ({ where }: { where: { id: string } }) => (db.user?.id === where.id ? db.user : null) } },
}));

import { readSession, signSession } from '../lib/session';
import { authMiddleware, AuthRequest } from '../middleware/authMiddleware';

const user = (over: Partial<User> = {}): User =>
  ({ id: 'u1', email: 'visor', name: 'Visor', role: 'donations_viewer', passwordHash: 'hash-1', ...over });
const bearer = (token: string) => `Bearer ${token}`;

describe('admin sessions', () => {
  beforeEach(() => { db.user = user(); });

  it('accepts a session signed for the current password', async () => {
    expect((await readSession(bearer(signSession(user()))))?.id).toBe('u1');
  });

  it('closes open sessions when the password changes or the user is deleted', async () => {
    const header = bearer(signSession(user()));
    db.user = user({ passwordHash: 'hash-2' });
    expect(await readSession(header)).toBeNull();
    db.user = null;
    expect(await readSession(header)).toBeNull();
  });

  it('rejects old tokens without stamp, forged, or missing ones', async () => {
    const old = jwt.sign({ id: 'u1', email: 'visor', role: 'admin' }, process.env.JWT_SECRET || 'secret');
    const forged = jwt.sign({ id: 'u1', stamp: 'x' }, 'another-secret');
    for (const header of [bearer(old), bearer(forged), 'Bearer ', undefined]) expect(await readSession(header)).toBeNull();
  });

  it('takes the role from the database, not from the token', async () => {
    const req = { headers: { authorization: bearer(signSession(user({ role: 'admin' }))) } } as unknown as AuthRequest;
    const next = vi.fn();
    await authMiddleware(req, {} as never, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.adminRole).toBe('donations_viewer');
  });

  it('answers 401 and stops without a valid session', async () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const next = vi.fn();
    await authMiddleware({ headers: {} } as AuthRequest, { status } as never, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
