/**
 * Resolve JSON vaccinations `childId` bucket from query + profile preferences.
 * @param {Record<string, unknown>|null|undefined} preferences
 * @param {string|null|undefined} childIdFromQuery
 * @returns {string} normalized key; '' = legacy / unspecified childId on records
 */
export function resolveVaccinationChildKey(preferences, childIdFromQuery) {
  const q = childIdFromQuery != null && String(childIdFromQuery).trim() !== '' ? String(childIdFromQuery).trim() : '';
  const children = Array.isArray(preferences?.pediatric?.children)
    ? preferences.pediatric.children
    : [];
  const withIds = children.filter((c) => c && c.id);

  if (withIds.length > 1) {
    return q || String(withIds[0].id);
  }
  if (q) return q;
  if (withIds.length === 1) {
    return String(withIds[0].id);
  }
  return '';
}

/**
 * True when preferences list exactly one child and its id matches `childKey`.
 * @param {string} childKey
 * @param {Record<string, unknown>|null|undefined} preferences
 */
export function isSingleProfileChildKey(childKey, preferences) {
  if (!childKey) return false;
  const children = Array.isArray(preferences?.pediatric?.children)
    ? preferences.pediatric.children
    : [];
  const withIds = children.filter((c) => c && c.id);
  return withIds.length === 1 && String(withIds[0].id) === String(childKey);
}
