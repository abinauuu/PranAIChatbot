import { NextResponse } from 'next/server';
import { Mistral } from '@mistralai/mistralai';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import {
  complianceApiHeaders,
  assertAllowedApiOrigin,
  parseJsonBody,
} from '@/lib/apiSecurity';
import { chiefComplaintImpliesImmediateEmergency } from '@/lib/triage/emergencyChiefComplaint';

const apiKey = process.env.MISTRAL_API_KEY;
const client = apiKey ? new Mistral({ apiKey }) : null;

/** Max yes/no rounds answered before server forces completion. */
const MAX_ANSWERED = 8;

function normalizeUrgency(raw) {
  const u = String(raw || '').toLowerCase();
  return ['emergency', 'urgent', 'routine'].includes(u) ? u : 'urgent';
}

export async function POST(req) {
  try {
    if (!client) {
      return NextResponse.json(
        { error: 'MISTRAL_API_KEY is not configured.' },
        { status: 500, headers: complianceApiHeaders }
      );
    }

    const originBlock = assertAllowedApiOrigin(req);
    if (originBlock) return originBlock;

    const ip = clientKey(req);
    const limited = rateLimit(`triage-step:${ip}`, { windowMs: 60_000, max: 40 });
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many requests', retryAfter: limited.retryAfterSec },
        {
          status: 429,
          headers: { ...complianceApiHeaders, 'Retry-After': String(limited.retryAfterSec) },
        }
      );
    }

    const parsed = await parseJsonBody(req, 64 * 1024);
    if (parsed.error) return parsed.error;

    let { chiefComplaint, language, qaHistory, patientContext } = parsed.data;
    chiefComplaint = String(chiefComplaint || '').slice(0, 4000);
    qaHistory = Array.isArray(qaHistory) ? qaHistory : [];

    const sanitizedHistory = qaHistory
      .filter((x) => x && typeof x.question === 'string')
      .map((x) => ({
        question: String(x.question).slice(0, 800),
        answerYes: Boolean(x.answerYes),
      }))
      .slice(0, MAX_ANSWERED);

    if (sanitizedHistory.length >= MAX_ANSWERED) {
      return NextResponse.json(
        { phase: 'done', urgency: 'emergency' },
        { headers: complianceApiHeaders }
      );
    }

    if (chiefComplaintImpliesImmediateEmergency(chiefComplaint)) {
      return NextResponse.json(
        { phase: 'done', urgency: 'emergency' },
        { headers: complianceApiHeaders }
      );
    }

    let historyContext = '';
    if (patientContext && typeof patientContext === 'object') {
      if (patientContext.chronicConditions?.length) {
        historyContext += `\nChronic conditions: ${patientContext.chronicConditions.join(', ')}`;
      }
      if (patientContext.surgeries?.length) {
        historyContext += `\nSurgery history: ${patientContext.surgeries.map((s) => (typeof s === 'string' ? s : `${s.name} (${s.type})`)).join(', ')}`;
      }
    }

    const historyText = sanitizedHistory
      .map(
        (qa, i) =>
          `Q${i + 1}: ${qa.question}\nAnswer: ${qa.answerYes ? 'Yes' : 'No'}`
      )
      .join('\n');

    const systemPrompt = `You are a medical triage assistant. You do NOT diagnose. You only decide the next yes/no screening question or that enough is known to stop.

The chief complaint may be ANY location or type of pain (head, abdomen, back, tooth, joint, injury, etc.) or related symptoms — adapt questions to that complaint.

Return ONLY valid JSON, one of:
1) { "phase": "ask", "question": "<one short question the user can answer Yes or No>" }
2) { "phase": "done", "urgency": "emergency" | "urgent" | "routine" }

Rules:
- phase "ask": exactly one clear yes/no question. No numbered lists. No diagnosis or condition names. Tailor the question to the body area and story so far (e.g. head injury vs stomach pain vs limb injury).
- phase "done": set urgency conservatively. emergency = possible life-threatening situation (e.g. cardiac features, severe breathlessness, stroke signs, thunderclap headache, rigid abdomen, major trauma, heavy bleeding, altered consciousness, suicidal intent). urgent = should be seen soon but not necessarily ED. routine = lower acuity when complaint and answers do not suggest high risk.
- Write the question in the user's language (match the language code provided).
- If chief complaint already implies emergency and no further detail is needed, use phase "done" with urgency "emergency".
- After many answers, prefer phase "done" — you will be told how many have been answered and the hard maximum.`;

    const userContent = `Chief complaint: ${chiefComplaint}
Language code: ${language || 'en'}
Answered so far: ${sanitizedHistory.length} (maximum ${MAX_ANSWERED} before you must use phase "done").
${historyContext ? `Patient context:${historyContext}` : ''}

Prior Q&A:
${historyText || '(none — ask the first screening question)'}`;

    const result = await client.chat.complete({
      model: 'mistral-large-latest',
      responseFormat: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
    });

    const raw = result.choices[0]?.message?.content;
    let parsedContent;
    try {
      parsedContent = JSON.parse(raw);
    } catch {
      return NextResponse.json(
        { phase: 'done', urgency: 'urgent' },
        { headers: complianceApiHeaders }
      );
    }

    const phase = String(parsedContent.phase || '').toLowerCase();
    const emergencyHint = chiefComplaintImpliesImmediateEmergency(chiefComplaint);

    if (phase === 'done') {
      let urgency = normalizeUrgency(parsedContent.urgency);
      if (emergencyHint) urgency = 'emergency';
      return NextResponse.json({ phase: 'done', urgency }, { headers: complianceApiHeaders });
    }

    if (phase === 'ask' && typeof parsedContent.question === 'string') {
      if (emergencyHint) {
        return NextResponse.json(
          { phase: 'done', urgency: 'emergency' },
          { headers: complianceApiHeaders }
        );
      }
      const question = String(parsedContent.question).trim().slice(0, 500);
      if (!question) {
        return NextResponse.json(
          { phase: 'done', urgency: emergencyHint ? 'emergency' : 'urgent' },
          { headers: complianceApiHeaders }
        );
      }
      return NextResponse.json({ phase: 'ask', question }, { headers: complianceApiHeaders });
    }

    return NextResponse.json(
      { phase: 'done', urgency: emergencyHint ? 'emergency' : 'urgent' },
      { headers: complianceApiHeaders }
    );
  } catch (err) {
    console.error('triage-step error:', err);
    return NextResponse.json(
      { error: 'Triage step failed' },
      { status: 500, headers: complianceApiHeaders }
    );
  }
}
