import { createHash } from 'crypto';
import { prisma } from '@/lib/prisma';
import { getRequiredTermsVersion, getRequiredClinicalConsentVersion } from '@/lib/termsConsent';

function hashIp(request) {
  const raw = request.headers?.get?.('x-forwarded-for')?.split(',')?.[0]?.trim() || '';
  const secret = process.env.NEXTAUTH_SECRET?.trim() || '';
  if (!raw || !secret) return null;
  return createHash('sha256')
    .update(`${raw}:${secret.slice(0, 24)}`)
    .digest('hex')
    .slice(0, 48);
}

/**
 * @param {import('next/server').NextRequest|Request|null} request
 * @param {string} userId
 * @param {Record<string, unknown>|null|undefined} prevConsent
 * @param {Record<string, unknown>|null|undefined} nextConsent
 */
export async function writeConsentAuditEntries(request, userId, prevConsent, nextConsent) {
  if (!userId || !nextConsent || typeof nextConsent !== 'object') return;
  const prev = prevConsent && typeof prevConsent === 'object' ? prevConsent : {};
  const ipHash = request ? hashIp(request) : null;
  const tv = getRequiredTermsVersion();
  const cv = getRequiredClinicalConsentVersion();
  /** @type {{ userId: string, documentKey: string, version: string, ipHash: string|null, meta?: object }[]} */
  const rows = [];

  if (
    nextConsent.onboardingConsentedAt &&
    String(nextConsent.onboardingConsentedAt) !== String(prev.onboardingConsentedAt || '')
  ) {
    rows.push({
      userId,
      documentKey: 'terms_of_service',
      version: tv,
      ipHash,
      meta: { channel: 'portal' },
    });
  }
  if (
    nextConsent.treatmentConsentedAt &&
    String(nextConsent.treatmentConsentedAt) !== String(prev.treatmentConsentedAt || '')
  ) {
    rows.push({
      userId,
      documentKey: 'treatment',
      version: cv,
      ipHash,
      meta: { channel: 'portal' },
    });
  }
  if (
    nextConsent.recordsUseConsentedAt &&
    String(nextConsent.recordsUseConsentedAt) !== String(prev.recordsUseConsentedAt || '')
  ) {
    rows.push({
      userId,
      documentKey: 'health_information_use',
      version: cv,
      ipHash,
      meta: { channel: 'portal' },
    });
  }
  if (
    nextConsent.communicationsConsentedAt &&
    String(nextConsent.communicationsConsentedAt) !== String(prev.communicationsConsentedAt || '')
  ) {
    rows.push({
      userId,
      documentKey: 'optional_communications',
      version: String(nextConsent.communicationsConsentVersion || cv),
      ipHash,
      meta: { channel: 'portal', optional: true },
    });
  }

  if (rows.length === 0) return;
  await prisma.consentAudit.createMany({ data: rows });
}
