import { promises as fs } from 'fs';
import path from 'path';

/**
 * JSON file persistence under data/db — fine for demos and low traffic.
 * For multi-instance production: move appointments/reminders/handoffs to PostgreSQL (Prisma)
 * or another transactional store; keep encryption keys out of this layer.
 */
const DB_DIR = path.join(process.cwd(), 'data', 'db');

/** Files that must always be JSON arrays when missing (not {}). */
const ARRAY_FILES = new Set(['chats.json', 'booking_drafts.json', 'mood_check_ins.json']);

async function ensureDbDir() {
  try {
    await fs.access(DB_DIR);
  } catch {
    await fs.mkdir(DB_DIR, { recursive: true });
  }
}

export async function readDB(filename) {
  await ensureDbDir();
  const filePath = path.join(DB_DIR, filename);
  if (process.env.DEBUG_DB === '1') console.log('DB Path:', filePath);

  try {
    const data = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      const empty = ARRAY_FILES.has(filename) ? [] : {};
      try {
        await writeDB(filename, empty);
      } catch (writeErr) {
        // Serverless / read-only images cannot create `data/db`; return empty without persisting.
        const c = writeErr?.code;
        if (c === 'EROFS' || c === 'EPERM' || c === 'EACCES' || c === 'ENOTSUP') {
          return empty;
        }
        throw writeErr;
      }
      return empty;
    }
    throw error;
  }
}

export async function writeDB(filename, data) {
  await ensureDbDir();
  const filePath = path.join(DB_DIR, filename);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
}

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}
