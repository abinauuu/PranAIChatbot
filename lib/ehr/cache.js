const mem = new Map();

export function cacheGet(key) {
  const hit = mem.get(key);
  if (!hit) return null;
  if (hit.expiresAt && Date.now() > hit.expiresAt) {
    mem.delete(key);
    return null;
  }
  return hit.value;
}

/**
 * @returns {{ value: unknown, expiresAt: number | null, ageMs: number, staleInMs: number | null } | null}
 */
export function cacheGetMeta(key) {
  const hit = mem.get(key);
  if (!hit) return null;
  const now = Date.now();
  if (hit.expiresAt && now > hit.expiresAt) {
    mem.delete(key);
    return null;
  }
  const staleInMs = hit.expiresAt != null ? Math.max(0, hit.expiresAt - now) : null;
  return {
    value: hit.value,
    expiresAt: hit.expiresAt,
    ageMs: hit.setAt != null ? now - hit.setAt : 0,
    staleInMs,
  };
}

export function cacheSet(key, value, { ttlMs } = {}) {
  const expiresAt = typeof ttlMs === 'number' && ttlMs > 0 ? Date.now() + ttlMs : null;
  mem.set(key, { value, expiresAt, setAt: Date.now() });
}

export function cacheDel(key) {
  mem.delete(key);
}

/** @param {(key: string) => boolean} predicate */
export function cacheDeleteWhere(predicate) {
  for (const k of [...mem.keys()]) {
    if (predicate(String(k))) mem.delete(k);
  }
}

export function cacheClear(prefix) {
  if (!prefix) {
    mem.clear();
    return;
  }
  for (const k of mem.keys()) {
    if (String(k).startsWith(prefix)) mem.delete(k);
  }
}

export function cacheStats() {
  let entries = 0;
  const now = Date.now();
  for (const [, hit] of mem) {
    if (!hit.expiresAt || now <= hit.expiresAt) entries++;
  }
  return { entries, approximateKeys: mem.size };
}
