import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import fs from 'fs';
import path from 'path';

const ALGO = 'aes-256-gcm';
const KEY_LEN = 32;

function key() {
  const env = process.env.DOCUMENT_ENCRYPTION_KEY;
  if (!env || env.length < 16) return null;
  return scryptSync(env, 'patient-doc-salt', KEY_LEN);
}

export function encryptBuffer(buf) {
  const k = key();
  if (!k) throw new Error('DOCUMENT_ENCRYPTION_KEY not set');
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, k, iv);
  const enc = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]);
}

export function decryptBuffer(data) {
  const k = key();
  if (!k) throw new Error('DOCUMENT_ENCRYPTION_KEY not set');
  const iv = data.subarray(0, 12);
  const tag = data.subarray(12, 28);
  const enc = data.subarray(28);
  const decipher = createDecipheriv(ALGO, k, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]);
}

export function uploadsDir() {
  return path.join(process.cwd(), 'data', 'uploads');
}

export function ensureUploads() {
  const d = uploadsDir();
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  return d;
}
