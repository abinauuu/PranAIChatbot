import { readDB, writeDB, generateId } from '@/lib/db';
import { createCallCenterTicket } from '@/lib/escalation/callCenterClient';

const FILE = 'emergency_cases.json';

async function ensureArray() {
  let v = await readDB(FILE);
  if (!Array.isArray(v)) {
    v = [];
    await writeDB(FILE, v);
  }
  return v;
}

export async function createEmergencyCase({
  patientId,
  symptoms,
  summary,
  language,
  source = 'triage',
  severity = 'emergency',
  contact = null,
} = {}) {
  const now = new Date().toISOString();
  const cases = await ensureArray();

  const item = {
    id: generateId(),
    patientId: patientId ? String(patientId) : null,
    symptoms: String(symptoms || '').slice(0, 4000),
    summary: summary ? String(summary).slice(0, 2000) : null,
    severity,
    source,
    language: language || 'en',
    status: 'open',
    createdAt: now,
    updatedAt: now,
    callCenter: {
      ok: false,
      ticketId: null,
      attemptedAt: null,
      error: null,
    },
    contact: contact && typeof contact === 'object' ? contact : null,
  };

  cases.push(item);
  await writeDB(FILE, cases);

  const ticketPayload = {
    emergencyCaseId: item.id,
    patientId: item.patientId,
    severity: item.severity,
    summary: item.summary,
    symptoms: item.symptoms,
    createdAt: item.createdAt,
    contact: item.contact,
  };

  try {
    const res = await createCallCenterTicket(ticketPayload);
    const next = {
      ...item,
      updatedAt: new Date().toISOString(),
      callCenter: {
        ok: !!res.ok,
        ticketId: res.ticketId || null,
        attemptedAt: new Date().toISOString(),
        error: res.ok ? null : (res.body || res.reason || res.status || 'ticket_failed'),
      },
    };
    cases[cases.length - 1] = next;
    await writeDB(FILE, cases);
    return next;
  } catch (e) {
    const next = {
      ...item,
      updatedAt: new Date().toISOString(),
      callCenter: {
        ok: false,
        ticketId: null,
        attemptedAt: new Date().toISOString(),
        error: e?.message || 'ticket_failed',
      },
    };
    cases[cases.length - 1] = next;
    await writeDB(FILE, cases);
    return next;
  }
}

export async function listEmergencyCases({ patientId } = {}) {
  const cases = await ensureArray();
  const out = patientId ? cases.filter((c) => String(c.patientId) === String(patientId)) : cases;
  out.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return out;
}

