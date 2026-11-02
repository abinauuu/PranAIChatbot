/**
 * Optional env `RECOVERY_VIDEO_CATALOG_JSON`: JSON array of `{ title, url, tags? }`.
 * Appended as `_videoCatalogExtra` on the recovery plans root object for clients to surface.
 */

function safeParseCatalog(raw) {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/**
 * @param {unknown} plans — from post_op_plans.json (object keyed by procedure)
 */
export function mergeRecoveryVideoCatalog(plans) {
  const extra = safeParseCatalog(process.env.RECOVERY_VIDEO_CATALOG_JSON?.trim());
  if (!extra.length) return plans;
  if (!plans || typeof plans !== 'object' || Array.isArray(plans)) return plans;
  try {
    const copy = JSON.parse(JSON.stringify(plans));
    copy._videoCatalogExtra = extra;
    return copy;
  } catch {
    return plans;
  }
}
