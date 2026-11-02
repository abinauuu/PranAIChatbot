import { describe, it, expect } from 'vitest';
import {
  EXTENDED_LANGUAGES,
  SCHEDULE_VIII_CODES,
  FOREIGN_DROPDOWN_CODES,
  CHAT_DROPDOWN_LANGUAGE_CODES,
  DROPDOWN_LANGUAGES,
  isIndianLanguageCode,
  detectChatLanguageKeyword,
} from '@/utils/languages_extended';

describe('Chat dropdown = Schedule VIII subset + 5 foreign', () => {
  it('Schedule VIII subset has expected size (Bodo/Santali excluded)', () => {
    expect(new Set(SCHEDULE_VIII_CODES).size).toBe(SCHEDULE_VIII_CODES.length);
    expect(SCHEDULE_VIII_CODES.includes('brx')).toBe(false);
    expect(SCHEDULE_VIII_CODES.includes('sat')).toBe(false);
  });

  it('foreign block is five codes including English', () => {
    expect(FOREIGN_DROPDOWN_CODES).toEqual(['en', 'es', 'fr', 'ar', 'zh-CN']);
  });

  it('dropdown size matches foreign + Schedule VIII', () => {
    expect(CHAT_DROPDOWN_LANGUAGE_CODES.length).toBe(
      FOREIGN_DROPDOWN_CODES.length + SCHEDULE_VIII_CODES.length
    );
    expect(DROPDOWN_LANGUAGES.length).toBe(CHAT_DROPDOWN_LANGUAGE_CODES.length);
    const foreignSet = new Set(FOREIGN_DROPDOWN_CODES);
    for (const code of SCHEDULE_VIII_CODES) {
      expect(foreignSet.has(code), `${code} must not be in foreign list`).toBe(false);
    }
  });

  it('every dropdown code exists in EXTENDED_LANGUAGES', () => {
    const codes = new Set(EXTENDED_LANGUAGES.map((l) => l.code));
    for (const code of CHAT_DROPDOWN_LANGUAGE_CODES) {
      expect(codes.has(code), `missing from EXTENDED_LANGUAGES: ${code}`).toBe(true);
    }
  });

  it('isIndianLanguageCode is true for dropdown codes only', () => {
    expect(isIndianLanguageCode('bn')).toBe(true);
    expect(isIndianLanguageCode('doi')).toBe(true);
    expect(isIndianLanguageCode('fr')).toBe(true);
    expect(isIndianLanguageCode('zh-CN')).toBe(true);
    expect(isIndianLanguageCode('brx')).toBe(false);
    expect(isIndianLanguageCode('sat')).toBe(false);
    expect(isIndianLanguageCode('de')).toBe(false);
  });
});

describe('detectChatLanguageKeyword', () => {
  it('maps Indian language names in free text', () => {
    expect(detectChatLanguageKeyword('I prefer Bengali')).toBe('bn');
    expect(detectChatLanguageKeyword('odia please')).toBe('or');
    expect(detectChatLanguageKeyword('Dogri')).toBe('doi');
    expect(detectChatLanguageKeyword('Meitei')).toBe('mni');
  });

  it('maps foreign language names', () => {
    expect(detectChatLanguageKeyword('I speak Spanish')).toBe('es');
    expect(detectChatLanguageKeyword('French please')).toBe('fr');
    expect(detectChatLanguageKeyword('Arabic')).toBe('ar');
    expect(detectChatLanguageKeyword('Chinese')).toBe('zh-CN');
  });

  it('still maps core languages', () => {
    expect(detectChatLanguageKeyword('Hindi speaker')).toBe('hi');
    expect(detectChatLanguageKeyword('english only')).toBe('en');
  });

  it('returns null when unknown', () => {
    expect(detectChatLanguageKeyword('hello')).toBeNull();
  });
});
