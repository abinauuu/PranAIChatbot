/**
 * Operator-facing EHR security checklist (booleans only — no secrets).
 */

function hospitalAuthOk(h) {
  const auth = h?.auth;
  if (!auth || !auth.type) return false;
  if (auth.type === 'bearer') return !!(auth.token || auth.accessToken);
  if (auth.type === 'client_credentials') {
    return !!(auth.tokenUrl && auth.clientId && auth.clientSecret);
  }
  return false;
}

/**
 * @param {Array<{ id: string, fhirBaseUrl: string, auth?: object }>} rawHospitals
 */
export function computeEhrSecurityPosture(rawHospitals) {
  const list = Array.isArray(rawHospitals) ? rawHospitals : [];

  const httpsOnly =
    list.length === 0
      ? true
      : list.every((h) => {
          try {
            return new URL(String(h.fhirBaseUrl || '').trim()).protocol === 'https:';
          } catch {
            return false;
          }
        });

  const hospitalAuthDetails = list.map((h) => ({
    hospitalId: h.id,
    authOk: hospitalAuthOk(h),
  }));

  const hospitalAuthAllConfigured =
    list.length === 0 ? true : hospitalAuthDetails.every((d) => d.authOk);

  return {
    httpsOnly,
    hospitalAuthAllConfigured,
    hospitalAuthDetails,
    subscriptionWebhook: !!process.env.EHR_FHIR_SUBSCRIPTION_SECRET?.trim(),
    fhirTimeoutConfigured: !!String(process.env.FHIR_REQUEST_TIMEOUT_MS || '').trim(),
    cronSecretConfigured: !!process.env.CRON_SECRET?.trim(),
    adminKeyConfigured: !!process.env.ADMIN_API_KEY?.trim(),
    configuredHospitalCount: list.length,
  };
}
