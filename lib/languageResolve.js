import { LANGUAGES } from '@/utils/languages';
import { getLanguageEnglishName } from '@/utils/languages_extended';

const KNOWN_LANGUAGE_NAMES = new Set(Object.values(LANGUAGES).map((l) => l.name));

/**
 * Maps client payload (language code + optional override) to an English name for the LLM.
 */
export function resolveLanguageNameForChat(payload) {
  if (typeof payload?.languageName === 'string' && payload.languageName.trim()) {
    return payload.languageName.trim();
  }
  const raw = typeof payload?.language === 'string' ? payload.language.trim() : '';
  if (!raw) return 'English';
  if (LANGUAGES[raw]?.name) return LANGUAGES[raw].name;
  if (KNOWN_LANGUAGE_NAMES.has(raw)) return raw;
  const extended = getLanguageEnglishName(raw);
  if (extended && extended !== 'Unknown') return extended;
  return 'English';
}
