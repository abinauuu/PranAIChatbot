import { readDB } from '@/lib/db';
import { loadAppointments } from '@/lib/appointments/appointmentStore';

function norm(x) {
  return String(x || '').toLowerCase().trim();
}

async function hasAppointmentRelationship(patientId, doctor) {
  const appts = await loadAppointments();
  if (!Array.isArray(appts)) return false;
  const pid = String(patientId);
  const dn = norm(doctor?.n);
  const du = norm(doctor?.u);
  return appts.some((a) => {
    if (!a || String(a.patientId) !== pid) return false;
    const doc = norm(a.doctorName);
    if (!doc) return false;
    if (dn && doc.includes(dn)) return true;
    if (du && doc.includes(du)) return true;
    return false;
  });
}

async function hasHandoffRelationship(patientId, doctor) {
  const items = await readDB('handoffs.json');
  if (!Array.isArray(items)) return false;
  const pid = String(patientId);
  const dn = norm(doctor?.n);
  const du = norm(doctor?.u);
  return items.some((h) => {
    if (!h || String(h.patientId) !== pid) return false;
    const deliveredBy = norm(h?.deliveredBy?.doctor);
    if (!deliveredBy) return false;
    if (dn && deliveredBy.includes(dn)) return true;
    if (du && deliveredBy.includes(du)) return true;
    return false;
  });
}

export async function doctorCanAccessPatient(patientId, doctor) {
  if (!patientId || !doctor) return false;
  try {
    if (await hasAppointmentRelationship(patientId, doctor)) return true;
    if (await hasHandoffRelationship(patientId, doctor)) return true;
  } catch {
    return false;
  }
  return false;
}

