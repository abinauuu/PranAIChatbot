import neo4j from 'neo4j-driver';

let driverSingleton = null;
/** After a failed query, skip Neo4j for the rest of the process (bad URI, paused Aura, etc.). */
let neo4jUnavailable = false;

export function getNeo4jDriver() {
  if (neo4jUnavailable) return null;
  if (driverSingleton) return driverSingleton;
  const uri = process.env.NEO4J_URI;
  const user = process.env.NEO4J_USERNAME;
  const pass = process.env.NEO4J_PASSWORD;
  if (!uri || !user || !pass) return null;
  driverSingleton = neo4j.driver(uri, neo4j.auth.basic(user, pass));
  return driverSingleton;
}

function disableNeo4jForProcess() {
  neo4jUnavailable = true;
  if (driverSingleton) {
    try {
      driverSingleton.close();
    } catch {
      /* ignore */
    }
    driverSingleton = null;
  }
}

/**
 * Extract keywords for graph match: tokens length >= 3 (keeps "pain", "flu" if 3 chars — "flu" is 3).
 */
export function symptomKeywords(symptomsStr) {
  if (!symptomsStr || typeof symptomsStr !== 'string') return [];
  const seen = new Set();
  const out = [];
  for (const w of symptomsStr.toLowerCase().split(/[\s,.;:!?]+/)) {
    const t = w.trim();
    if (t.length >= 3 && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

/**
 * Query Neo4j for symptom → condition edges. Returns markdown block or "".
 */
export async function fetchFromNeo4j(symptomsStr, driver = getNeo4jDriver()) {
  if (neo4jUnavailable || !driver) return '';

  const keywords = symptomKeywords(symptomsStr);
  if (keywords.length === 0) return '';

  const session = driver.session();
  let failed = false;
  let out = '';
  try {
    const query = `
      UNWIND $keywords AS keyword
      MATCH (s:Symptom)-[:INDICATES]->(c:Condition)
      WHERE toLower(s.name) CONTAINS keyword
      RETURN s.name AS symptom, c.name AS condition, c.description AS description, c.specialist AS specialist
      LIMIT 8
    `;
    const result = await session.run(query, { keywords });
    if (result.records.length === 0) {
      out = '';
    } else {
      const graphContext = result.records
        .map((record) => {
          const desc = record.get('description') || '';
          return `- Symptom "${record.get('symptom')}" → **${record.get('condition')}** (Specialist: ${record.get('specialist')}). ${desc}`;
        })
        .join('\n');
      out = 'GRAPH DATABASE CONTEXT (Explicit Relationships):\n' + graphContext;
    }
  } catch (error) {
    failed = true;
    if (process.env.DEBUG_NEO4J === '1') {
      console.warn('[Neo4j] disabled for this process:', error?.message || error);
    }
    out = '';
  } finally {
    await session.close();
  }
  if (failed) disableNeo4jForProcess();
  return out;
}
