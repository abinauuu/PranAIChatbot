import fs from 'fs';
import path from 'path';
import { encryptBuffer, ensureUploads } from '@/lib/documentCrypto';
import { generateId } from '@/lib/db';

const META_FILE = 'patient_documents_meta.json';

export const PATIENT_DOC_MAX_BYTES = 8 * 1024 * 1024;
export const PATIENT_DOC_ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function metaPath() {
  return path.join(process.cwd(), 'data', 'db', META_FILE);
}

export function readPatientDocumentsMeta() {
  try {
    const j = JSON.parse(fs.readFileSync(metaPath(), 'utf8'));
    return Array.isArray(j) ? j : [];
  } catch {
    return [];
  }
}

export function writePatientDocumentsMeta(m) {
  fs.writeFileSync(metaPath(), JSON.stringify(m, null, 2));
}

/**
 * @param {{ patientId: string, buffer: Buffer, mime: string, fileName: string, documentCategory: 'general'|'lab' }} opts
 * @returns {{ id: string, fileName: string }}
 */
export function storeEncryptedPatientDocument(opts) {
  if (!process.env.DOCUMENT_ENCRYPTION_KEY) {
    const err = new Error('Document storage not configured');
    err.code = 'NOT_CONFIGURED';
    throw err;
  }
  const { patientId, buffer, mime, fileName, documentCategory } = opts;
  if (!PATIENT_DOC_ALLOWED_MIME.has(mime)) {
    const err = new Error('Unsupported file type');
    err.code = 'BAD_TYPE';
    throw err;
  }
  if (buffer.length > PATIENT_DOC_MAX_BYTES) {
    const err = new Error('File too large');
    err.code = 'TOO_LARGE';
    throw err;
  }

  const id = generateId();
  const dir = path.join(ensureUploads(), String(patientId));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const enc = encryptBuffer(buffer);
  fs.writeFileSync(path.join(dir, `${id}.enc`), enc);

  const cat = documentCategory === 'lab' ? 'lab' : 'general';
  const meta = readPatientDocumentsMeta();
  meta.push({
    id,
    patientId: String(patientId),
    fileName: fileName || 'upload',
    mime,
    documentCategory: cat,
    acknowledgedAt: null,
    createdAt: new Date().toISOString(),
  });
  writePatientDocumentsMeta(meta);

  return { id, fileName: fileName || 'upload', documentCategory: cat };
}
