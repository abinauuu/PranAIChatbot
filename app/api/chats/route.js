import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { readDB, writeDB, generateId } from '@/lib/db';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { getVerifiedDoctor } from '@/lib/doctorCookie';
import { complianceApiHeaders } from '@/lib/apiSecurity';
import { logComplianceEvent } from '@/lib/auditLog';
import { normalizeThreadId } from '@/lib/chatWorkflowState';

const DB_FILE = 'chats.json';

async function ensureChatsArray() {
  let chats = await readDB(DB_FILE);
  if (!Array.isArray(chats)) {
    chats = [];
    await writeDB(DB_FILE, chats);
  }
  return chats;
}

export async function GET(request) {
  try {
    const session = await getServerSession(authOptions);
    const doctor = await getVerifiedDoctor();
    if (!session?.user?.id && !doctor) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: complianceApiHeaders });
    }

    const ip = clientKey(request);
    const limited = rateLimit(`chats-get:${ip}`, { windowMs: 60_000, max: 60 });
    if (!limited.ok) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: complianceApiHeaders });
    }

    const { searchParams } = new URL(request.url);
    const patientId = searchParams.get('patientId');
    const limit = Math.max(1, Math.min(200, Number(searchParams.get('limit') || 50)));
    const offset = Math.max(0, Number(searchParams.get('offset') || 0));

    let chats = await ensureChatsArray();

    if (patientId) {
      if (doctor) {
        chats = chats.filter((c) => c.patientId === patientId);
      } else {
        const uid = String(session.user.id);
        if (uid !== patientId) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: complianceApiHeaders });
        }
        chats = chats.filter((c) => c.patientId === patientId);
      }
    } else {
      if (doctor) {
        return NextResponse.json({ error: 'patientId required' }, { status: 400, headers: complianceApiHeaders });
      }
      chats = chats.filter((c) => c.patientId === String(session.user.id));
    }

    chats.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return NextResponse.json(chats.slice(offset, offset + limit), { headers: complianceApiHeaders });
  } catch (error) {
    const msg = process.env.NODE_ENV === 'production' ? 'Server error' : error.message;
    return NextResponse.json({ error: msg }, { status: 500, headers: complianceApiHeaders });
  }
}

export async function POST(request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: complianceApiHeaders });
    }

    const ip = clientKey(request);
    const limited = rateLimit(`chats-post:${ip}`, { windowMs: 60_000, max: 40 });
    if (!limited.ok) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: complianceApiHeaders });
    }

    const body = await request.json();
    const {
      patientId,
      patientName,
      symptoms,
      doctorType,
      messages,
      documents,
      localMessages,
      threadId: rawThreadId,
    } = body;

    if (!symptoms) {
      return NextResponse.json({ error: 'Symptoms are required' }, { status: 400, headers: complianceApiHeaders });
    }

    const uid = String(session.user.id);
    if (patientId && String(patientId) !== uid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: complianceApiHeaders });
    }

    const chats = await ensureChatsArray();
    const msgs = messages ?? localMessages ?? [];
    const normalizedThread =
      rawThreadId != null ? normalizeThreadId(String(rawThreadId)) : null;

    const newChat = {
      id: generateId(),
      patientId: patientId || uid,
      patientName: patientName || session.user.name || 'Anonymous',
      symptoms,
      doctorType: doctorType || 'General',
      messages: msgs,
      documents: documents || [],
      createdAt: new Date().toISOString(),
      ...(normalizedThread ? { threadId: normalizedThread } : {}),
    };

    chats.push(newChat);
    await writeDB(DB_FILE, chats);

    logComplianceEvent({
      category: 'api',
      action: 'chat_saved',
      subjectType: 'user',
      subjectId: uid,
      meta: { chatId: newChat.id, patientId: newChat.patientId },
    });

    return NextResponse.json(newChat, { status: 201, headers: complianceApiHeaders });
  } catch (error) {
    const msg = process.env.NODE_ENV === 'production' ? 'Server error' : error.message;
    return NextResponse.json({ error: msg }, { status: 500, headers: complianceApiHeaders });
  }
}
