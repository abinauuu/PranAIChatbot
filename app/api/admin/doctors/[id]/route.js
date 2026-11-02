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

export async function PATCH(request, { params }) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const ip = clientKey(request);
  const limited = rateLimit(`admin-doctors-patch:${ip}`, { windowMs: 60_000, max: 60 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  }

  try {
    const existing = await prisma.doctor.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Doctor not found' }, { status: 404 });
    }

    const body = await request.json();
    const {
      name,
      type,
      active,
      password,
      specialtySlug,
      hospital,
      location,
      experience,
      specialization,
    } = body || {};

    const data = {};
    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return NextResponse.json({ error: 'name must be a non-empty string' }, { status: 400 });
      }
      data.name = name.trim();
    }
    if (type !== undefined) {
      if (typeof type !== 'string' || !type.trim()) {
        return NextResponse.json({ error: 'type must be a non-empty string' }, { status: 400 });
      }
      data.type = type.trim();
    }
    if (active !== undefined) {
      if (typeof active !== 'boolean') {
        return NextResponse.json({ error: 'active must be boolean' }, { status: 400 });
      }
      data.active = active;
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 6) {
        return NextResponse.json({ error: 'password must be at least 6 characters' }, { status: 400 });
      }
      data.passwordHash = await bcrypt.hash(password, 10);
    }
    if (specialtySlug !== undefined) {
      if (specialtySlug === null || specialtySlug === '') {
        data.specialtySlug = null;
      } else if (typeof specialtySlug === 'string') {
        data.specialtySlug = specialtySlug.trim().toLowerCase().replace(/\s+/g, '-') || null;
      } else {
        return NextResponse.json({ error: 'specialtySlug must be string or null' }, { status: 400 });
      }
    }
    if (hospital !== undefined) {
      if (hospital !== null && typeof hospital !== 'string') {
        return NextResponse.json({ error: 'hospital must be string or null' }, { status: 400 });
      }
      data.hospital = hospital === null ? null : String(hospital).trim() || null;
    }
    if (location !== undefined) {
      if (location !== null && typeof location !== 'string') {
        return NextResponse.json({ error: 'location must be string or null' }, { status: 400 });
      }
      data.location = location === null ? null : String(location).trim() || null;
    }
    if (experience !== undefined) {
      if (experience !== null && typeof experience !== 'string') {
        return NextResponse.json({ error: 'experience must be string or null' }, { status: 400 });
      }
      data.experience = experience === null ? null : String(experience).trim() || null;
    }
    if (specialization !== undefined) {
      if (specialization !== null && typeof specialization !== 'string') {
        return NextResponse.json({ error: 'specialization must be string or null' }, { status: 400 });
      }
      data.specialization = specialization === null ? null : String(specialization).trim() || null;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    const doctor = await prisma.doctor.update({
      where: { id },
      data,
    });
    return NextResponse.json(doctorPublic(doctor));
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const ip = clientKey(request);
  const limited = rateLimit(`admin-doctors-del:${ip}`, { windowMs: 60_000, max: 40 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  }

  try {
    const existing = await prisma.doctor.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Doctor not found' }, { status: 404 });
    }

    const doctor = await prisma.doctor.update({
      where: { id },
      data: { active: false },
    });
    return NextResponse.json(doctorPublic(doctor));
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
