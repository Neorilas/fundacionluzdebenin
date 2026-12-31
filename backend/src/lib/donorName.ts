// Donors type whatever they like in the web form ("Javier Cuesta para Madres
// abandonadas"), so the full name comes from the cardholder name in Stripe and
// the rest of what they typed is shown apart, as the purpose of the donation.

const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'i', 'da', 'do', 'dos', 'van', 'von']);

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);
const fold = (word: string) =>
  word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Tidy cardholder name, or null when it is not a full name (a single word). */
export function cleanFullName(raw: string | null | undefined): string | null {
  const parts = words(raw ?? '');
  if (parts.length < 2) return null;
  const joined = parts.join(' ');
  // Only fix names written entirely in one case: "MARIA CONS", "maria cons".
  if (joined !== joined.toUpperCase() && joined !== joined.toLowerCase()) return joined;
  return parts
    .map(p => p.toLowerCase())
    .map((p, i) => (i > 0 && PARTICLES.has(p) ? p : p.replace(/(^|[-'])\p{L}/gu, m => m.toUpperCase())))
    .join(' ');
}

/** What the donor typed besides their own name, or null if there is nothing else. */
export function extractConcept(typed: string | null | undefined, fullName: string | null): string | null {
  if (!fullName) return null;
  const own = new Set(words(fullName).map(fold));
  const parts = words(typed ?? '');
  let i = 0;
  while (i < parts.length && own.has(fold(parts[i]))) i++;
  return parts.slice(i).join(' ') || null;
}

const dniKey = (dni: string | null) => dni?.trim().toUpperCase() || null;

interface Named { donorDni: string | null; donorFullName: string | null }

/**
 * Fullest known name for the donor of a row: the same person may pay with
 * several cards. The DNI is typed by hand and the card may belong to someone
 * else, so a longer name is only used when it contains the one in the row.
 */
export function fullNamesByDni(rows: Named[]): (row: Named & { donorName: string | null }) => string | null {
  const byDni = new Map<string, string[]>();
  for (const r of rows) {
    const key = dniKey(r.donorDni);
    if (key && r.donorFullName) byDni.set(key, [...(byDni.get(key) ?? []), r.donorFullName]);
  }
  return row => {
    // Without a cardholder name, the first two typed words must match.
    const own = words(row.donorFullName ?? '').length > 0
      ? words(row.donorFullName ?? '')
      : words(row.donorName ?? '').slice(0, 2);
    if (own.length === 0) return null;
    return (byDni.get(dniKey(row.donorDni) ?? '') ?? [])
      .filter(name => {
        const known = new Set(words(name).map(fold));
        return own.every(w => known.has(fold(w)));
      })
      .reduce<string | null>((best, name) => (name.length > (best?.length ?? 0) ? name : best), row.donorFullName);
  };
}
