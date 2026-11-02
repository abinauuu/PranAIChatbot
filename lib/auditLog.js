import { createHash } from 'crypto';

/**
 * Compliance-oriented audit trail: structured JSON to stdout (Vercel/host log drains).
 * Never log message bodies, symptoms, documents, or free-text PHI.
 *
 * Enable: default on in production / Vercel unless COMPLIANCE_AUDIT_LOG=0
 * Force on locally: COMPLIANCE_AUDIT_LOG=1
 */

function auditEnabled() {
  if (process.env.COMPLIANCE_AUDIT_LOG === '0') return false;
  if (process.env.COMPLIANCE_AUDIT_LOG === '1') return true;
  return process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
}

/** One-way fingerprint for correlating events without logging raw IDs in external sinks (optional). */
export function auditFingerprint(value) {
  if (value == null || value === '') return null;
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 32);
}

/**
 * @param {object} p
 * @param {'auth'|'ai'|'api'|'security'} p.category
 * @param {string} p.action
 * @param {string} [p.subjectType] e.g. 'user'
 * @param {string} [p.subjectId] internal user id only — no emails/mobiles
 * @param {string} [p.requestId]
 * @param {Record<string, string|number|boolean|null>} [p.meta] — no PHI / no PII beyond internal ids
 */
export function logComplianceEvent(p) {
  if (!auditEnabled()) return;
  const entry = {
    type: 'compliance_audit',
    ts: new Date().toISOString(),
    category: p.category,
    action: p.action,
    subjectType: p.subjectType || null,
    subjectId: p.subjectId || null,
    requestId: p.requestId || null,
    meta: p.meta && typeof p.meta === 'object' ? p.meta : null,
  };
  console.log(JSON.stringify(entry));
}
