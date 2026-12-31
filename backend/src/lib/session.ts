import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import prisma from './prisma';

const secret = () => process.env.JWT_SECRET || 'secret';

// Ties a session to the current password: changing it (or deleting the user)
// closes every open session at once instead of waiting for the 7-day expiry.
const passwordStamp = (passwordHash: string) =>
  crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);

export function signSession(admin: { id: string; email: string; role: string; passwordHash: string }): string {
  return jwt.sign(
    { id: admin.id, email: admin.email, role: admin.role, stamp: passwordStamp(admin.passwordHash) },
    secret(),
    { expiresIn: '7d' },
  );
}

/** The user behind an Authorization header, or null when the session is not valid. */
export async function readSession(authHeader: string | undefined) {
  if (!authHeader?.startsWith('Bearer ')) return null;
  let decoded: { id?: string; stamp?: string };
  try {
    decoded = jwt.verify(authHeader.slice('Bearer '.length), secret()) as typeof decoded;
  } catch {
    return null;
  }
  if (!decoded.id || !decoded.stamp) return null;
  const admin = await prisma.adminUser.findUnique({ where: { id: decoded.id } });
  return admin && passwordStamp(admin.passwordHash) === decoded.stamp ? admin : null;
}
