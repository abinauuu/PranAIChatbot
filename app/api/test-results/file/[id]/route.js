import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { readDB } from '@/lib/db';
import { canAccessPatient } from '@/lib/apiAuth';
import { decryptBuffer, ensureUploads } from '@/lib/documentCrypto';

const TEST_RESULTS_FILE = 'test_results.json';

export async function GET(req, { params }) {
  try {
    const id = params?.id;
    const fileId = String(id || '').trim();
    if (!fileId) {
      return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
    }

    const results = await readDB(TEST_RESULTS_FILE);
    const row = Array.isArray(results) ? results.find((r) => r?.fileId === fileId) : null;
    if (!row?.patientId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const access = await canAccessPatient(row.patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const filePath = path.join(ensureUploads(), String(row.patientId), 'test-results', `${fileId}.enc`);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Missing file' }, { status: 404 });
    }

    const dec = decryptBuffer(fs.readFileSync(filePath));
    const mime = row.mime || 'application/octet-stream';
    const fileName = row.fileName || 'test-result';

    return new NextResponse(dec, {
      headers: {
        'Content-Type': mime,
        'Content-Disposition': `attachment; filename="${String(fileName).replace(/"/g, '')}"`,
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Download failed' }, { status: 500 });
  }
}

