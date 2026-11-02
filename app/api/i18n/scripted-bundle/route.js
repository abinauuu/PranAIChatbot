import { NextResponse } from 'next/server';
import { Mistral } from '@mistralai/mistralai';
import en from '@/locales/en/common.json';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import {
  complianceApiHeaders,
  assertAllowedApiOrigin,
  parseJsonBody,
} from '@/lib/apiSecurity';
import { mergeEnBase } from '@/lib/scriptedBundleMerge';
import {
  getCachedScriptedBundle,
  setCachedScriptedBundle,
} from '@/lib/scriptedBundleServerCache';

const mistralClient = process.env.MISTRAL_API_KEY
  ? new Mistral({ apiKey: process.env.MISTRAL_API_KEY })
  : null;

function parseJsonFromModel(raw) {
  const t = String(raw || '')
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  return JSON.parse(t);
}

export async function POST(req) {
  try {
    if (!mistralClient) {
      return NextResponse.json(
        { error: 'Scripted i18n not configured' },
        { status: 503, headers: complianceApiHeaders }
      );
    }

    const originBlock = assertAllowedApiOrigin(req);
    if (originBlock) return originBlock;

    const parsed = await parseJsonBody(req, 32 * 1024);
    if (parsed.error) return parsed.error;
    const body = parsed.data;
    const targetLangCode = String(body?.targetLangCode || '')
      .trim()
      .slice(0, 32);
    const targetLanguageName = String(body?.targetLanguageName || '')
      .trim()
      .slice(0, 120);

    if (!targetLangCode || targetLangCode === 'en') {
      return NextResponse.json(
        { error: 'targetLangCode required' },
        { status: 400, headers: complianceApiHeaders }
      );
    }

    const cached = getCachedScriptedBundle(targetLangCode);
    if (cached) {
      return NextResponse.json({ bundle: cached }, { headers: complianceApiHeaders });
    }

    const ip = clientKey(req);
    const limited = rateLimit(`i18n-scripted:${ip}`, { windowMs: 60_000, max: 20 });
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many requests', retryAfter: limited.retryAfterSec },
        {
          status: 429,
          headers: { 'Retry-After': String(limited.retryAfterSec), ...complianceApiHeaders },
        }
      );
    }

    const label = targetLanguageName || targetLangCode;
    const system = `You translate UI strings for a medical appointment chatbot. Output ONLY valid JSON (no markdown fences).

Rules:
- Input is one JSON object: keys are stable ids, values are English UI text.
- Output MUST be one JSON object with the EXACT same keys.
- Translate each value into ${label} (BCP-47 / code hint: ${targetLangCode}).
- Preserve these placeholders exactly as literal substrings wherever they appear in a value: {name}, {langName}, {surgeryType}. If a value has none of these, your translation must NOT introduce any of them.
- Do not add emojis or decorative symbols unless they were already in the English value.
- Preserve ** markdown around words if present.
- Keep clinical caution; do not add diagnosis or treatment advice.
- Do not add or remove keys.`;

    const completion = await mistralClient.chat.complete(
      {
        model: 'mistral-small-latest',
        responseFormat: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(en) },
        ],
        temperature: 0,
        max_tokens: 4096,
      },
      { timeout: 45_000 }
    );

    const raw = completion?.choices?.[0]?.message?.content;
    let translated;
    try {
      translated = parseJsonFromModel(raw);
    } catch {
      return NextResponse.json(
        { error: 'Model JSON parse failed' },
        { status: 500, headers: complianceApiHeaders }
      );
    }

    const bundle = mergeEnBase(translated, en);
    setCachedScriptedBundle(targetLangCode, bundle);
    return NextResponse.json({ bundle }, { headers: complianceApiHeaders });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: 'Scripted bundle failed' },
      { status: 500, headers: complianceApiHeaders }
    );
  }
}
