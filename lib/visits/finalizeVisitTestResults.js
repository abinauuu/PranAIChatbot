/**
 * Union of test result row ids linked to a visit, plus existing and explicit ids.
 * @param {string} visitId
 * @param {Array<{ id?: string, visitId?: string }>} testResultsRows
 * @param {string[]} [existingIds]
 * @param {string[]} [explicitIds]
 * @returns {string[]}
 */
export function collectTestResultIdsForVisit(visitId, testResultsRows, existingIds = [], explicitIds = []) {
  const vid = String(visitId || '');
  const fromDb = (Array.isArray(testResultsRows) ? testResultsRows : [])
    .filter((r) => r && r.id && String(r.visitId || '') === vid)
    .map((r) => String(r.id));
  const existing = (Array.isArray(existingIds) ? existingIds : []).map(String).filter(Boolean);
  const explicit = (Array.isArray(explicitIds) ? explicitIds : []).map(String).filter(Boolean);
  return [...new Set([...existing, ...fromDb, ...explicit])];
}
