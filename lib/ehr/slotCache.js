import { Redis } from '@upstash/redis';
import { cacheDel, cacheDeleteWhere, cacheGetMeta, cacheSet } from './cache';

let redisChecked = false;
let redisClient = null;

function getRedis() {
  if (redisChecked) return redisClient;
  redisChecked = true;
  const url = process.env.EHR_SLOT_CACHE_UPSTASH_REST_URL?.trim();
  const token = process.env.EHR_SLOT_CACHE_UPSTASH_TOKEN?.trim();
  if (!url || !token) return null;
  redisClient = new Redis({ url, token });
  return redisClient;
}

function slotKeyPrefix(hospitalId) {
  const id = String(hospitalId || '').trim();
  if (!id) return null;
  return `ehr:slots|${id}|`;
}

/**
 * Slot list cache: Upstash when `EHR_SLOT_CACHE_UPSTASH_REST_URL` + `EHR_SLOT_CACHE_UPSTASH_TOKEN`
 * are set; otherwise in-memory {@link ./cache}.
 */
export async function ehrSlotCacheGetMeta(key) {
  const r = getRedis();
  if (r) {
    const raw = await r.get(key);
    if (raw == null) return null;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const slots = parsed?.slots;
    const setAt = typeof parsed?.setAt === 'number' ? parsed.setAt : Date.now();
    const now = Date.now();
    const ttlSec = await r.ttl(key);
    const staleInMs = ttlSec > 0 ? ttlSec * 1000 : null;
    return {
      value: slots,
      expiresAt: ttlSec > 0 ? now + ttlSec * 1000 : null,
      ageMs: now - setAt,
      staleInMs,
    };
  }
  return cacheGetMeta(key);
}

export async function ehrSlotCacheSet(key, slots, { ttlMs } = {}) {
  const r = getRedis();
  const ex = typeof ttlMs === 'number' && ttlMs > 0 ? Math.max(1, Math.ceil(ttlMs / 1000)) : undefined;
  if (r) {
    const payload = JSON.stringify({ slots, setAt: Date.now() });
    if (ex) await r.set(key, payload, { ex });
    else await r.set(key, payload);
    return;
  }
  cacheSet(key, slots, { ttlMs });
}

export async function ehrSlotCacheDel(key) {
  const r = getRedis();
  if (r) {
    await r.del(key);
    return;
  }
  cacheDel(key);
}

/**
 * Delete all slot cache entries for one hospital (memory + optional Redis).
 */
export async function invalidateEhrSlotCachesForHospital(hospitalId) {
  const prefix = slotKeyPrefix(hospitalId);
  if (!prefix) return { deletedMemory: 0, deletedRedis: 0 };

  let deletedMemory = 0;
  cacheDeleteWhere((k) => {
    const hit = k.startsWith('ehr:slots') && k.includes(`|${String(hospitalId).trim()}|`);
    if (hit) deletedMemory += 1;
    return hit;
  });

  const r = getRedis();
  let deletedRedis = 0;
  if (r) {
    try {
      const keys = await r.keys(`${prefix}*`);
      if (keys?.length) {
        deletedRedis = keys.length;
        await r.del(...keys);
      }
    } catch (e) {
      console.warn('[ehr/slotCache] redis invalidate failed', e?.message || e);
    }
  }

  return { deletedMemory, deletedRedis };
}

/**
 * Narrow invalidation: same hospital + provider + optional day segment (YYYY-MM-DD).
 */
export async function invalidateEhrSlotCachesScoped({ hospitalId, providerId, date } = {}) {
  const hid = String(hospitalId || '').trim();
  const pid = String(providerId || '').trim();
  if (!hid || !pid) return { deleted: 0 };
  const day = date != null ? String(date).trim() : '';
  const needle = day ? `ehr:slots|${hid}|${pid}|${day}` : `ehr:slots|${hid}|${pid}|`;

  let deleted = 0;
  cacheDeleteWhere((k) => {
    const hit = String(k).startsWith(needle);
    if (hit) deleted += 1;
    return hit;
  });

  const r = getRedis();
  if (r) {
    try {
      const keys = await r.keys(`${needle}*`);
      if (keys?.length) {
        deleted += keys.length;
        await r.del(...keys);
      }
    } catch (e) {
      console.warn('[ehr/slotCache] redis scoped invalidate failed', e?.message || e);
    }
  }
  return { deleted };
}

/**
 * Admin / health: slot cache backend and approximate Redis key count (pattern `ehr:slots*`).
 */
export async function getEhrSlotCacheAdminInfo() {
  const r = getRedis();
  if (r) {
    try {
      const keys = await r.keys('ehr:slots*');
      return {
        backend: 'redis',
        slotKeysApprox: Array.isArray(keys) ? keys.length : null,
      };
    } catch (e) {
      return {
        backend: 'redis',
        slotKeysApprox: null,
        redisKeysError: e?.message || 'keys_failed',
      };
    }
  }
  return { backend: 'memory' };
}
