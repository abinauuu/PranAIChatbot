import fs from 'fs';
import path from 'path';

/** @type {Array<{ question?: string, answer?: string }>|null} */
let cache = null;

function loadKnowledgeBase() {
  if (cache) return cache;
  try {
    const p = path.join(process.cwd(), 'scripts', 'knowledge_base.json');
    const raw = fs.readFileSync(p, 'utf8');
    const parsed = JSON.parse(raw);
    cache = Array.isArray(parsed) ? parsed : [];
  } catch {
    cache = [];
  }
  return cache;
}

/**
 * @param {string} text
 * @returns {string[]}
 */
function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/g)
    .filter((w) => w.length > 2);
}

/**
 * Keyword overlap retrieval when vector DB is unavailable or sparse.
 * @param {string} queryText
 * @param {number} [topK]
 * @returns {string} block suitable for internal RAG hints (not shown verbatim to users in triage)
 */
export function retrieveLocalKnowledgeContext(queryText, topK = 3) {
  const qTokens = tokenize(queryText);
  if (qTokens.length === 0) return '';

  const kb = loadKnowledgeBase();
  const qSet = new Set(qTokens);
  const scored = [];

  for (const entry of kb) {
    if (!entry || typeof entry !== 'object') continue;
    const q = typeof entry.question === 'string' ? entry.question : '';
    const a = typeof entry.answer === 'string' ? entry.answer : '';
    const docTokens = tokenize(`${q} ${a}`);
    let score = 0;
    for (const t of docTokens) {
      if (qSet.has(t)) score += 1;
    }
    if (score > 0) scored.push({ entry, score });
  }

  scored.sort((x, y) => y.score - x.score);
  const pick = scored.slice(0, Math.max(1, topK));
  if (pick.length === 0) return '';

  return pick
    .map(({ entry }) => {
      const qq = entry.question || '';
      const aa = entry.answer || '';
      return `Q: ${qq}\nA: ${aa}`;
    })
    .join('\n\n');
}
