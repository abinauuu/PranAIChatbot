import { EHR_BOOKING_ERROR } from './bookingErrors';
import { pickHospital, fhirFetch } from './fhirClient';

/** Client `slot` string: first segment before `|` should be an instant (matches ehrSlotKey / directory keys). */
export function parseBookingSlotStart(slot) {
  const raw = String(slot || '');
  const datePart = raw.split('|')[0]?.trim();
  const dt = datePart ? new Date(datePart) : null;
  return Number.isFinite(dt?.getTime?.()) ? dt.toISOString() : null;
}

function instantsRoughlyEqual(isoA, isoB, toleranceMs = 90_000) {
  if (!isoA || !isoB) return true;
  const da = new Date(isoA).getTime();
  const db = new Date(isoB).getTime();
  if (!Number.isFinite(da) || !Number.isFinite(db)) return false;
  return Math.abs(da - db) <= toleranceMs;
}


/**
 * Confirms the Slot exists, is free, and (when derivable) matches the submitted start instant.
 * @returns {Promise<{ ok: true, resource: object } | { ok: false, code: string, message: string }>}
 */
export async function verifyEhrSlotForBooking({ hospitalId, slotId, slot, signal } = {}) {
  const hid = String(hospitalId || '').trim();
  const sid = String(slotId || '').trim();
  if (!hid || !sid) {
    return { ok: false, code: EHR_BOOKING_ERROR.SLOT_UNAVAILABLE, message: 'Missing hospital or slot identifier.' };
  }

  const hosp = pickHospital(hid);
  if (!hosp) {
    return { ok: false, code: EHR_BOOKING_ERROR.SLOT_UNAVAILABLE, message: 'Unknown hospital.' };
  }

  let resource;
  try {
    resource = await fhirFetch(hosp, `/Slot/${encodeURIComponent(sid)}`, { signal });
  } catch (e) {
    if (e?.status === 404) {
      return {
        ok: false,
        code: EHR_BOOKING_ERROR.SLOT_NOT_FOUND,
        message: 'That time slot no longer exists in the hospital system.',
      };
    }
    return {
      ok: false,
      code: EHR_BOOKING_ERROR.SLOT_UNAVAILABLE,
      message: e?.message || 'Could not verify slot availability.',
    };
  }

  if (!resource || resource.resourceType !== 'Slot') {
    return {
      ok: false,
      code: EHR_BOOKING_ERROR.SLOT_UNAVAILABLE,
      message: 'Invalid slot response from hospital system.',
    };
  }

  const st = String(resource.status || '').toLowerCase();
  if (st && st !== 'free') {
    return {
      ok: false,
      code: EHR_BOOKING_ERROR.SLOT_UNAVAILABLE,
      message: 'This time slot is no longer available. Please choose another.',
    };
  }

  const expected = parseBookingSlotStart(slot);
  const actualStart = resource.start ? String(resource.start) : null;
  if (expected && actualStart && !instantsRoughlyEqual(expected, actualStart)) {
    return {
      ok: false,
      code: EHR_BOOKING_ERROR.SLOT_TIME_MISMATCH,
      message: 'Slot time does not match the hospital record. Please refresh and try again.',
    };
  }

  return { ok: true, resource };
}