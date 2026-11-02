import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  countPublicDoctorsDirectory,
  listAllPublicDoctors,
  listPublicDoctorsBySlug,
  listPublicDoctorsDirectoryPage,
  normalizeSpecialtySlug,
} from '@/lib/patientDoctors';
import { rateLimit, clientKey } from '@/lib/rateLimit';

export async function GET(req) {
  const ip = clientKey(req);
  const limited = rateLimit(`doctors-get:${ip}`, { windowMs: 60_000, max: 120 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const all = searchParams.get('all');
    const directory = searchParams.get('directory');
    const type = searchParams.get('type');

    if (directory === '1') {
      const pageRaw = parseInt(searchParams.get('page') || '1', 10);
      const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
      let pageSize = parseInt(searchParams.get('pageSize') || '24', 10);
      if (!Number.isFinite(pageSize)) pageSize = 24;
      pageSize = Math.min(100, Math.max(1, pageSize));
      const q = searchParams.get('q') ?? '';
      const skip = (page - 1) * pageSize;
      const [doctors, total] = await Promise.all([
        listPublicDoctorsDirectoryPage(prisma, { q, skip, take: pageSize }),
        countPublicDoctorsDirectory(prisma, { q }),
      ]);
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      return NextResponse.json({
        doctors,
        total,
        page,
        pageSize,
        totalPages,
        hasMore: page < totalPages,
      });
    }

    if (all === '1') {
      const [doctors, total] = await Promise.all([
        listAllPublicDoctors(prisma, { limit: 2000 }),
        countPublicDoctorsDirectory(prisma, { q: '' }),
      ]);
      return NextResponse.json({
        doctors,
        total,
        limited: total > doctors.length,
      });
    }

    const slug = normalizeSpecialtySlug(type || 'general-physician');
    let doctors = await listPublicDoctorsBySlug(prisma, slug);
    if (doctors.length === 0 && slug !== 'general-physician') {
      doctors = await listPublicDoctorsBySlug(prisma, 'general-physician');
    }

    return NextResponse.json({ doctors });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
