import "server-only";

/** Joins identical reads that arrive together on one server instance, before they reach the database. */
const entries = new Map<string, { until: number; value: Promise<unknown> }>();

export function cached<T>(key: string, ms: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  if (entries.size > 500) for (const [k, e] of entries) if (e.until <= now) entries.delete(k);
  const value = load();
  entries.set(key, { until: now + ms, value });
  value.catch(() => { if (entries.get(key)?.value === value) entries.delete(key); });
  return value;
}
