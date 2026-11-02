import { describe, it, expect } from 'vitest';
import { retrieveLocalKnowledgeContext } from '@/lib/ai/localKnowledgeFallback.js';

describe('retrieveLocalKnowledgeContext', () => {
  it('returns non-empty context for diabetes query', () => {
    const block = retrieveLocalKnowledgeContext('I have diabetes symptoms thirst', 2);
    expect(block.length).toBeGreaterThan(20);
    expect(block.toLowerCase()).toContain('diabetes');
  });

  it('returns empty for no overlap', () => {
    const block = retrieveLocalKnowledgeContext('zzzqqqxxx', 3);
    expect(block).toBe('');
  });
});
