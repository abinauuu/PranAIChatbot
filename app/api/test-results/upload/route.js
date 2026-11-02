import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { canAccessPatient } from '@/lib/apiAuth';
import { encryptBuffer, ensureUploads } from '@/lib/documentCrypto';
import { readDB, writeDB, generateId } from '@/lib/db';

const TEST_RESULTS_FILE = 'test_results.json';
const MAX_BYTES = 12 * 1024 * 1024;
const ALLOWED = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

async function ensureArray() {
  let r = await readDB(TEST_RESULTS_FILE);
  if (!Array.isArray(r)) {
    r = [];
    await writeDB(TEST_RESULTS_FILE, r);
  }
  return r;
}

export async function POST(request) {
  try {
    if (!process.env.DOCUMENT_ENCRYPTION_KEY) {
      return NextResponse.json({ error: 'Document storage not configured' }, { status: 503 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const patientId = String(formData.get('patientId') || '').trim();
    const visitId = formData.get('visitId') ? String(formData.get('visitId')) : null;
    const type = formData.get('type') ? String(formData.get('type')) : null;

    if (!file || !patientId) {
      return NextResponse.json({ error: 'file and patientId required' }, { status: 400 });
    }

    const access = await canAccessPatient(patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const mime = file.type || '';
    if (!ALLOWED.has(mime)) {
      return NextResponse.json({ error: 'Only PDF and images allowed' }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.length > MAX_BYTES) {
      return NextResponse.json({ error: 'File too large' }, { status: 400 });
    }

    const resultId = generateId();
    const fileId = generateId();

    const dir = path.join(ensureUploads(), String(patientId), 'test-results');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const enc = encryptBuffer(buf);
    fs.writeFileSync(path.join(dir, `${fileId}.enc`), enc);

    const fileName = file.name || 'test-result';
    const fileUrl = `/api/test-results/file/${encodeURIComponent(fileId)}`;

    const results = await ensureArray();
    const newResult = {
      id: resultId,
      patientId,
      visitId,
      type,
      fileId,
      fileName,
      fileUrl,
      mime,
      uploadedBy: access.asDoctor ? { role: 'doctor', doctor: access.doctor?.name || 'Doctor' } : { role: 'patient' },
      date: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    results.push(newResult);
    await writeDB(TEST_RESULTS_FILE, results);

    return NextResponse.json(newResult, { status: 201 });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}

