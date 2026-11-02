import { getConfiguredHospitals } from './fhirClient';
import { fhirFetch, pickHospital } from './fhirClient';
import { readDB, writeDB, generateId } from '@/lib/db';
import { loadAppointments, replaceAllAppointments } from '@/lib/appointments/appointmentStore';

const SYNC_STATE_FILE = 'ehr_appointments_sync.json';

function refId(ref) {
  if (!ref) return null;
  if (typeof ref === 'string') return ref.split('/').pop() || null;
  if (ref.reference) return refId(ref.reference);
  return null;
}

function pickParticipant(appointment, resourceType) {
  const parts = Array.isArray(appointment?.participant) ? appointment.participant : [];
  for (const p of parts) {
    const rt = String(p?.actor?.reference || '').split('/')[0];
    if (rt === resourceType) return p;
  }
  return null;
}

function apptToLocal({ hospitalId, a }) {
  const patientPart = pickParticipant(a, 'Patient');
  const practitionerRolePart = pickParticipant(a, 'PractitionerRole');
  const patientId = refId(patientPart?.actor);
  const providerId = refId(practitionerRolePart?.actor);

  const start = a?.start ? String(a.start) : null;
  const slotId = Array.isArray(a?.slot) && a.slot[0] ? refId(a.slot[0]) : null;
  const patientName = patientPart?.actor?.display ? String(patientPart.actor.display) : null;

  return {
    id: generateId(),
    patientId: patientId || null,
    patientName: patientName || 'Unknown',
    doctorType: null,
    doctorName: providerId || null,
    providerId: providerId || null,
    slot: start ? `${start} | ${start}` : null,
    slotId: slotId || null,
    symptoms: null,
    urgency: null,
    appointmentType: 'consultation',
    vaccines: [],
    hospitalId,
    ehr: {
      hospitalId,
      providerId: providerId || null,
      slotId: slotId || null,
      appointmentId: a?.id ? String(a.id) : null,
      etag: null,
      lastSyncedAt: new Date().toISOString(),
    },
    source: 'ehr',
    syncStatus: 'synced',
    reminderAt: null,
    reminderSentAt: null,
    status: a?.status === 'cancelled' ? 'Cancelled' : 'Booked',
    createdAt: new Date().toISOString(),
  };
}

async function loadState() {
  const s = await readDB(SYNC_STATE_FILE);
  if (s && typeof s === 'object' && !Array.isArray(s)) return s;
  await writeDB(SYNC_STATE_FILE, {});
  return {};
}

export async function syncEhrAppointments({ hospitalIds = null, sinceIso = null } = {}) {
  const hospitals = getConfiguredHospitals().filter((h) =>
    Array.isArray(hospitalIds) ? hospitalIds.includes(h.id) : true
  );

  const state = await loadState();
  let appts = await loadAppointments();
  if (!Array.isArray(appts)) appts = [];

  let created = 0;
  let updated = 0;
  const perHospital = [];

  for (const h of hospitals) {
    const hosp = pickHospital(h.id);
    if (!hosp) continue;

    const last = sinceIso || state?.[h.id]?.lastSyncedAt || null;
    const query = last
      ? `/Appointment?_count=200&_sort=-_lastUpdated&_lastUpdated=ge${encodeURIComponent(last)}`
      : `/Appointment?_count=200&_sort=-_lastUpdated`;

    try {
      const bundle = await fhirFetch(hosp, query);
      const resources = (bundle?.entry || [])
        .map((e) => e.resource)
        .filter((r) => r?.resourceType === 'Appointment');

      let hospCreated = 0;
      let hospUpdated = 0;

      for (const a of resources) {
        const appointmentId = a?.id ? String(a.id) : null;
        if (!appointmentId) continue;

        const idx = appts.findIndex((x) => x?.ehr?.hospitalId === h.id && x?.ehr?.appointmentId === appointmentId);
        if (idx === -1) {
          appts.push(apptToLocal({ hospitalId: h.id, a }));
          created += 1;
          hospCreated += 1;
          continue;
        }

        const row = appts[idx];
        const nextStatus = a?.status === 'cancelled' ? 'Cancelled' : 'Booked';
        const nextSlot = a?.start ? `${String(a.start)} | ${String(a.start)}` : row.slot;
        const next = {
          ...row,
          status: nextStatus,
          slot: nextSlot,
          syncStatus: 'synced',
          ehr: {
            ...(row.ehr || {}),
            hospitalId: h.id,
            lastSyncedAt: new Date().toISOString(),
          },
        };
        appts[idx] = next;
        updated += 1;
        hospUpdated += 1;
      }

      state[h.id] = { lastSyncedAt: new Date().toISOString() };
      perHospital.push({ hospitalId: h.id, appointments: resources.length, created: hospCreated, updated: hospUpdated });
    } catch (e) {
      perHospital.push({ hospitalId: h.id, error: e?.message || 'sync_failed' });
    }
  }

  await replaceAllAppointments(appts);
  await writeDB(SYNC_STATE_FILE, state);

  return { ok: true, hospitals: hospitals.length, created, updated, perHospital };
}

