function cfg() {
  return {
    url: process.env.CALLCENTER_WEBHOOK_URL || '',
    apiKey: process.env.CALLCENTER_API_KEY || '',
  };
}

function timeoutMs() {
  const n = parseInt(process.env.CALLCENTER_HTTP_TIMEOUT_MS ?? '8000', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 8000, 2000), 60000);
}

function retryMax() {
  const n = parseInt(process.env.CALLCENTER_HTTP_RETRIES ?? '1', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 1, 0), 3);
}

function backoffMs(attempt) {
  return Math.min(400 * 2 ** attempt, 4000) + Math.floor(Math.random() * 200);
}

async function postOnce(url, apiKey, payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs());
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const text = await res.text().catch(() => '');
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!res.ok) {
      return { ok: false, status: res.status, body: json || text || res.statusText };
    }
    const ticketId = json?.ticketId || json?.id || null;
    return { ok: true, ticketId, raw: json || text, status: res.status };
  } catch (e) {
    const name = e?.name;
    return {
      ok: false,
      status: 0,
      body: name === 'AbortError' ? 'timeout' : e?.message || 'fetch_failed',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function createCallCenterTicket(payload) {
  const { url, apiKey } = cfg();
  if (!url) {
    return { ok: false, skipped: true, reason: 'CALLCENTER_WEBHOOK_URL_not_set' };
  }

  const max = retryMax();
  let last = { ok: false, status: 0, body: null };
  for (let i = 0; i <= max; i++) {
    last = await postOnce(url, apiKey, payload);
    if (last.ok) {
      const ticketId = last.ticketId || null;
      return { ok: true, ticketId, raw: last.raw };
    }
    const st = last.status;
    const retry = st === 429 || (st >= 500 && st < 600) || st === 0;
    if (!retry || i >= max) break;
    await new Promise((r) => setTimeout(r, backoffMs(i)));
  }

  return {
    ok: false,
    status: last.status,
    body: last.body,
  };
}
