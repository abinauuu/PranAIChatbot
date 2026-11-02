/**
 * Placeholders that must be preserved byte-for-byte when the English source contains them,
 * and must not appear in translations when the English source does not (prevents model junk).
 */
const UI_PLACEHOLDERS = ['{name}', '{langName}', '{surgeryType}'];

export function placeholdersInTemplate(value) {
  const s = String(value ?? '');
  return UI_PLACEHOLDERS.filter((p) => s.includes(p));
}

/**
 * English template vs model candidate: accept only if required placeholders stay and no extras appear.
 */
export function translationPreservesPlaceholders(enValue, candidate) {
  const en = String(enValue ?? '');
  const c = String(candidate ?? '');
  const required = placeholdersInTemplate(en);
  for (const p of required) {
    if (!c.includes(p)) return false;
  }
  for (const p of UI_PLACEHOLDERS) {
    if (!required.includes(p) && c.includes(p)) return false;
  }
  return true;
}

/**
 * Merge model output into the English base; only overwrite when non-empty and placeholder-safe.
 */
export function mergeEnBase(translated, enBase) {
  const out = { ...enBase };
  const src = translated && typeof translated === 'object' ? translated : {};
  for (const k of Object.keys(enBase)) {
    const enVal = enBase[k];
    const raw = src[k];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    if (typeof enVal !== 'string') continue;
    const cand = raw.trim();
    if (!translationPreservesPlaceholders(enVal, cand)) continue;
    out[k] = cand;
  }
  return out;
}
