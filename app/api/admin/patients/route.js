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

export async function GET(request) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const ip = clientKey(request);
  const limited = rateLimit(`admin-patients-get:${ip}`, { windowMs: 60_000, max: 120 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const mobile = searchParams.get('mobile')?.trim();
    const limit = Math.max(1, Math.min(100, Number(searchParams.get('limit') || 50)));
    const offset = Math.max(0, Number(searchParams.get('offset') || 0));

    const where = mobile
      ? { mobile: { contains: mobile, mode: 'insensitive' } }
      : {};

    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        select: {
          id: true,
          name: true,
          email: true,
          mobile: true,
          age: true,
          createdAt: true,
        },
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json({
      items: rows.map(userPublic),
      total,
      limit,
      offset,
    });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function POST(request) {
  const denied = requireAdminBearer(request);
  if (denied) return denied;

  const ip = clientKey(request);
  const limited = rateLimit(`admin-patients-post:${ip}`, { windowMs: 60_000, max: 60 });
  if (!limited.ok) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const body = await request.json();
    const { mobile, password, name, email, age } = body || {};

    if (!mobile || typeof mobile !== 'string' || !mobile.trim()) {
      return NextResponse.json({ error: 'mobile is required' }, { status: 400 });
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'password must be at least 6 characters' }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        mobile: mobile.trim(),
        password: passwordHash,
        name: typeof name === 'string' && name.trim() ? name.trim() : null,
        email: typeof email === 'string' && email.trim() ? email.trim() : null,
        age: typeof age === 'string' && age.trim() ? age.trim() : typeof age === 'number' ? String(age) : null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        age: true,
        createdAt: true,
      },
    });
    return NextResponse.json(userPublic(user), { status: 201 });
  } catch (e) {
    if (e.code === 'P2002') {
      const target = e.meta?.target;
      const field = Array.isArray(target) ? target.join(', ') : 'field';
      return NextResponse.json({ error: `Unique constraint failed: ${field}` }, { status: 409 });
    }
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
