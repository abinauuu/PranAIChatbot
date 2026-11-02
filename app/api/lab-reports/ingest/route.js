import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminBearer } from '@/lib/adminApiAuth';
import {
  storeEncryptedPatientDocument,
  PATIENT_DOC_ALLOWED_MIME,
} from '@/lib/patientDocumentStore';
import { dispatchPatientNotification } from '@/lib/notifications/outbound';

function authorize(request) {
  const labSecret = process.env.LAB_REPORT_INGEST_SECRET?.trim();
  const auth = request.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  const token = m?.[1]?.trim();
  if (labSecret && token === labSecret) {
    return null;
  }
  return requireAdminBearer(request);
}

/**
 * Trusted ingest of encrypted lab PDFs/images (EHR worker / interface engine).
 * multipart: file, patientId, notify? (true/false), fileName?
 * Auth: Bearer LAB_REPORT_INGEST_SECRET or ADMIN_API_KEY.
 */
export async function POST(request) {
  const denied = authorize(request);
  if (denied) return denied;

  if (!process.env.DOCUMENT_ENCRYPTION_KEY) {
    return NextResponse.json({ error: 'Document storage not configured' }, { status: 503 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const patientId = formData.get('patientId');
    const notifyRaw = formData.get('notify');
    const notify =
      notifyRaw === '1' ||
      notifyRaw === 'true' ||
      String(notifyRaw || '').toLowerCase() === 'true';

    if (!file || !patientId) {
      return NextResponse.json({ error: 'file and patientId required' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: String(patientId) },
      select: { id: true, email: true, mobile: true, preferences: true, name: true },
    });
    if (!user) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }

    const type = file.type || '';
    if (!PATIENT_DOC_ALLOWED_MIME.has(type)) {
      return NextResponse.json({ error: 'Only PDF and images allowed' }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const fnField = formData.get('fileName');
    const nameOverride =
      typeof fnField === 'string' && fnField.trim() ? fnField.trim() : file.name || 'lab-report';

    const { id, fileName } = storeEncryptedPatientDocument({
      patientId: String(patientId),
      buffer: buf,
      mime: type,
      fileName: nameOverride,
      documentCategory: 'lab',
    });

    let notificationResults = null;
    if (notify) {
      const text = `A new lab report is available in your portal (${fileName}). Log in to view or download it.`;
      notificationResults = await dispatchPatientNotification(
        {
          email: user.email,
          mobile: user.mobile,
          preferences: user.preferences || {},
        },
        {
          subject: 'New lab report available',
          text,
          forceChannels: { email: true, sms: true, whatsapp: false },
        }
      );
    }

    return NextResponse.json({
      ok: true,
      id,
      fileName,
      documentCategory: 'lab',
      ...(notificationResults ? { notificationResults } : {}),
    });
  } catch (e) {
    if (e?.code === 'TOO_LARGE') {
      return NextResponse.json({ error: 'File too large' }, { status: 400 });
    }
    console.error(e);
    return NextResponse.json({ error: e?.message || 'Ingest failed' }, { status: 500 });
  }
}
