import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { readDB, writeDB } from '@/lib/db';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { complianceApiHeaders } from '@/lib/apiSecurity';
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

function findChatIndex(chats, id) {
  return chats.findIndex((c) => c && (c.id === id || c._id === id));
}

export async function GET(request, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: complianceApiHeaders });
    }

    const ip = clientKey(request);
    const limited = rateLimit(`chats-get-one:${ip}`, { windowMs: 60_000, max: 120 });
    if (!limited.ok) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: complianceApiHeaders });
    }

    const { id } = await params;
    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Invalid id' }, { status: 400, headers: complianceApiHeaders });
    }

    const chats = await ensureChatsArray();
    const idx = findChatIndex(chats, id);
    if (idx < 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404, headers: complianceApiHeaders });
    }

    const chat = chats[idx];
    const uid = String(session.user.id);
    if (String(chat.patientId) !== uid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: complianceApiHeaders });
    }

    return NextResponse.json(chat, { headers: complianceApiHeaders });
  } catch (error) {
    const msg = process.env.NODE_ENV === 'production' ? 'Server error' : error.message;
    return NextResponse.json({ error: msg }, { status: 500, headers: complianceApiHeaders });
  }
}

export async function PATCH(request, { params }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: complianceApiHeaders });
    }

    const ip = clientKey(request);
    const limited = rateLimit(`chats-patch:${ip}`, { windowMs: 60_000, max: 40 });
    if (!limited.ok) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: complianceApiHeaders });
    }

    const { id } = await params;
    if (!id || typeof id !== 'string') {
      return NextResponse.json({ error: 'Invalid id' }, { status: 400, headers: complianceApiHeaders });
    }

    const body = await request.json();
    const {
      symptoms,
      doctorType,
      messages,
      localMessages,
      documents,
      threadId: rawThreadId,
    } = body;

    const chats = await ensureChatsArray();
    const idx = findChatIndex(chats, id);
    if (idx < 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404, headers: complianceApiHeaders });
    }

    const chat = chats[idx];
    const uid = String(session.user.id);
    if (String(chat.patientId) !== uid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: complianceApiHeaders });
    }

    const msgs = messages ?? localMessages;
    if (msgs !== undefined && !Array.isArray(msgs)) {
      return NextResponse.json({ error: 'messages must be an array' }, { status: 400, headers: complianceApiHeaders });
    }

    const normalizedThread = rawThreadId != null ? normalizeThreadId(String(rawThreadId)) : undefined;

    const updated = {
      ...chat,
      ...(symptoms != null && typeof symptoms === 'string' ? { symptoms } : {}),
      ...(doctorType != null && typeof doctorType === 'string' ? { doctorType } : {}),
      ...(Array.isArray(msgs) ? { messages: msgs } : {}),
      ...(documents !== undefined ? { documents: Array.isArray(documents) ? documents : chat.documents } : {}),
      ...(normalizedThread !== null && normalizedThread !== undefined ? { threadId: normalizedThread } : {}),
      updatedAt: new Date().toISOString(),
    };

    chats[idx] = updated;
    await writeDB(DB_FILE, chats);

    return NextResponse.json(updated, { headers: complianceApiHeaders });
  } catch (error) {
    const msg = process.env.NODE_ENV === 'production' ? 'Server error' : error.message;
    return NextResponse.json({ error: msg }, { status: 500, headers: complianceApiHeaders });
  }
}
