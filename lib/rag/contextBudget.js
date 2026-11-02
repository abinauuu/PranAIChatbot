/** Keep RAG blocks bounded so triage latency stays predictable. */
const DEFAULT_MAX_CHARS = 12_000;

export function truncateRagContext(text, maxChars = DEFAULT_MAX_CHARS) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars)}\n\n[Context truncated for length]`;
}
