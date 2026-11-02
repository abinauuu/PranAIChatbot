/**
 * Safe text from Pinecone match metadata (avoids "undefined" in prompts).
 */
export function matchTexts(matches) {
  if (!matches || !matches.length) return [];
  return matches
    .map((m) => (m.metadata && typeof m.metadata.text === 'string' ? m.metadata.text : '').trim())
    .filter(Boolean);
}

export function joinMatchTexts(matches, sep = '\n\n') {
  return matchTexts(matches).join(sep);
}
