/**
 * Allowlisted embed sources for recovery plan videos (patient-facing).
 * Returns a safe iframe src or null.
 */

function normalizeHost(hostname) {
  return String(hostname || '')
    .toLowerCase()
    .replace(/^www\./, '');
}

/**
 * @param {string} raw
 * @returns {string | null}
 */
export function recoveryVideoToEmbedSrc(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }

  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;

  const host = normalizeHost(u.hostname);

  if (host === 'youtu.be') {
    const id = u.pathname.replace(/^\//, '').split('/')[0];
    if (!id || !/^[\w-]{6,}$/.test(id)) return null;
    return `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com') {
    if (u.pathname.startsWith('/embed/')) {
      return `https://www.youtube.com${u.pathname}${u.search || ''}`;
    }
    const v = u.searchParams.get('v');
    if (v && /^[\w-]{6,}$/.test(v)) {
      return `https://www.youtube.com/embed/${encodeURIComponent(v)}`;
    }
    return null;
  }

  if (host === 'player.vimeo.com') {
    if (!/^\/video\/\d+/.test(u.pathname)) return null;
    return `https://player.vimeo.com${u.pathname}`;
  }

  return null;
}

/**
 * @param {unknown} list
 * @returns {{ title: string, embedSrc: string }[]}
 */
export function normalizeRecoveryVideos(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((v) => {
      const title = typeof v?.title === 'string' && v.title.trim() ? v.title.trim() : 'Exercise video';
      const embedSrc = recoveryVideoToEmbedSrc(v?.url);
      if (!embedSrc) return null;
      return { title, embedSrc };
    })
    .filter(Boolean);
}
