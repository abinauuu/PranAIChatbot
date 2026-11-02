import { prisma } from '@/lib/prisma';
import { readDB } from '@/lib/db';

/**
 * Resolve patient email/name for reminders and transactional mail.
 * Prefers Prisma (registered users); falls back to legacy patients.json.
 */
export async function resolvePatientContact(patientId) {
  const id = String(patientId || '').trim();
  if (!id) return null;
  try {
    const user = await prisma.user.findUnique({
      where: { id },
      select: { email: true, name: true, mobile: true, preferences: true },
    });
    if (user?.email) {
      return {
        source: 'prisma',
        email: user.email,
        name: user.name,
        mobile: user.mobile,
        preferences: user.preferences || {},
      };
    }
  } catch {
    /* DB optional in some test envs */
  }
  try {
    const patients = await readDB('patients.json');
    const p = Array.isArray(patients) ? patients.find((x) => String(x.id) === id) : null;
    if (p?.email) {
      return {
        source: 'json',
        email: p.email,
        name: p.name,
        mobile: p.mobile,
        preferences: {},
      };
    }
  } catch {
    /* no file */
  }
  return null;
}

export function wantsEmailReminder(preferences) {
  const n = preferences?.notifications;
  if (n && typeof n.email === 'boolean') return n.email;
  return true;
}
