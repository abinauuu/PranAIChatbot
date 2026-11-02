/**
 * Deep-merge notification, consent, insurance, and emergency-contact slices for User.preferences JSON.
 */
export function mergeUserPreferences(existing, incoming) {
  if (!incoming || typeof incoming !== 'object') return existing ?? null;
  const base =
    existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {};

  const bp = base.pediatric && typeof base.pediatric === 'object' && !Array.isArray(base.pediatric)
    ? base.pediatric
    : {};
  const ip = incoming.pediatric && typeof incoming.pediatric === 'object' && !Array.isArray(incoming.pediatric)
    ? incoming.pediatric
    : {};
  const pediatricMerged = { ...bp, ...ip };
  if (Array.isArray(ip.children)) {
    pediatricMerged.children = ip.children;
  }

  return {
    ...base,
    ...incoming,
    notifications: {
      ...(base.notifications && typeof base.notifications === 'object' ? base.notifications : {}),
      ...(incoming.notifications && typeof incoming.notifications === 'object'
        ? incoming.notifications
        : {}),
    },
    consent: {
      ...(base.consent && typeof base.consent === 'object' ? base.consent : {}),
      ...(incoming.consent && typeof incoming.consent === 'object' ? incoming.consent : {}),
    },
    insurance: {
      ...(base.insurance && typeof base.insurance === 'object' ? base.insurance : {}),
      ...(incoming.insurance && typeof incoming.insurance === 'object' ? incoming.insurance : {}),
    },
    emergencyContact: {
      ...(base.emergencyContact && typeof base.emergencyContact === 'object'
        ? base.emergencyContact
        : {}),
      ...(incoming.emergencyContact && typeof incoming.emergencyContact === 'object'
        ? incoming.emergencyContact
        : {}),
    },
    pediatric: pediatricMerged,
    insurancePolicies: Array.isArray(incoming.insurancePolicies)
      ? incoming.insurancePolicies
      : base.insurancePolicies,
    ehr: {
      ...(base.ehr && typeof base.ehr === 'object' && !Array.isArray(base.ehr) ? base.ehr : {}),
      ...(incoming.ehr && typeof incoming.ehr === 'object' && !Array.isArray(incoming.ehr) ? incoming.ehr : {}),
      patientRefsByHospital: {
        ...(base.ehr?.patientRefsByHospital &&
        typeof base.ehr.patientRefsByHospital === 'object' &&
        !Array.isArray(base.ehr.patientRefsByHospital)
          ? base.ehr.patientRefsByHospital
          : {}),
        ...(incoming.ehr?.patientRefsByHospital &&
        typeof incoming.ehr.patientRefsByHospital === 'object' &&
        !Array.isArray(incoming.ehr.patientRefsByHospital)
          ? incoming.ehr.patientRefsByHospital
          : {}),
      },
    },
  };
}
