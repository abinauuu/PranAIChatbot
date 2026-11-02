/**
 * Deterministic diff between two medication item arrays (name-normalized keys).
 * @param {Array<{ name?: string, dosage?: string, frequency?: string, status?: string }>} left
 * @param {Array<{ name?: string, dosage?: string, frequency?: string, status?: string }>} right
 */
export function normalizeMedKey(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function diffMedicationLists(left, right) {
  const L = Array.isArray(left) ? left : [];
  const R = Array.isArray(right) ? right : [];
  const mapL = new Map();
  const mapR = new Map();
  for (const it of L) {
    const k = normalizeMedKey(it?.name);
    if (k) mapL.set(k, it);
  }
  for (const it of R) {
    const k = normalizeMedKey(it?.name);
    if (k) mapR.set(k, it);
  }

  const added = [];
  const removed = [];
  const changed = [];

  for (const [k, rItem] of mapR) {
    if (!mapL.has(k)) added.push({ key: k, item: rItem });
  }
  for (const [k, lItem] of mapL) {
    if (!mapR.has(k)) removed.push({ key: k, item: lItem });
    else {
      const rItem = mapR.get(k);
      const doseL = String(lItem?.dosage || '').trim();
      const doseR = String(rItem?.dosage || '').trim();
      const freqL = String(lItem?.frequency || '').trim();
      const freqR = String(rItem?.frequency || '').trim();
      const statL = String(lItem?.status || '').trim();
      const statR = String(rItem?.status || '').trim();
      if (doseL !== doseR || freqL !== freqR || statL !== statR) {
        changed.push({
          key: k,
          left: lItem,
          right: rItem,
          doseChanged: doseL !== doseR,
          frequencyChanged: freqL !== freqR,
          statusChanged: statL !== statR,
        });
      }
    }
  }

  return { added, removed, changed, unchangedCount: L.length + R.length - added.length - removed.length - changed.length };
}
