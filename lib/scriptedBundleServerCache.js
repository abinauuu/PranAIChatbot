/**
 * In-memory cache for merged scripted bundles (per server process).
 * Bump SCRIPTED_BUNDLE_CACHE_VERSION when locales/en/common.json meaningfully changes.
 */
export const SCRIPTED_BUNDLE_CACHE_VERSION = 1;

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** @type {Map<string, { bundle: object, t: number }>} */
const store = new Map();

export function getCachedScriptedBundle(langCode) {
  const key = `${SCRIPTED_BUNDLE_CACHE_VERSION}:${langCode}`;
  const e = store.get(key);
  if (!e) return null;
  if (Date.now() - e.t > TTL_MS) {
    store.delete(key);
    return null;
  }
  return e.bundle;
}

export function setCachedScriptedBundle(langCode, bundle) {
  const key = `${SCRIPTED_BUNDLE_CACHE_VERSION}:${langCode}`;
  store.set(key, { bundle, t: Date.now() });
}
