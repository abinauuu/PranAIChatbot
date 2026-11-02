import { NextResponse } from 'next/server';
import { generateText } from 'ai';
import { mistral } from '@ai-sdk/mistral';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import {
  complianceApiHeaders,
  assertAllowedApiOrigin,
  parseJsonBody,
} from '@/lib/apiSecurity';

const OUTPUT_MAX_CHARS = 4000;
const MAX_TRANSCRIPT_MESSAGES = 150;
const MAX_MSG_CHARS = 4000;
const MAX_FORMATTED_CHARS = 55_000;

const SYSTEM = `You turn a patient–assistant chat into a short handoff note for booking a medical appointment.

Output rules:
- Plain text only (no JSON, no markdown # headings).
- First line must be exactly: Symptom summary (for your visit):
- Then one blank line, then the body.
- The body must be a compact structured note, not a play-by-play of questions and answers. Do not use lines like "Assistant asked:" or "Q: / A:".
- Use short labeled lines (lowercase label, colon, then the fact). Typical lines include, when known from the chat:
  - duration: (how long the main problem has been going on; include ranges the patient picked, e.g. 2–8 weeks)
  - symptoms: (main complaint in a few words)
  - more about symptoms: (details the patient gave—e.g. productive vs dry, blood in sputum, associated symptoms)
  - timing / onset: (when key symptoms started, if stated; you may add one extra short line for an urgent or new finding, e.g. eye bleeding started just now)
- Merge the patient's actual words into these lines; skip a line if that category was never discussed (do not write "not stated" for every empty field—only mention gaps if clinically important).
- Preserve important facts (location, severity, triggers, red flags, menu choices). Prioritize recent, clinically relevant information.
- Do not invent symptoms. If something critical was not answered, you may note it briefly once.
- Do not diagnose or prescribe. At most one short non-alarmist disclaimer if needed (e.g. ongoing severe bleeding → suggest emergency care).
- Stay under about 900 words; usually the body is only a handful of lines.`;

function normalizeTranscript(raw) {
  if (!Array.isArray(raw)) return [];
  const slice = raw.length > MAX_TRANSCRIPT_MESSAGES ? raw.slice(-MAX_TRANSCRIPT_MESSAGES) : raw;
  const out = [];
  for (const item of slice) {
    let role = item?.role;
    if (role !== 'user' && role !== 'assistant') {
      if (item?.sender === 'user') role = 'user';
      else if (item?.sender === 'bot' || item?.sender === 'assistant') role = 'assistant';
      else continue;
    }
    const text = String(item?.text || '')
      .slice(0, MAX_MSG_CHARS)
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    out.push({ role, text });
  }
  return out;
}

function formatTranscript(transcript) {
  const lines = [];
  for (const { role, text } of transcript) {
    lines.push(role === 'user' ? `Patient: ${text}` : `Assistant: ${text}`);
  }
  let s = lines.join('\n');
  if (s.length > MAX_FORMATTED_CHARS) {
    s = s.slice(-MAX_FORMATTED_CHARS);
  }
  return s;
}

export async function POST(req) {
  try {
    if (!process.env.MISTRAL_API_KEY) {
      return NextResponse.json(
        { error: 'MISTRAL_API_KEY is not configured.' },
        { status: 500, headers: complianceApiHeaders }
      );
    }

    const originBlock = assertAllowedApiOrigin(req);
    if (originBlock) return originBlock;

    const ip = clientKey(req);
    const limited = rateLimit(`booking-summary:${ip}`, { windowMs: 60_000, max: 20 });
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many requests', retryAfter: limited.retryAfterSec },
        {
          status: 429,
          headers: { ...complianceApiHeaders, 'Retry-After': String(limited.retryAfterSec) },
        }
      );
    }

    const parsed = await parseJsonBody(req, 256 * 1024);
    if (parsed.error) return parsed.error;

    const transcript = normalizeTranscript(parsed.data?.transcript);
    if (transcript.length === 0) {
      return NextResponse.json(
        { error: 'transcript required' },
        { status: 400, headers: complianceApiHeaders }
      );
    }

    const formatted = formatTranscript(transcript);
    if (formatted.length < 12) {
      return NextResponse.json(
        { error: 'transcript required' },
        { status: 400, headers: complianceApiHeaders }
      );
    }

    const { text } = await generateText({
      model: mistral('mistral-small-latest'),
      system: SYSTEM,
      prompt: `Conversation transcript:\n\n${formatted}\n\nWrite the summary now.`,
      temperature: 0.2,
      maxOutputTokens: 1400,
    });

    let summary = String(text || '').trim();
    if (!summary) {
      return NextResponse.json(
        { error: 'Summary generation failed' },
        { status: 502, headers: complianceApiHeaders }
      );
    }

    if (!/^Symptom summary \(for your visit\):/i.test(summary)) {
      summary = `Symptom summary (for your visit):\n\n${summary}`;
    }

    summary = summary.slice(0, OUTPUT_MAX_CHARS);

    return NextResponse.json({ summary }, { headers: complianceApiHeaders });
  } catch (err) {
    console.error('booking-conversation-summary:', err);
    return NextResponse.json(
      { error: 'Summary failed' },
      { status: 500, headers: complianceApiHeaders }
    );
  }
}
