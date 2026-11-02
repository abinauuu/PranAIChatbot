import { describe, it, expect } from 'vitest';
import { resolveLanguageNameForChat } from '@/lib/languageResolve';

describe('resolveLanguageNameForChat', () => {
  it('uses explicit languageName when provided', () => {
    expect(
      resolveLanguageNameForChat({ language: 'xx', languageName: '  Spanish  ' })
    ).toBe('Spanish');
  });

  it('maps core LANGUAGES codes', () => {
    expect(resolveLanguageNameForChat({ language: 'pa' })).toBe('Punjabi');
    expect(resolveLanguageNameForChat({ language: 'hi' })).toBe('Hindi');
  });

  it('maps extended dropdown codes via languages_extended', () => {
    expect(resolveLanguageNameForChat({ language: 'bn' })).toBe('Bengali');
  });

  it('falls back to English for unknown codes', () => {
    expect(resolveLanguageNameForChat({ language: 'not-a-real-code-xyz' })).toBe('English');
  });

  it('defaults when language missing', () => {
    expect(resolveLanguageNameForChat({})).toBe('English');
  });
});
