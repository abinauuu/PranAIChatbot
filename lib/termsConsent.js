/**
 * Terms / onboarding consent version (server and middleware).
 * Set TERMS_VERSION (and NEXT_PUBLIC_TERMS_VERSION for client UI) when you publish new terms.
 */
export const DEFAULT_TERMS_VERSION = '1.0';

export function getRequiredTermsVersion() {
  const v =
    process.env.TERMS_VERSION?.trim() ||
    process.env.NEXT_PUBLIC_TERMS_VERSION?.trim();
  return v || DEFAULT_TERMS_VERSION;
}

/**
 * Clinical / HIPAA-style use consents — defaults to terms version if unset.
 */
export function getRequiredClinicalConsentVersion() {
  const v =
    process.env.CLINICAL_CONSENT_VERSION?.trim() ||
    process.env.NEXT_PUBLIC_CLINICAL_CONSENT_VERSION?.trim();
  return v || getRequiredTermsVersion();
}

/**
 * Patient JWT `preferences` satisfies current required terms version and has a recorded onboarding consent time.
 * @param {unknown} preferences
 */
export function patientMeetsTermsConsent(preferences) {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    return false;
  }
  const c = /** @type {{ consent?: Record<string, unknown> }} */ (preferences).consent;
  if (!c || typeof c !== 'object') return false;
  if (!c.onboardingConsentedAt) return false;
  const stored =
    c.onboardingConsentVersion != null && String(c.onboardingConsentVersion).trim() !== ''
      ? String(c.onboardingConsentVersion).trim()
      : '';
  if (!stored) return false;
  return stored === getRequiredTermsVersion();
}

/**
 * Required treatment + health-information-use consents at current clinical version.
 * @param {unknown} preferences
 */
export function patientMeetsClinicalConsent(preferences) {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    return false;
  }
  const c = /** @type {{ consent?: Record<string, unknown> }} */ (preferences).consent;
  if (!c || typeof c !== 'object') return false;
  const cv = getRequiredClinicalConsentVersion();
  const tv = String(c.treatmentConsentVersion ?? '').trim();
  const rv = String(c.recordsUseConsentVersion ?? '').trim();
  if (tv !== cv || !c.treatmentConsentedAt) return false;
  if (rv !== cv || !c.recordsUseConsentedAt) return false;
  return true;
}

/**
 * Full portal gate: terms onboarding + granular clinical consents.
 * @param {unknown} preferences
 */
export function patientMeetsMandatoryConsent(preferences) {
  return patientMeetsTermsConsent(preferences) && patientMeetsClinicalConsent(preferences);
}
