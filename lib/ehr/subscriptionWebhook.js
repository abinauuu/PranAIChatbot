/**
 * Derive hospitalId (and optional slot scope) from FHIR Subscription notification bodies.
 */

function firstString(...vals) {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/**
 * @param {Record<string, unknown>} mapJson — parsed EHR_SUBSCRIPTION_HOSPITAL_MAP_JSON: subscriptionId → hospitalId
 */
export function resolveHospitalFromSubscriptionMap(subscriptionId, mapJson) {
  if (!subscriptionId || !mapJson || typeof mapJson !== 'object') return null;
  const sid = String(subscriptionId);
  const v = mapJson[sid] ?? mapJson[subscriptionId];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/**
 * @param {unknown} body
 * @param {{ subscriptionMap?: Record<string, string>|null }} [opts]
 * @returns {{ hospitalId: string|null, providerId: string|null, date: string|null, subscriptionId: string|null }}
 */
export function parseFhirSubscriptionBody(body, opts = {}) {
  const subscriptionMap = opts.subscriptionMap && typeof opts.subscriptionMap === 'object' ? opts.subscriptionMap : null;

  if (!body || typeof body !== 'object') {
    return { hospitalId: null, providerId: null, date: null, subscriptionId: null };
  }

  const direct = firstString(body.hospitalId, body.hospital_id);
  if (direct) {
    return {
      hospitalId: direct,
      providerId: firstString(body.providerId, body.provider_id),
      date: firstString(body.date),
      subscriptionId: firstString(body.subscriptionId, body.subscription_id),
    };
  }

  const params = body.parameter;
  if (Array.isArray(params)) {
    const getPart = (name) => {
      const row = params.find((p) => p?.name === name);
      return firstString(row?.valueString, row?.valueId, row?.valueReference?.reference);
    };
    const hid = getPart('hospitalId') || getPart('hospital');
    const subRef = getPart('subscription');
    const subId = subRef?.split('/')?.pop() || null;
    const mapped = subId && subscriptionMap ? resolveHospitalFromSubscriptionMap(subId, subscriptionMap) : null;
    return {
      hospitalId: hid || mapped,
      providerId: getPart('providerId') || getPart('provider'),
      date: getPart('date'),
      subscriptionId: subId,
    };
  }

  if (body.resourceType === 'Bundle' && Array.isArray(body.entry)) {
    let subscriptionId = null;
    let hospitalFromExt = null;
    let slotDate = null;
    let providerFromSlot = null;
    for (const e of body.entry) {
      const r = e?.resource;
      if (!r || typeof r !== 'object') continue;
      if (r.resourceType === 'SubscriptionStatus') {
        const sub = r.subscription;
        const ref =
          typeof sub === 'string'
            ? sub.split('/').pop()
            : typeof sub?.reference === 'string'
              ? sub.reference.split('/').pop()
              : null;
        subscriptionId = firstString(ref, sub?.id);
      }
      if (r.resourceType === 'Slot' && typeof r.start === 'string' && r.start.length >= 10) {
        slotDate = r.start.slice(0, 10);
      }
      if (r.resourceType === 'Slot' && r.schedule?.reference && typeof r.schedule.reference === 'string') {
        const ref = r.schedule.reference.trim();
        const m = /(PractitionerRole|Practitioner)\/([^/?#]+)/.exec(ref);
        if (m && m[2]) providerFromSlot = m[2];
      }
      const ext = r.meta?.extension || r.extension;
      if (Array.isArray(ext)) {
        for (const x of ext) {
          if (x?.url?.includes('hospital') && x.valueString) hospitalFromExt = x.valueString;
        }
      }
    }
    const mapped = subscriptionId && subscriptionMap ? resolveHospitalFromSubscriptionMap(subscriptionId, subscriptionMap) : null;
    const hospitalIdResolved = hospitalFromExt || mapped;
    const resolvedProvider = providerFromSlot;
    if (slotDate && hospitalIdResolved) {
      return {
        hospitalId: hospitalIdResolved,
        providerId: resolvedProvider,
        date: slotDate,
        subscriptionId,
      };
    }
    return {
      hospitalId: hospitalIdResolved,
      providerId: resolvedProvider,
      date: slotDate,
      subscriptionId,
    };
  }

  return { hospitalId: null, providerId: null, date: null, subscriptionId: null };
}
