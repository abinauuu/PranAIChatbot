import { readDB, writeDB } from '@/lib/db';
import { prisma } from '@/lib/prisma';
import { resolvePatientContact, wantsEmailReminder } from '@/lib/patientContact';
import {
  calculateVaccinationStatus,
  getPatientAgeInMonths,
  getAgeInMonthsFromIsoDob,
} from '@/lib/pediatricVaccinationSchedule';
import { resolvePatientAgeContext } from '@/lib/patientAgeContext';
import { REMINDER_MAX_FAILURES } from '@/lib/reminderEmail';
import { dispatchVaccinationDueReminders } from '@/lib/notifications/channels';
import { resolveWhatsAppTo } from '@/lib/notifications/resolveWhatsAppTo';

const VACCINATIONS_FILE = 'vaccinations.json';
const MAX_IN_MESSAGE = 5;
const MS_DAY = 86400000;

function cooldownDays() {
  const n = Number(process.env.VACCINE_DUE_REMINDER_COOLDOWN_DAYS);
  return Number.isFinite(n) && n > 0 ? n : 14;
}

function pastCooldown(record, nowMs) {
  const raw = record.dueReminderSentAt;
  if (!raw) return true;
  const t = new Date(raw).getTime();
  if (Number.isNaN(t)) return true;
  return nowMs - t >= cooldownDays() * MS_DAY;
}

function rowChildKey(r) {
  return String(r.childId ?? '');
}

/**
 * @param {string} patientId
 * @param {string} key
 * @param {{ age?: string|null, createdAt?: Date|string|null, preferences?: Record<string, unknown>|null }|null} user
 */
async function ageMonthsForVaccinationBucket(patientId, key, user) {
  if (key === '') {
    if (user) {
      return getPatientAgeInMonths(user);
    }
    const { ageMonths } = await resolvePatientAgeContext(patientId);
    return ageMonths;
  }
  const children = Array.isArray(user?.preferences?.pediatric?.children)
    ? user.preferences.pediatric.children
    : [];
  const ch = children.find((c) => String(c?.id) === key);
  const dob = ch?.dateOfBirth;
  if (dob) {
    const m = getAgeInMonthsFromIsoDob(String(dob));
    if (m != null) return m;
  }
  return 0;
}

/**
 * One cron pass: due/overdue pediatric doses per patient, respecting cooldown and notification prefs.
 * Aggregates multiple children (distinct childId on records) into one digest per account.
 */
export async function runVaccinationDueReminderPass() {
  let records = await readDB(VACCINATIONS_FILE);
  if (!Array.isArray(records)) records = [];
  const now = Date.now();
  const nowIso = new Date().toISOString();

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  const errors = [];

  const byPatient = new Map();
  for (const r of records) {
    if (!r?.patientId) continue;
    const id = String(r.patientId);
    if (!byPatient.has(id)) byPatient.set(id, []);
    byPatient.get(id).push(r);
  }

  for (const [patientId, list] of byPatient) {
    let user = null;
    try {
      user = await prisma.user.findUnique({
        where: { id: patientId },
        select: { age: true, createdAt: true, preferences: true },
      });
    } catch {
      user = null;
    }

    const bucketKeys = [...new Set(list.map(rowChildKey))];
    const eligible = [];

    for (const key of bucketKeys) {
      const ageMonths = await ageMonthsForVaccinationBucket(patientId, key, user);
      const subset = list.filter((r) => rowChildKey(r) === key);
      for (const r of subset) {
        if (r.status === 'Completed') continue;
        const failures = Number(r.dueReminderFailureCount || 0);
        if (failures >= REMINDER_MAX_FAILURES) continue;
        const computed = calculateVaccinationStatus(r, ageMonths);
        if (computed !== 'Due' && computed !== 'Overdue') continue;
        if (!pastCooldown(r, now)) continue;
        eligible.push({ ...r, computedStatus: computed });
      }
    }

    if (eligible.length === 0) continue;

    const contact = await resolvePatientContact(patientId);
    if (!contact) {
      skipped++;
      continue;
    }
    const n = contact.preferences?.notifications || {};
    const canEmail = contact.email && wantsEmailReminder(contact.preferences);
    const canSms = contact.mobile && n.sms;
    const canWa = resolveWhatsAppTo(contact) && n.whatsapp;
    if (!canEmail && !canSms && !canWa) {
      skipped++;
      continue;
    }

    const display = eligible.slice(0, MAX_IN_MESSAGE).map((r) => ({
      vaccineName: r.vaccineName,
      doseNumber: r.doseNumber,
      status: r.computedStatus,
    }));
    const moreCount = eligible.length - display.length;

    try {
      const results = await dispatchVaccinationDueReminders(contact, {
        patientName: contact.name || 'there',
        vaccines: display,
        moreCount,
      });
      const anyOk = results.some((r) => r.ok);
      const allSkipped = results.length > 0 && results.every((r) => r.skipped);
      if (anyOk) {
        const eligibleIds = new Set(eligible.map((e) => e.id));
        records = records.map((row) => {
          if (!eligibleIds.has(row.id)) return row;
          return {
            ...row,
            dueReminderSentAt: nowIso,
            dueReminderFailureCount: 0,
            lastDueReminderError: null,
          };
        });
        sent++;
      } else if (allSkipped) {
        skipped++;
      } else {
        failed++;
        const msg = results.map((r) => r.error || r.reason).filter(Boolean).join('; ') || 'send_failed';
        errors.push({ patientId, error: msg });
        const eligibleIds = new Set(eligible.map((e) => e.id));
        records = records.map((row) => {
          if (!eligibleIds.has(row.id)) return row;
          return {
            ...row,
            dueReminderFailureCount: Number(row.dueReminderFailureCount || 0) + 1,
            lastDueReminderError: msg,
          };
        });
      }
    } catch (e) {
      failed++;
      const msg = e?.message || 'send_failed';
      errors.push({ patientId, error: msg });
      const eligibleIds = new Set(eligible.map((e) => e.id));
      records = records.map((row) => {
        if (!eligibleIds.has(row.id)) return row;
        return {
          ...row,
          dueReminderFailureCount: Number(row.dueReminderFailureCount || 0) + 1,
          lastDueReminderError: msg,
        };
      });
    }
  }

  await writeDB(VACCINATIONS_FILE, records);
  return {
    ok: true,
    sent,
    skipped,
    failed,
    errors: errors.slice(0, 20),
    maxFailures: REMINDER_MAX_FAILURES,
    cooldownDays: cooldownDays(),
  };
}
