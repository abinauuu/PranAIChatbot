import { describe, it, expect } from 'vitest';
import { sanitizeChatUiMessages, sanitizePatientContext } from '@/lib/apiSecurity';

describe('sanitizeChatUiMessages', () => {
  it('keeps user and assistant text parts', () => {
    const { messages } = sanitizeChatUiMessages([
      { role: 'user', parts: [{ type: 'text', text: 'Hello' }] },
      { role: 'assistant', parts: [{ type: 'text', text: 'Hi there' }] },
    ]);
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('user');
  });

  it('rejects non-array', () => {
    expect(sanitizeChatUiMessages(null).error).toBeTruthy();
  });

  it('truncates long history', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({
      role: 'user',
      parts: [{ type: 'text', text: `m${i}` }],
    }));
    const { messages } = sanitizeChatUiMessages(many);
    expect(messages.length).toBeLessThanOrEqual(120);
  });

  it('drops non-text parts', () => {
    const { messages } = sanitizeChatUiMessages([
      { role: 'user', parts: [{ type: 'image', url: 'x' }, { type: 'text', text: 'ok' }] },
    ]);
    expect(messages[0].parts).toEqual([{ type: 'text', text: 'ok' }]);
  });
});

describe('sanitizePatientContext', () => {
  it('returns null for junk', () => {
    expect(sanitizePatientContext(null)).toBeNull();
    expect(sanitizePatientContext([])).toBeNull();
  });

  it('passes through bounded fields', () => {
    const out = sanitizePatientContext({
      chronicConditions: ['a', 'b'],
      surgeryContext: 'recent procedure',
    });
    expect(out.chronicConditions).toEqual(['a', 'b']);
    expect(out.surgeryContext).toBe('recent procedure');
  });
});
