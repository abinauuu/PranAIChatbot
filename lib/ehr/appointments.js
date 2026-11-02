import { normalizeBookingUrgency } from '@/lib/bookingUrgency';
import { pickHospital, fhirRequest } from './fhirClient';

/** HL7 v3 ActPriority on Appointment.priority (0..1 CodeableConcept in FHIR R4). */
function fhirPriorityFromUrgency(urgency) {
  const u = normalizeBookingUrgency(urgency);
  const code = u === 'emergency' ? 'EM' : u === 'urgent' ? 'UR' : 'R';
  return {
    coding: [
      {
        system: 'http://terminology.hl7.org/CodeSystem/v3-ActPriority',
        code,
        display: u === 'emergency' ? 'emergency' : u === 'urgent' ? 'urgent' : 'routine',
      },
    ],
  };
}

function safeText(x, max = 128) {
  const s = String(x || '').trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max) : s;
}

function parseSlot(slot) {
  // We store slot as `${datePart} | ...` in local DB; the first segment is parseable by Date in many cases.
  const raw = String(slot || '');
  const datePart = raw.split('|')[0]?.trim();
  const dt = datePart ? new Date(datePart) : null;
  return Number.isFinite(dt?.getTime?.()) ? dt.toISOString() : null;
}

export async function createEhrAppointment({
  hospitalId,
  patientId,
  patientName,
  doctorName,
  providerId,
  slotId,
  slot,
  appointmentType,
  urgency,
}) {
  const hosp = pickHospital(hospitalId);
  if (!hosp) throw new Error('Unknown hospital');

  const start = parseSlot(slot);

  const resource = {
    resourceType: 'Appointment',
    status: 'booked',
    description: safeText(`${appointmentType || 'consultation'}${urgency ? ` (${urgency})` : ''}`, 256),
    comment: safeText(`Booked via medbot for ${patientName || patientId}`, 512),
    start: start || undefined,
    priority: urgency ? fhirPriorityFromUrgency(urgency) : undefined,
    participant: [
      ...(providerId
        ? [
            {
              actor: { reference: `PractitionerRole/${providerId}` },
              status: 'accepted',
            },
          ]
        : []),
      ...(patientId
        ? [
            {
              actor: { reference: `Patient/${patientId}`, display: safeText(patientName, 128) || undefined },
              status: 'accepted',
            },
          ]
        : []),
    ],
    slot: slotId ? [{ reference: `Slot/${slotId}` }] : undefined,
    supportingInformation: doctorName ? [{ display: safeText(doctorName, 128) }] : undefined,
  };

  const { json, etag } = await fhirRequest(hosp, '/Appointment', {
    method: 'POST',
    body: resource,
  });

  const appointmentId = json?.id ? String(json.id) : null;
  return { appointmentId, etag: etag || null, resource: json };
}

export async function cancelEhrAppointment({ hospitalId, appointmentId, etag }) {
  const hosp = pickHospital(hospitalId);
  if (!hosp) throw new Error('Unknown hospital');
  if (!appointmentId) throw new Error('Missing EHR appointmentId');

  // Prefer conditional update with If-Match when we have an etag.
  const headers = etag ? { 'If-Match': etag } : null;
  const { json, etag: nextEtag } = await fhirRequest(
    hosp,
    `/Appointment/${encodeURIComponent(appointmentId)}`,
    {
    method: 'PATCH',
    headers: {
      ...(headers || {}),
      'Content-Type': 'application/json-patch+json',
    },
    body: JSON.stringify([{ op: 'replace', path: '/status', value: 'cancelled' }]),
  });

  return { etag: nextEtag || null, resource: json };
}

