import { NextResponse } from 'next/server';
import { Mistral } from '@mistralai/mistralai';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import {
  complianceApiHeaders,
  assertAllowedApiOrigin,
  parseJsonBody,
} from '@/lib/apiSecurity';

const mistralClient = process.env.MISTRAL_API_KEY
  ? new Mistral({ apiKey: process.env.MISTRAL_API_KEY })
  : null;

function normalizeLang(x) {
  const s = String(x || '').trim();
  return s && s.length <= 64 ? s : '';
}

export async function POST(req) {
  try {
    if (!mistralClient) {
      return NextResponse.json(
        { error: 'Translation not configured' },
        { status: 503, headers: complianceApiHeaders }
      );
    }

    const originBlock = assertAllowedApiOrigin(req);
    if (originBlock) return originBlock;

    const ip = clientKey(req);
    const limited = rateLimit(`translate:${ip}`, { windowMs: 60_000, max: 80 });
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many requests', retryAfter: limited.retryAfterSec },
        {
          status: 429,
          headers: { 'Retry-After': String(limited.retryAfterSec), ...complianceApiHeaders },
        }
      );
    }

    const parsed = await parseJsonBody(req, 64 * 1024);
    if (parsed.error) return parsed.error;
    const body = parsed.data;
    const text = typeof body?.text === 'string' ? body.text : '';
    const from = normalizeLang(body?.from);
    const to = normalizeLang(body?.to);

    if (!text.trim() || !to) {
      return NextResponse.json(
        { error: 'text and to required' },
        { status: 400, headers: complianceApiHeaders }
      );
    }

    const context = typeof body?.context === 'string' ? body.context.slice(0, 2000) : '';

    const system = `You are a translation engine.\n\nRules:\n- Translate ONLY. Do not add, remove, or change meaning.\n- Do not add medical advice.\n- Preserve names, numbers, dates, dosage units.\n- Preserve formatting (line breaks) as much as possible.\n- Output ONLY the translated text (no quotes, no preface).\n\nTarget language: ${to}${from ? `\nSource language (if helpful): ${from}` : ''}${
      context ? `\nContext: ${context}` : ''
    }`;

    const completion = await mistralClient.chat.complete({
      model: 'mistral-small-latest',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: text.slice(0, 8000) },
      ],
      temperature: 0,
      max_tokens: 700,
    });

    const translatedText = String(completion?.choices?.[0]?.message?.content || '').trim();
    if (!translatedText) {
      return NextResponse.json({ error: 'Translation failed' }, { status: 500, headers: complianceApiHeaders });
    }

    return NextResponse.json({ translatedText }, { headers: complianceApiHeaders });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: 'Translation failed' }, { status: 500, headers: complianceApiHeaders });
  }
}

