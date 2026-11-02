import { NextResponse } from 'next/server';
import { guardWritePatient, guardReadPatientData } from '@/lib/patientRouteAuth';
import {
  storeEncryptedPatientDocument,
  readPatientDocumentsMeta,
  PATIENT_DOC_ALLOWED_MIME,
} from '@/lib/patientDocumentStore';

export async function POST(request) {
  try {
    if (!process.env.DOCUMENT_ENCRYPTION_KEY) {
      return NextResponse.json({ error: 'Document storage not configured' }, { status: 503 });
    }
    const formData = await request.formData();
    const file = formData.get('file');
    const patientId = formData.get('patientId');
    const documentCategory = String(formData.get('documentCategory') || 'general').trim() || 'general';
    if (!file || !patientId) {
      return NextResponse.json({ error: 'file and patientId required' }, { status: 400 });
    }
    const gw = await guardWritePatient(String(patientId));
    if (gw.error) return gw.error;

    const type = file.type || '';
    if (!PATIENT_DOC_ALLOWED_MIME.has(type)) {
      return NextResponse.json({ error: 'Only PDF and images allowed' }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());

    try {
      const { id, fileName } = storeEncryptedPatientDocument({
        patientId: String(patientId),
        buffer: buf,
        mime: type,
        fileName: file.name || 'upload',
        documentCategory: documentCategory === 'lab' ? 'lab' : 'general',
      });
      return NextResponse.json({ id, fileName });
    } catch (e) {
      if (e?.code === 'NOT_CONFIGURED') {
        return NextResponse.json({ error: 'Document storage not configured' }, { status: 503 });
      }
      if (e?.code === 'TOO_LARGE') {
        return NextResponse.json({ error: 'File too large' }, { status: 400 });
      }
      throw e;
    }
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  const patientId = url.searchParams.get('patientId');
  if (!patientId) return NextResponse.json({ error: 'patientId required' }, { status: 400 });
  const g = await guardReadPatientData(patientId);
  if (g.error) return g.error;
  const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 100)));
  const offset = Math.max(0, Number(url.searchParams.get('offset') || 0));
  const category = String(url.searchParams.get('category') || '').trim().toLowerCase();
  const meta = readPatientDocumentsMeta()
    .filter((m) => m.patientId === patientId)
    .filter((m) => {
      if (category === 'lab') return m.documentCategory === 'lab';
      if (category === 'general') return m.documentCategory !== 'lab';
      return true;
    })
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return NextResponse.json(meta.slice(offset, offset + limit));
}
