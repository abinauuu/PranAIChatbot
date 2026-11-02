import { describe, it, expect } from 'vitest';
import {
  mergeEnBase,
  translationPreservesPlaceholders,
  placeholdersInTemplate,
} from '@/lib/scriptedBundleMerge';

const enBase = {
  a: 'Hello {name}!',
  b: 'Choose an option first.',
  c: 'You selected {langName}.',
  d: 'Pain {surgeryType} ok',
};

describe('translationPreservesPlaceholders', () => {
  it('accepts when required placeholders are kept and none are added', () => {
    expect(translationPreservesPlaceholders('Hi {name}', 'नमस्ते {name}')).toBe(true);
    expect(translationPreservesPlaceholders('Plain', 'सादा')).toBe(true);
  });

  it('rejects when a required placeholder is missing', () => {
    expect(translationPreservesPlaceholders('Hi {name}', 'नमस्ते')).toBe(false);
  });

  it('rejects when model injects a placeholder the English did not have', () => {
    expect(
      translationPreservesPlaceholders('Choose an option first.', '⚠️ {langName} pick')
    ).toBe(false);
  });
});

describe('mergeEnBase', () => {
  it('keeps English when translation breaks placeholder rules', () => {
    const merged = mergeEnBase(
      {
        a: 'bad no placeholder',
        b: '⚠️💬 {langName}',
        c: 'OK {langName}.',
      },
      enBase
    );
    expect(merged.a).toBe('Hello {name}!');
    expect(merged.b).toBe('Choose an option first.');
    expect(merged.c).toBe('OK {langName}.');
  });

  it('skips empty strings', () => {
    const merged = mergeEnBase({ b: '   ' }, enBase);
    expect(merged.b).toBe('Choose an option first.');
  });

  it('applies safe translations', () => {
    const merged = mergeEnBase({ b: 'पहले चुनें' }, enBase);
    expect(merged.b).toBe('पहले चुनें');
  });
});

describe('placeholdersInTemplate', () => {
  it('lists present UI placeholders', () => {
    expect(placeholdersInTemplate('x {name} y {langName}')).toEqual(['{name}', '{langName}']);
  });
});
