// Progressive lockout for the admin login, per client IP.
//
// Keyed by IP and not by account: the admin email is public, so locking the
// account would let anyone keep the real admin out. Kept in memory (single
// process): a restart clears it.

export const FREE_ATTEMPTS = 5;
const FIRST_LOCK_MS = 60 * 1000;
const MAX_LOCK_MS = 60 * 60 * 1000;
// Without attempts for this long, the IP starts from zero again.
const FORGET_AFTER_MS = 24 * 60 * 60 * 1000;
const PRUNE_ABOVE = 1000;

interface Entry { attempts: number; lastAttempt: number; lockedUntil: number }
const entries = new Map<string, Entry>();

/** 1 min once the free attempts run out, then doubling on each failure up to 1 hour. */
export function lockDuration(attempts: number): number {
  if (attempts < FREE_ATTEMPTS) return 0;
  return Math.min(FIRST_LOCK_MS * 2 ** (attempts - FREE_ATTEMPTS), MAX_LOCK_MS);
}

/** Seconds this IP still has to wait before trying again (0 = it can try now). */
export function secondsLocked(ip: string, now = Date.now()): number {
  const entry = entries.get(ip);
  return entry && entry.lockedUntil > now ? Math.ceil((entry.lockedUntil - now) / 1000) : 0;
}

/**
 * Counts an attempt as failed. Call it BEFORE checking the password (and
 * clearAttempts if it was right): counting afterwards would let a burst of
 * parallel requests through while the first ones are still being compared.
 */
export function countAttempt(ip: string, now = Date.now()): void {
  if (entries.size > PRUNE_ABOVE) {
    for (const [key, e] of entries) if (now - e.lastAttempt > FORGET_AFTER_MS) entries.delete(key);
  }
  const previous = entries.get(ip);
  const attempts = previous && now - previous.lastAttempt <= FORGET_AFTER_MS ? previous.attempts + 1 : 1;
  entries.set(ip, { attempts, lastAttempt: now, lockedUntil: now + lockDuration(attempts) });
}

export function clearAttempts(ip: string): void {
  entries.delete(ip);
}
