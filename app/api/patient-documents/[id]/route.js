import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { canAccessPatient } from '@/lib/apiAuth';
import { decryptBuffer } from '@/lib/documentCrypto';
import { readPatientDocumentsMeta } from '@/lib/patientDocumentStore';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const meta = readPatientDocumentsMeta().find((m) => m.id === id);
    if (!meta) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const access = await canAccessPatient(meta.patientId);
    if (!access.ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const filePath = path.join(process.cwd(), 'data', 'uploads', meta.patientId, `${id}.enc`);
    if (!fs.existsSync(filePath)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const dec = decryptBuffer(fs.readFileSync(filePath));
    return new NextResponse(dec, {
      headers: {
        'Content-Type': meta.mime || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${encodeURIComponent(meta.fileName)}"`,
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Download failed' }, { status: 500 });
  }
}
