import { NextResponse } from 'next/server';
import { Mistral } from '@mistralai/mistralai';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { MEDBOT_STRUCTURED_SYMPTOM_NOTE } from '@/lib/ai/disclaimers';

/**
 * POST { text: string } — short structured extraction for analytics / routing (authenticated).
 */
export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
  if (!text) {
    return NextResponse.json({ error: 'text required' }, { status: 400 });
  }

  const apiKey = process.env.MISTRAL_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: 'Mistral not configured' }, { status: 503 });
  }

  const client = new Mistral({ apiKey });
  const sys = `You extract structure only. Reply JSON only:
{"chiefComplaint": string|null, "redFlags": string[], "suggestedClinicalIntent": string|null}
redFlags: short tokens e.g. chest_pain, stroke_signs, postpartum_bleed
suggestedClinicalIntent: snake_case label or null
${MEDBOT_STRUCTURED_SYMPTOM_NOTE}`;

  try {
    const res = await client.chat.complete({
      model: 'mistral-small-latest',
      temperature: 0.1,
      responseFormat: { type: 'json_object' },
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: text },
      ],
    });
    const raw = res?.choices?.[0]?.message?.content;
    const parsed = JSON.parse(String(raw || '{}'));
    return NextResponse.json({
      ok: true,
      chiefComplaint: parsed.chiefComplaint ?? null,
      redFlags: Array.isArray(parsed.redFlags) ? parsed.redFlags : [],
      suggestedClinicalIntent: parsed.suggestedClinicalIntent ?? null,
      model: 'mistral-small-latest',
    });
  } catch (e) {
    return NextResponse.json({ error: e?.message || 'extraction_failed' }, { status: 500 });
  }
}
