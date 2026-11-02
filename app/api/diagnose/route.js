import { NextResponse } from 'next/server';
import { Pinecone } from '@pinecone-database/pinecone';
import { Mistral } from '@mistralai/mistralai';
import { prisma } from '@/lib/prisma';
import { predictDoctorType } from '@/utils/predictDoctor';
import { listPublicDoctorsBySlug, resolveSafeSpecialtySlug } from '@/lib/patientDoctors';
import { fetchFromNeo4j } from '@/lib/rag/neo4jContext';
import { joinMatchTexts } from '@/lib/rag/pineconeText';
import { pineconeIndex } from '@/lib/rag/pineconeIndex';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { createEmergencyCase } from '@/lib/escalation/emergencyCases';
import { evaluatePostpartumEmergency } from '@/lib/triage/postpartumEmergency';
import {
  complianceApiHeaders,
  assertAllowedApiOrigin,
  parseJsonBody,
} from '@/lib/apiSecurity';

const apiKey = process.env.MISTRAL_API_KEY;
const client = apiKey ? new Mistral({ apiKey }) : null;
const pc = process.env.PINECONE_API_KEY ? new Pinecone({ apiKey: process.env.PINECONE_API_KEY }) : null;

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
    const limited = rateLimit(`diagnose:${ip}`, { windowMs: 60_000, max: 25 });
    if (!limited.ok) {
      return NextResponse.json(
        { error: 'Too many requests', retryAfter: limited.retryAfterSec },
        { status: 429, headers: { ...complianceApiHeaders, 'Retry-After': String(limited.retryAfterSec) } }
      );
    }

    const parsed = await parseJsonBody(req, 96 * 1024);
    if (parsed.error) return parsed.error;
    let { symptoms, language, patientContext, patientId, contact } = parsed.data;
    symptoms = String(symptoms || '').slice(0, 4000);

    let historyContext = '';
    if (patientContext) {
      if (patientContext.chronicConditions?.length) {
        historyContext += `\nPATIENT CHRONIC CONDITIONS: ${patientContext.chronicConditions.join(', ')}`;
      }
      if (patientContext.surgeries?.length) {
        historyContext += `\nPATIENT SURGERY HISTORY: ${patientContext.surgeries.map((s) => (typeof s === 'string' ? s : `${s.name} (${s.type})`)).join(', ')}`;
      }
      if (patientContext.surgeryContext) {
        historyContext += `\n\nCURRENT SURGERY RECOVERY CONTEXT:\n${patientContext.surgeryContext}\n\nINSTRUCTION: Post-op context — answer about pain, diet, movement carefully. Not a diagnosis.`;
      }
    }

    const EMERGENCY_REGEX =
      /(chest\s*pain|heart\s*attack|stroke|difficulty\s*breathing|severe\s*bleeding|unconscious|collapse|severe\s*chest\s*pressure|bleeding\s+after\s+(delivery|birth)|postpartum\s+hemorrhage|eclampsia)/i;
    const isEmergencyOverride = EMERGENCY_REGEX.test(symptoms || '');
    const postpartumRuleEmergency = evaluatePostpartumEmergency(symptoms || '').escalate;

    let embedding = [];
    try {
      const embeddingResult = await client.embeddings.create(
        { model: 'mistral-embed', inputs: [symptoms] },
        { timeout: 25_000 }
      );
      embedding = embeddingResult.data[0].embedding;
    } catch (e) {
      console.error('Mistral Embedding failed:', e);
    }

    let context = '';
    if (pc && embedding.length > 0) {
      try {
        const index = pineconeIndex(pc);
        const queryResponse = await index.query({
          vector: embedding,
          topK: 3,
          includeMetadata: true,
        });
        context = joinMatchTexts(queryResponse.matches);
      } catch (e) {
        console.warn('Pinecone query failed:', e);
      }
    }

    const graphBlock = await fetchFromNeo4j(symptoms || '');
    let localKb = '';
    try {
      const { retrieveLocalKnowledgeContext } = await import('@/lib/ai/localKnowledgeFallback');
      localKb = retrieveLocalKnowledgeContext(symptoms || '', 3);
    } catch {
      /* ignore */
    }
    const fullContext = [context, graphBlock, localKb ? `LOCAL KB:\n${localKb}` : '']
      .filter(Boolean)
      .join('\n\n---\n\n');

    const systemPrompt = `You are a professional medical triage assistant. This is NOT a diagnosis. For emergencies, user must seek immediate care.

Return valid JSON only.

1. If symptoms are VAGUE and you need more info:
{ "questions": ["Q1", "Q2", ...] }

2. If specific enough OR context supports it:
{
  "summary": "Concise probable picture; under 50 words; plain text; not definitive diagnosis.",
  "urgency": "routine" | "urgent" | "emergency",
  "specialist": "e.g. General Physician, Cardiologist",
  "detected_conditions": ["chronic conditions user states they have"]
}

VECTOR + GRAPH CONTEXT:
${fullContext || '(none)'}

${historyContext}

RULES: Single most likely line of reasoning; life-threatening → urgency emergency; always conservative.
`;

    const result = await client.chat.complete({
      model: 'mistral-large-latest',
      responseFormat: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Symptoms/Context: ${symptoms}. Language: ${language || 'en'}` },
      ],
    });

    const parsedContent = JSON.parse(result.choices[0].message.content);
    const mappedDoctorType = predictDoctorType(symptoms);
    const safeDoctorType = await resolveSafeSpecialtySlug(prisma, mappedDoctorType);
    const doctors = await listPublicDoctorsBySlug(prisma, safeDoctorType);

    const humanizeSlug = (slug) =>
      String(slug || 'general-physician')
        .split('-')
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');

    const specialistFromModel =
      typeof parsedContent.specialist === 'string' ? parsedContent.specialist.trim() : '';
    const specialistDisplay = specialistFromModel || humanizeSlug(safeDoctorType);

    const rawUrg = String(parsedContent.urgency || '').toLowerCase();
    const normalizedUrgency = ['routine', 'urgent', 'emergency'].includes(rawUrg) ? rawUrg : null;
    const finalUrgency =
      isEmergencyOverride || postpartumRuleEmergency ? 'emergency' : normalizedUrgency || 'routine';
    let emergencyCase = null;
    if (finalUrgency === 'emergency') {
      try {
        emergencyCase = await Promise.race([
          createEmergencyCase({
            patientId: patientId || null,
            symptoms,
            summary: parsedContent.summary || null,
            language,
            contact: contact || null,
            source: 'diagnose',
            severity: 'emergency',
          }),
          new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
      } catch (e) {
        console.warn('Emergency case create failed:', e);
        emergencyCase = null;
      }
    }

    return NextResponse.json(
      {
        summary:
          parsedContent.summary ||
          (Array.isArray(parsedContent.questions)?.length
            ? 'A few more details will help us recommend the right specialty and urgency.'
            : null),
        urgency: finalUrgency,
        specialist: isEmergencyOverride
          ? 'Cardiologist/Emergency'
          : postpartumRuleEmergency
            ? 'Obstetrics / Emergency'
            : specialistDisplay,
        doctorType: isEmergencyOverride
          ? 'cardiologist'
          : postpartumRuleEmergency
            ? 'gynecologist'
            : safeDoctorType,
        doctors,
        symptoms,
        detected_conditions: parsedContent.detected_conditions || [],
        questions: parsedContent.questions || null,
        emergencyCase: emergencyCase ? { id: emergencyCase.id, ticketId: emergencyCase.callCenter?.ticketId || null } : null,
      },
      { headers: complianceApiHeaders }
    );
  } catch (err) {
    console.error('Diagnosis error:', err);
    return NextResponse.json({ error: 'Diagnosis failed' }, { status: 500, headers: complianceApiHeaders });
  }
}
