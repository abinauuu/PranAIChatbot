import { readDB, writeDB } from '@/lib/db';
import { prisma } from '@/lib/prisma';

function useSqlAppointments() {
  return Boolean(String(process.env.DATABASE_URL || '').trim());
}

function parseOptionalDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * @param {import('@prisma/client').PortalAppointment | Record<string, unknown>} row
 */
export function appointmentRowToApiShape(row) {
  if (!row) return row;
  const o = typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
  for (const k of ['reminderAt', 'reminderSentAt', 'createdAt', 'cancelledAt', 'lastReminderAttemptAt']) {
    if (o[k] instanceof Date) o[k] = o[k].toISOString();
  }
  return o;
}

/**
 * @param {Record<string, unknown>} row
 */
function appointmentToPrismaCreate(row) {
  return {
    id: String(row.id),
    patientId: String(row.patientId),
    patientName: row.patientName != null ? String(row.patientName) : null,
    doctorType: row.doctorType != null ? String(row.doctorType) : null,
    doctorName: String(row.doctorName),
    providerId: row.providerId != null ? String(row.providerId) : null,
    slot: String(row.slot),
    slotId: row.slotId != null ? String(row.slotId) : null,
    symptoms: row.symptoms != null ? String(row.symptoms) : null,
    urgency: String(row.urgency || 'routine'),
    appointmentType: String(row.appointmentType || 'consultation'),
    vaccines: row.vaccines === undefined ? undefined : row.vaccines,
    hospitalId: row.hospitalId != null ? String(row.hospitalId) : null,
    hospitalName: row.hospitalName != null ? String(row.hospitalName) : null,
    ehr: row.ehr === undefined ? undefined : row.ehr,
    source: String(row.source || 'local'),
    syncStatus: row.syncStatus != null ? String(row.syncStatus) : null,
    reminderAt: parseOptionalDate(row.reminderAt),
    reminderSentAt: parseOptionalDate(row.reminderSentAt),
    reminderFailureCount: Math.max(0, Math.floor(Number(row.reminderFailureCount || 0))),
    lastReminderError: row.lastReminderError != null ? String(row.lastReminderError) : null,
    lastReminderAttemptAt: parseOptionalDate(row.lastReminderAttemptAt),
    status: String(row.status || 'Booked'),
    cancelledAt: parseOptionalDate(row.cancelledAt),
    createdAt: parseOptionalDate(row.createdAt) || new Date(),
    ehrError: row.ehrError != null ? String(row.ehrError) : null,
    sourceChatThreadId:
      row.sourceChatThreadId != null && String(row.sourceChatThreadId).trim()
        ? String(row.sourceChatThreadId).trim()
        : null,
  };
}

export async function loadAppointments() {
  if (useSqlAppointments()) {
    const rows = await prisma.portalAppointment.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(appointmentRowToApiShape);
  }
  const raw = await readDB('appointments.json');
  return Array.isArray(raw) ? raw : [];
}

/**
 * @param {Record<string, unknown>} row
 * @param {unknown[]} listSnapshotForJson Same array used for conflict checks (file-backed mode only).
 */
export async function persistNewAppointment(row, listSnapshotForJson) {
  if (useSqlAppointments()) {
    await prisma.portalAppointment.create({ data: appointmentToPrismaCreate(row) });
    return;
  }
  const base = Array.isArray(listSnapshotForJson) ? listSnapshotForJson : [];
  await writeDB('appointments.json', [...base, row]);
}

/**
 * Full replace (cron reminders, EHR ingest, file parity).
 * @param {Record<string, unknown>[]} list
 */
export async function replaceAllAppointments(list) {
  if (useSqlAppointments()) {
    const rows = Array.isArray(list) ? list : [];
    await prisma.$transaction(async (tx) => {
      await tx.portalAppointment.deleteMany({});
      if (rows.length > 0) {
        await tx.portalAppointment.createMany({
          data: rows.map((r) => appointmentToPrismaCreate(r)),
        });
      }
    });
    return;
  }
  await writeDB('appointments.json', Array.isArray(list) ? list : []);
}

/**
 * @param {string} id
 * @param {Record<string, unknown>} nextRow
 */
export async function updateAppointmentById(id, nextRow) {
  if (useSqlAppointments()) {
    const data = appointmentToPrismaCreate(nextRow);
    const { id: _drop, ...updateData } = data;
    await prisma.portalAppointment.update({
      where: { id: String(id) },
      data: updateData,
    });
    return;
  }
  const all = await readDB('appointments.json');
  if (!Array.isArray(all)) {
    throw new Error('Appointments store unavailable');
  }
  const idx = all.findIndex((a) => a?.id === id);
  if (idx === -1) {
    throw new Error('Appointment not found');
  }
  all[idx] = nextRow;
  await writeDB('appointments.json', all);
}
