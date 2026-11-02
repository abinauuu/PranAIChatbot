import { readDB, generateId } from '@/lib/db';
import { loadAppointments, persistNewAppointment } from '@/lib/appointments/appointmentStore';
import { prisma } from '@/lib/prisma';
import { invalidateEhrCachesForHospital } from '@/lib/ehr/availability';
import { createEhrAppointment } from '@/lib/ehr/appointments';
import { EHR_BOOKING_ERROR } from '@/lib/ehr/bookingErrors';
import { verifyEhrSlotForBooking } from '@/lib/ehr/slots';
import { isEmergencyUrgency, normalizeBookingUrgency } from '@/lib/bookingUrgency';
import { LOCAL_FALLBACK_HOSPITALS } from '@/lib/localBookingHospitals';

function resolveHospitalName(hospitalId, explicitName) {
  const n = String(explicitName || '').trim();
  if (n) return n;
  const hid = String(hospitalId || '').trim();
  if (!hid) return null;
  const row = LOCAL_FALLBACK_HOSPITALS.find((h) => h.id === hid);
  return row?.name || null;
}

/**
 * Shared booking persistence for POST /api/appointments and paid checkout completion.
 * @param {{ sessionUserId: string, body: Record<string, unknown> }} p
 * @returns {Promise<{ ok: true, appointment: object } | { ok: false, status: number, error: string }>}
 */
export async function createPatientBooking({ sessionUserId, body }) {
  const {
    patientId,
    patientName,
    doctorType,
    doctorName,
    providerId,
    slot,
    slotId,
    symptoms,
    urgency,
    appointmentType,
    vaccines,
    hospitalId,
    hospitalName: hospitalNameBody,
    referralId: referralIdRaw,
  } = body;

  if (!patientName || !doctorName || !slot) {
    return { ok: false, status: 400, error: 'Patient name, doctor name, and slot are required' };
  }

  const uid = String(sessionUserId);
  if (!patientId || String(patientId) !== uid) {
    return { ok: false, status: 403, error: 'Forbidden' };
  }

  const rawSourceThread =
    typeof body.sourceChatThreadId === 'string' ? body.sourceChatThreadId.trim() : '';
  const sourceChatThreadId = rawSourceThread.length >= 8 ? rawSourceThread : null;

  if (isEmergencyUrgency(urgency)) {
    return {
      ok: false,
      status: 400,
      error: 'Emergency visits cannot be booked online. Seek emergency care or use a non-emergency urgency if appropriate.',
      code: 'EMERGENCY_NOT_BOOKABLE',
    };
  }

  const appointments = await loadAppointments();

  const slotNorm = String(slot).trim();
  const docNorm = String(doctorName).trim().toLowerCase();
  const hospitalIdStr = String(hospitalId || '').trim();
  for (const a of appointments) {
    if (!a?.slot || !a?.doctorName) continue;
    const st = String(a.status || 'Booked').toLowerCase();
    if (st === 'cancelled') continue;
    if (String(a.doctorName).trim().toLowerCase() !== docNorm) continue;
    if (String(a.slot).trim() !== slotNorm) continue;
    const aHospital = String(a.hospitalId || '').trim();
    // Same calendar slot at different hospitals should not block each other (e.g. shared "Vaccination Clinic" name).
    if (hospitalIdStr && aHospital && aHospital !== hospitalIdStr) continue;
    return {
      ok: false,
      status: 409,
      error: 'This time slot is already booked for this doctor.',
      code: 'LOCAL_SLOT_CONFLICT',
    };
  }

  const slotIdStr = String(slotId || '').trim();
  const hospitalName = resolveHospitalName(hospitalIdStr, hospitalNameBody);
  if (slotIdStr && !hospitalIdStr) {
    return {
      ok: false,
      status: 400,
      error: 'Hospital is required when booking an EHR time slot.',
      code: EHR_BOOKING_ERROR.HOSPITAL_ID_REQUIRED,
    };
  }

  if (hospitalIdStr && slotIdStr) {
    const verified = await verifyEhrSlotForBooking({
      hospitalId: hospitalIdStr,
      slotId: slotIdStr,
      slot: slotNorm,
    });
    if (!verified.ok) {
      const status = verified.code === EHR_BOOKING_ERROR.SLOT_NOT_FOUND ? 404 : 409;
      return { ok: false, status, error: verified.message, code: verified.code };
    }
  }

  let reminderAt = null;
  if (appointmentType === 'vaccination' && slot) {
    const datePart = slot.split('|')[0].trim();
    const vaccinationDate = new Date(datePart);
    reminderAt = new Date(vaccinationDate);
    reminderAt.setDate(reminderAt.getDate() - 1);
    reminderAt.setHours(9, 0, 0, 0);
  }

  const newAppointment = {
    id: generateId(),
    patientId: uid,
    patientName,
    doctorType,
    doctorName,
    providerId: providerId || null,
    slot,
    slotId: slotId || null,
    symptoms: symptoms || null,
    urgency: normalizeBookingUrgency(urgency),
    appointmentType: appointmentType || 'consultation',
    vaccines: vaccines || [],
    hospitalId: hospitalId || null,
    hospitalName: hospitalName || null,
    ehr:
      hospitalId || providerId || slotId
        ? {
            hospitalId: hospitalId || null,
            providerId: providerId || null,
            slotId: slotId || null,
            appointmentId: null,
            etag: null,
            lastSyncedAt: null,
          }
        : null,
    source: hospitalId || providerId || slotId ? 'local' : 'local',
    syncStatus: hospitalId || providerId || slotId ? 'pending' : 'synced',
    reminderAt,
    reminderSentAt: null,
    status: 'Booked',
    createdAt: new Date().toISOString(),
    ...(sourceChatThreadId ? { sourceChatThreadId } : {}),
  };

  if (newAppointment.ehr?.hospitalId) {
    try {
      const ehrRes = await createEhrAppointment({
        hospitalId: newAppointment.ehr.hospitalId,
        patientId: uid,
        patientName,
        doctorName,
        providerId: newAppointment.ehr.providerId,
        slotId: newAppointment.ehr.slotId,
        slot,
        appointmentType: newAppointment.appointmentType,
        urgency: newAppointment.urgency,
      });
      newAppointment.ehr.appointmentId = ehrRes.appointmentId;
      newAppointment.ehr.etag = ehrRes.etag;
      newAppointment.ehr.lastSyncedAt = new Date().toISOString();
      newAppointment.syncStatus = ehrRes.appointmentId ? 'synced' : 'error';
      await invalidateEhrCachesForHospital(newAppointment.ehr.hospitalId);
    } catch (e) {
      const st = e?.status;
      if (st === 409 || st === 422 || st === 412) {
        return {
          ok: false,
          status: 409,
          error: 'This time slot was just booked by someone else. Please choose another.',
          code: EHR_BOOKING_ERROR.EHR_BOOKING_CONFLICT,
        };
      }
      return {
        ok: false,
        status: 502,
        error: e?.message || 'Hospital scheduling system is temporarily unavailable.',
        code: EHR_BOOKING_ERROR.EHR_UNAVAILABLE,
      };
    }
  }

  await persistNewAppointment(newAppointment, appointments);

  const referralId = String(referralIdRaw || '').trim();
  if (referralId) {
    try {
      await prisma.referral.updateMany({
        where: { id: referralId, patientId: uid, status: 'pending' },
        data: {
          status: 'booked',
          bookedAppointmentId: newAppointment.id,
        },
      });
    } catch (referralErr) {
      console.error('referral book link', referralErr);
    }
  }

  if (patientId) {
    void (async () => {
      try {
        const patients = await readDB('patients.json');
        const patientRow = Array.isArray(patients) ? patients.find((p) => p.id === patientId) : null;
        if (patientRow?.email) {
          const { sendEmail } = await import('@/lib/email');
          await sendEmail({
            to: patientRow.email,
            subject: 'Appointment Confirmation - medbot',
            html: `<h1>Appointment Confirmed</h1><p>Dear ${patientRow.name},</p><p>Your appointment has been booked.</p><ul><li><strong>Doctor:</strong> ${doctorName}</li><li><strong>Time:</strong> ${slot}</li></ul>`,
          });
        }
      } catch (emailError) {
        console.error('Failed to send email:', emailError);
      }
    })();
  }

  return { ok: true, appointment: newAppointment };
}
