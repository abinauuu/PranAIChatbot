'use client';

import en from '@/locales/en/common.json';
import { getLanguageEnglishName } from '@/utils/languages_extended';
import { getChatLocaleBundle, hasHandCraftedScriptedBundle } from '@/lib/chatLocale';
import { mergeEnBase } from '@/lib/scriptedBundleMerge';

const CACHE_PREFIX = 'medbot_scripted_bundle_v2_';

/** Same-language concurrent requests share one network call. */
const inflight = new Map();

/**
 * Resolves scripted UI strings for any chat language code: hand JSON when available,
 * otherwise fetches a Mistral-translated bundle once per tab (sessionStorage).
 */
async function resolveScriptedBundleImpl(code) {
  try {
    const hit = sessionStorage.getItem(CACHE_PREFIX + code);
    if (hit) {
      const o = JSON.parse(hit);
      if (o && typeof o === 'object') {
        const sanitized = mergeEnBase(o, en);
        return sanitized;
      }
    }
  } catch {
    /* ignore */
  }

  const targetLanguageNameRaw = getLanguageEnglishName(code);
  const targetLanguageName = targetLanguageNameRaw !== 'Unknown' ? targetLanguageNameRaw : code;

  try {
    const res = await fetch('/api/i18n/scripted-bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ targetLangCode: code, targetLanguageName }),
    });
    if (!res.ok) {
      return getChatLocaleBundle('en');
    }
    const data = await res.json();
    const rawBundle = data?.bundle;
    if (!rawBundle || typeof rawBundle !== 'object') {
      return getChatLocaleBundle('en');
    }
    const bundle = mergeEnBase(rawBundle, en);
    try {
      sessionStorage.setItem(CACHE_PREFIX + code, JSON.stringify(bundle));
    } catch {
      /* ignore */
    }
    return bundle;
  } catch {
    return getChatLocaleBundle('en');
  }
}

export async function resolveScriptedBundle(lang) {
  const code = String(lang || 'en').trim();
  if (hasHandCraftedScriptedBundle(code)) {
    return getChatLocaleBundle(code);
  }

  const existing = inflight.get(code);
  if (existing) return existing;

  const p = resolveScriptedBundleImpl(code);
  inflight.set(code, p);
  p.finally(() => {
    inflight.delete(code);
  });
  return p;
}

/** Warm sessionStorage + server cache without blocking UI (e.g. when the language menu opens). */
export function prefetchScriptedBundle(lang) {
  const code = String(lang || 'en').trim();
  if (hasHandCraftedScriptedBundle(code)) return;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(CACHE_PREFIX + code)) {
      return;
    }
  } catch {
    /* ignore */
  }
  void resolveScriptedBundle(code);
}
