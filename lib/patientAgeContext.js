import { prisma } from '@/lib/prisma';
import { readDB } from '@/lib/db';
import {
  getPatientAgeInMonths,
  getAgeInMonthsFromIsoDob,
} from '@/lib/pediatricVaccinationSchedule';

/**
 * Age context for pediatric vaccination scheduling (Prisma user, then patients.json).
 * @param {string} patientId
 * @param {string|null|undefined} [childId] profile `pediatric.children[].id` — when set, age from that child's DOB
 */
export async function resolvePatientAgeContext(patientId, childId) {
  const id = String(patientId);
  const childKey = childId != null && String(childId).trim() !== '' ? String(childId).trim() : '';

  let user = null;
  let patients = [];
  try {
    [user, patients] = await Promise.all([
      prisma.user
        .findUnique({
          where: { id: patientId },
          select: { age: true, createdAt: true, preferences: true },
        })
        .catch(() => null),
      readDB('patients.json').catch(() => []),
    ]);
  } catch {
    /* optional DB in tests */
  }

  if (user) {
    if (childKey) {
      const children = Array.isArray(user.preferences?.pediatric?.children)
        ? user.preferences.pediatric.children
        : [];
      const ch = children.find((c) => String(c?.id) === childKey);
      const dob = ch?.dateOfBirth;
      if (dob) {
        const m = getAgeInMonthsFromIsoDob(String(dob));
        if (m != null) {
          return { patient: user, ageMonths: m };
        }
      }
    }
    return { patient: user, ageMonths: getPatientAgeInMonths(user) };
  }

  const row = Array.isArray(patients) ? patients.find((p) => String(p.id) === id) : null;
  if (row) {
    return { patient: row, ageMonths: getPatientAgeInMonths(row) };
  }

  return { patient: null, ageMonths: 0 };
}
