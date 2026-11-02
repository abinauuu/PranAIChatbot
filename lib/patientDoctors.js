import { mapDoctorToPublic } from '@/lib/patientDoctorDto';
import { normalizeSpecialtySlug } from '@/lib/specialtySlug';

export { normalizeSpecialtySlug };

/**
 * Pick a specialty slug that has at least one active listed doctor; else general-physician.
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {string} candidateSlug
 */
export async function resolveSafeSpecialtySlug(prisma, candidateSlug) {
  const slug = normalizeSpecialtySlug(candidateSlug);
  const count = await prisma.doctor.count({
    where: { active: true, specialtySlug: slug },
  });
  if (count > 0) return slug;
  const gp = await prisma.doctor.count({
    where: { active: true, specialtySlug: 'general-physician' },
  });
  if (gp > 0) return 'general-physician';
  return slug;
}

export async function listPublicDoctorsBySlug(prisma, specialtySlug) {
  const slug = normalizeSpecialtySlug(specialtySlug);
  const rows = await prisma.doctor.findMany({
    where: { active: true, specialtySlug: slug },
    orderBy: { name: 'asc' },
  });
  return rows.map(mapDoctorToPublic);
}

/**
 * Listed doctors for a specialty, optionally filtered by city/location/hospital substring.
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {{ specialtySlug: string; locationSubstring?: string; limit?: number }} args
 */
export async function listPublicDoctorsBySpecialtyAndLocation(prisma, args) {
  const slug = normalizeSpecialtySlug(args.specialtySlug);
  const loc = String(args.locationSubstring || '').trim();
  const limit =
    typeof args.limit === 'number' && args.limit > 0 ? Math.min(args.limit, 50) : 25;

  const base = { active: true, specialtySlug: slug };
  const where =
    loc.length > 0
      ? {
          AND: [
            base,
            {
              OR: [
                { location: { contains: loc, mode: 'insensitive' } },
                { hospital: { contains: loc, mode: 'insensitive' } },
                { name: { contains: loc, mode: 'insensitive' } },
              ],
            },
          ],
        }
      : base;

  const rows = await prisma.doctor.findMany({
    where,
    orderBy: { name: 'asc' },
    take: limit,
  });
  return rows.map(mapDoctorToPublic);
}

const directoryBaseWhere = { active: true, specialtySlug: { not: null } };

/**
 * @param {string} q
 * @returns {import('@prisma/client').Prisma.DoctorWhereInput}
 */
function buildDirectoryWhere(q) {
  const trimmed = String(q || '').trim();
  if (!trimmed) {
    return directoryBaseWhere;
  }
  const slugish = trimmed.toLowerCase().replace(/\s+/g, '-');
  return {
    AND: [
      directoryBaseWhere,
      {
        OR: [
          { name: { contains: trimmed, mode: 'insensitive' } },
          { hospital: { contains: trimmed, mode: 'insensitive' } },
          { location: { contains: trimmed, mode: 'insensitive' } },
          { specialization: { contains: trimmed, mode: 'insensitive' } },
          { type: { contains: trimmed, mode: 'insensitive' } },
          { specialtySlug: { contains: trimmed, mode: 'insensitive' } },
          { specialtySlug: { contains: slugish, mode: 'insensitive' } },
        ],
      },
    ],
  };
}

/**
 * Paginated patient directory (listed doctors only).
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {{ q?: string; skip: number; take: number }} args
 */
export async function listPublicDoctorsDirectoryPage(prisma, { q, skip, take }) {
  const rows = await prisma.doctor.findMany({
    where: buildDirectoryWhere(q),
    orderBy: { name: 'asc' },
    skip,
    take,
  });
  return rows.map(mapDoctorToPublic);
}

/**
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {{ q?: string }} args
 */
export async function countPublicDoctorsDirectory(prisma, { q }) {
  return prisma.doctor.count({ where: buildDirectoryWhere(q) });
}

/**
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {{ limit?: number }} [options]
 */
export async function listAllPublicDoctors(prisma, options = {}) {
  const limit =
    typeof options.limit === 'number' && options.limit > 0 ? options.limit : 2000;
  const rows = await prisma.doctor.findMany({
    where: directoryBaseWhere,
    orderBy: [{ name: 'asc' }],
    take: limit,
  });
  return rows.map(mapDoctorToPublic);
}
