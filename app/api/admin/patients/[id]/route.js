import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { requireAdminBearer } from '@/lib/adminApiAuth';
import { rateLimit, clientKey } from '@/lib/rateLimit';

function userPublic(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    mobile: u.mobile,
    age: u.age,
    createdAt: u.createdAt,
  };
}

export async function PATCH(request, { params }) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const ip = clientKey(request);
  const limited = rateLimit(`admin-patients-patch:${ip}`, { windowMs: 60_000, max: 60 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  }

  try {
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const body = await request.json();
    const { name, email, age, mobile, password } = body || {};

    const data = {};
    if (name !== undefined) {
      data.name = typeof name === 'string' && name.trim() ? name.trim() : null;
    }
    if (email !== undefined) {
      data.email = typeof email === 'string' && email.trim() ? email.trim() : null;
    }
    if (age !== undefined) {
      data.age =
        typeof age === 'string' && age.trim()
          ? age.trim()
          : typeof age === 'number'
            ? String(age)
            : null;
    }
    if (mobile !== undefined) {
      if (typeof mobile !== 'string' || !mobile.trim()) {
        return NextResponse.json({ error: 'mobile must be a non-empty string' }, { status: 400 });
      }
      data.mobile = mobile.trim();
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 6) {
        return NextResponse.json({ error: 'password must be at least 6 characters' }, { status: 400 });
      }
      data.password = await bcrypt.hash(password, 10);
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    const user = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        age: true,
        createdAt: true,
      },
    });
    return NextResponse.json(userPublic(user));
  } catch (e) {
    if (e.code === 'P2002') {
      return NextResponse.json({ error: 'Unique constraint failed (mobile or email)' }, { status: 409 });
    }
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
