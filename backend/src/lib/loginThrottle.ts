// Progressive lockout for the admin login, per client IP.
//
// Keyed by IP and not by account: the admin email is public, so locking the
// account would let anyone keep the real admin out. Each failure remembers its
// account only so that a correct login forgives that account's failures and no
// others: otherwise a donations_viewer could guess the admin's password forever
// by logging in with their own account every few tries.
// Kept in memory (single process): a restart clears it.

export const FREE_ATTEMPTS = 5;
const FIRST_LOCK_MS = 60 * 1000;
const MAX_LOCK_MS = 60 * 60 * 1000;
const FORGET_AFTER_MS = 24 * 60 * 60 * 1000;
const PRUNE_ABOVE = 1000;

interface Failure { account: string; at: number }
const failuresByIp = new Map<string, Failure[]>();

// Same account whatever the case; capped because it is unauthenticated input we keep.
const accountKey = (email: unknown) => String(email).trim().toLowerCase().slice(0, 200);

const recentFailures = (ip: string, now: number) =>
  (failuresByIp.get(ip) || []).filter(f => now - f.at <= FORGET_AFTER_MS);

/** 1 min once the free attempts run out, then doubling on each failure up to 1 hour. */
export function lockDuration(failures: number): number {
  if (failures < FREE_ATTEMPTS) return 0;
  return Math.min(FIRST_LOCK_MS * 2 ** (failures - FREE_ATTEMPTS), MAX_LOCK_MS);
}

/** Seconds this IP still has to wait before trying again (0 = it can try now). */
export function secondsLocked(ip: string, now = Date.now()): number {
  const failures = recentFailures(ip, now);
  if (!failures.length) return 0;
  const lockedUntil = failures[failures.length - 1].at + lockDuration(failures.length);
  return Math.max(0, Math.ceil((lockedUntil - now) / 1000));
}

/**
 * Counts an attempt as failed. Call it BEFORE checking the password (and
 * forgiveAccount if it was right): counting afterwards would let a burst of
 * parallel requests through while the first ones are still being compared.
 */
export function countAttempt(ip: string, email: unknown, now = Date.now()): void {
  if (failuresByIp.size > PRUNE_ABOVE) {
    for (const key of failuresByIp.keys()) if (!recentFailures(key, now).length) failuresByIp.delete(key);
  }
  failuresByIp.set(ip, [...recentFailures(ip, now), { account: accountKey(email), at: now }]);
}

/** After a correct login: forgets this account's failures from this IP, and only those. */
export function forgiveAccount(ip: string, email: unknown): void {
  const rest = (failuresByIp.get(ip) || []).filter(f => f.account !== accountKey(email));
  if (rest.length) failuresByIp.set(ip, rest);
  else failuresByIp.delete(ip);
}
