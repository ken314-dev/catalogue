// Limite les liens de partage faux ou périmés essayés depuis une même adresse : 20 par tranche de 10 minutes, ensuite 429.
// Un jeton de 256 bits ne se devine pas, mais cette limite coupe court à toute tentative automatisée.
// Les compteurs sont en mémoire : ils repartent à zéro si l'API redémarre (suffisant pour un petit catalogue).
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 20;

const failures = new Map<string, { count: number; resetAt: number }>();

export function tooManyFailures(key: string): boolean {
  const entry = failures.get(key);
  if (!entry) return false;
  if (entry.resetAt < Date.now()) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

export function recordShareFailure(key: string): void {
  const now = Date.now();
  if (failures.size > 5000) for (const [k, v] of failures) if (v.resetAt < now) failures.delete(k);
  const entry = failures.get(key);
  if (!entry || entry.resetAt < now) failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count++;
}

export class ShareError extends Error {
  constructor(public status: 404 | 429, message: string) {
    super(message);
  }
}
