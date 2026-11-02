/**
 * Bounded retries for Twilio REST 429 / 5xx. Env: TWILIO_HTTP_RETRIES (0–5, default 2).
 */

function maxRetries() {
  const n = parseInt(process.env.TWILIO_HTTP_RETRIES ?? '2', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 2, 0), 5);
}

function backoffMs(attempt) {
  return Math.min(500 * 2 ** attempt, 4000) + Math.floor(Math.random() * 250);
}

/**
 * @param {() => Promise<{ ok: boolean, status?: number, error?: string, sid?: string }>} sendFn
 */
export async function twilioSendWithRetry(sendFn) {
  const cap = maxRetries();
  let last = { ok: false, error: 'no_attempt' };
  for (let i = 0; i <= cap; i++) {
    last = await sendFn();
    if (last.ok) return { ...last, attempts: i + 1 };
    const status = typeof last.status === 'number' ? last.status : 0;
    const retry = status === 429 || (status >= 500 && status < 600);
    if (!retry || i >= cap) return { ...last, attempts: i + 1 };
    await new Promise((r) => setTimeout(r, backoffMs(i)));
  }
  return { ...last, attempts: cap + 1 };
}
