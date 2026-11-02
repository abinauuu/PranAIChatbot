import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { requireAdminBearer } from '@/lib/adminApiAuth';
import { rateLimit, clientKey } from '@/lib/rateLimit';

function doctorPublic(d) {
  return {
    id: d.id,
    username: d.username,
    name: d.name,
    type: d.type,
    active: d.active,
    specialtySlug: d.specialtySlug,
    hospital: d.hospital,
    location: d.location,
    experience: d.experience,
    specialization: d.specialization,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export async function GET(request) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const ip = clientKey(request);
  const limited = rateLimit(`admin-doctors-get:${ip}`, { windowMs: 60_000, max: 120 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const doctors = await prisma.doctor.findMany({ orderBy: { username: 'asc' } });
    return NextResponse.json(doctors.map(doctorPublic));
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(request) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const ip = clientKey(request);
  const limited = rateLimit(`admin-doctors-post:${ip}`, { windowMs: 60_000, max: 60 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const body = await request.json();
    const {
      username,
      password,
      name,
      type,
      specialtySlug,
      hospital,
      location,
      experience,
      specialization,
    } = body || {};

    if (!username || typeof username !== 'string' || !username.trim()) {
      return NextResponse.json({ error: 'username is required' }, { status: 400 });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'password must be at least 6 characters' }, { status: 400 });
    }
    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'name is required' }, { status: 400 });
    }
    if (!type || typeof type !== 'string' || !type.trim()) {
      return NextResponse.json({ error: 'type is required' }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const slug =
      typeof specialtySlug === 'string' && specialtySlug.trim()
        ? specialtySlug.trim().toLowerCase().replace(/\s+/g, '-')
        : null;
    const doctor = await prisma.doctor.create({
      data: {
        username: username.trim().toLowerCase(),
        passwordHash,
        name: name.trim(),
        type: type.trim(),
        active: true,
        specialtySlug: slug,
        hospital: typeof hospital === 'string' ? hospital.trim() || null : null,
        location: typeof location === 'string' ? location.trim() || null : null,
        experience: typeof experience === 'string' ? experience.trim() || null : null,
        specialization: typeof specialization === 'string' ? specialization.trim() || null : null,
      },
    });
    return NextResponse.json(doctorPublic(doctor), { status: 201 });
  } catch (e) {
    if (e.code === 'P2002') {
      return NextResponse.json({ error: 'username already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
