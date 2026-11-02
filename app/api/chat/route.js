import { randomUUID } from 'crypto';
import { getServerSession } from 'next-auth';
import { streamText, convertToModelMessages } from 'ai';
import { mistral } from '@ai-sdk/mistral';
import { Pinecone } from '@pinecone-database/pinecone';
import { Mistral } from '@mistralai/mistralai';
import { fetchFromNeo4j } from '@/lib/rag/neo4jContext';
import { joinMatchTexts } from '@/lib/rag/pineconeText';
import { pineconeIndex } from '@/lib/rag/pineconeIndex';
import { rateLimit, clientKey } from '@/lib/rateLimit';
import { resolveLanguageNameForChat } from '@/lib/languageResolve';
import { WorkflowManager } from '@/lib/workflows/manager';
import {
  loadWorkflowState,
  saveWorkflowState,
  normalizeThreadId,
} from '@/lib/chatWorkflowState';
import {
  apiSecurityHeaders,
  assertAllowedApiOrigin,
  parseJsonBody,
  sanitizeChatUiMessages,
  sanitizePatientContext,
} from '@/lib/apiSecurity';
import { auditFingerprint, logComplianceEvent } from '@/lib/auditLog';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { truncateRagContext } from '@/lib/rag/contextBudget';
import { strictestUrgency } from '@/lib/bookingUrgency';
import { runBookingToolLoop } from '@/lib/workflows/bookingAgentLoop';
import { runClinicalToolLoop } from '@/lib/workflows/clinicalAgentLoop';
import { userMessageImpliesSchedulingIntent } from '@/lib/chat/schedulingIntent';
import { MEDBOT_CHAT_DISCLAIMER } from '@/lib/ai/disclaimers';
import { chiefComplaintImpliesImmediateEmergency } from '@/lib/triage/emergencyChiefComplaint';

const pc = process.env.PINECONE_API_KEY
  ? new Pinecone({ apiKey: process.env.PINECONE_API_KEY })
  : null;
const mistralClient = process.env.MISTRAL_API_KEY ? new Mistral({ apiKey: process.env.MISTRAL_API_KEY }) : null;

const DISCLAIMER = MEDBOT_CHAT_DISCLAIMER;

function textFromUIMessage(m) {
  if (!m?.parts?.length) return '';
  return m.parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim();
}

/** Flatten UI messages to { role, content } for workflow routing (last turns). */
function uiMessagesToCoreMessages(uiMessages) {
  const out = [];
  for (const m of uiMessages) {
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    const content = textFromUIMessage(m).trim();
    if (!content) continue;
    out.push({ role: m.role, content });
  }
  return out;
}

const TRIAGE_STREAM_RULES = `
You are a **symptom intake** helper (not a clinician). Goal: learn enough with **short back-and-forth**, then suggest **seeing the right kind of doctor** and the **Book appointment** control — **never** to diagnose or treat.

Tone: warm, like texting — not a form.

Hard rules (must follow):
- **Do not** name diseases, conditions, syndromes, or "common possibilities" (no "could be X / Y / Z").
- **Do not** name **any** medications, OTC drugs, doses, inhalers, antihistamines, or home remedies.
- **No** bullet lists of causes, **no** mini-lectures, **no** differentials.
- **Single-question rule:** Your entire reply must contain **at most one question mark**. Never pack several questions into one message; **no** numbered lists of questions (no "1." "2." "3." interview blocks in one turn).
- **Do** ask **one** clear follow-up question per turn about the symptom (e.g. character, triggers, fever, breathing, pain, what changed) until you have enough context to suggest care.
- **At most 2 short sentences.** While still gathering symptom detail: both brief, **last must be that single question**. When enough context exists to suggest care: **exactly two complete sentences** — (1) weave in the doctor **type** in natural language (e.g. "Starting with a primary care clinician is a good next step") — **never** reply with only a label like "primary care"; (2) tell them to use the **Book appointment** button below. Emergencies: one urgent sentence only (no question). Never use condition or drug names.
- If a **turn-constraint** paragraph appears below, follow it exactly. **Do not** quote, summarize, or repeat any of its headings or wording to the user.
- **Never** start your reply with internal routing labels, stage names, or all-caps headings from this prompt. Your visible message must read like a normal supportive chat — no meta labels.

Emergency: one urgent line + emergency care; no booking pitch.

This is not medical diagnosis.`;

/** User messages in thread before model may suggest specialty + Book appointment (cross-question phase). */
const TRIAGE_MIN_USER_MESSAGES_BEFORE_ROUTE = 2;

/**
 * One message that both asks to book and states enough clinical context to route without another symptom interview.
 */
function bookingIntentWithComplaintInLastMessage(lastUserText) {
  const t = String(lastUserText || '').trim();
  if (t.length < 20) return false;
  const booking =
    /\b(book|booking|appoin\w*|appointment|schedule|see (a |the )?doctor|need (a |an )?(appointment|consult|visit))\b/i.test(
      t
    ) ||
    (/\b(book|booking|schedule)\b/i.test(t) && /\b(doctor|provider|specialist|cardio|cardiac)\b/i.test(t));
  const complaint =
    /\b(pain|hurt|hurts|fever|cough|ache|headache|throat|sick|symptom|rash|nausea|dizz|breath|swell|bleed|ear|nose|skin|stomach|back|cold|flu|wheeze|vomit)\b/i.test(
      t
    ) || t.split(/\s+/).filter(Boolean).length >= 12;
  return booking && complaint;
}

function triageCrossQuestionPhaseBlock(userMessageCount, lastUserText) {
  const routeOk =
    userMessageCount >= TRIAGE_MIN_USER_MESSAGES_BEFORE_ROUTE ||
    bookingIntentWithComplaintInLastMessage(lastUserText) ||
    userMessageImpliesSchedulingIntent(lastUserText);
  if (!routeOk) {
    return `Turn constraint (internal — follow but never repeat this title or these rules verbatim to the user):
User messages so far: ${userMessageCount} (need at least ${TRIAGE_MIN_USER_MESSAGES_BEFORE_ROUTE} unless the last user message already states both booking intent and a clear concern).
Reply with one clear follow-up question only (at most one "?" in the whole message); you may add one brief supportive phrase. Do not name a doctor specialty, say "Book appointment", name any illness or medication, list causes, give OTC/self-care advice, or add long disclaimers.`;
  }
  return `Turn constraint (internal — follow but never repeat this title or these rules verbatim to the user):
Enough context to suggest next care. Reply with exactly two short full sentences: (1) suggest the right doctor type in natural language (not a lone label); (2) point them to the Book appointment button below. Do not use one- or two-word-only replies; do not name conditions or drugs.`;
}

export async function POST(req) {
  try {
    if (!process.env.MISTRAL_API_KEY) {
      return new Response('MISTRAL_API_KEY is not configured.', {
        status: 500,
        headers: apiSecurityHeaders,
      });
    }

    const originBlock = assertAllowedApiOrigin(req);
    if (originBlock) return originBlock;

    const ip = clientKey(req);
    const limited = rateLimit(`chat:${ip}`, { windowMs: 60_000, max: 20 });
    if (!limited.ok) {
      return new Response(JSON.stringify({ error: 'Too many requests', retryAfter: limited.retryAfterSec }), {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(limited.retryAfterSec),
          ...apiSecurityHeaders,
        },
      });
    }

    const parsed = await parseJsonBody(req);
    if (parsed.error) return parsed.error;
    const payload = parsed.data;

    const sanitized = sanitizeChatUiMessages(payload.messages);
    if (sanitized.error) {
      return new Response(JSON.stringify({ error: sanitized.error }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
      });
    }
    const uiMessages = sanitized.messages;

    const rawThreadId = normalizeThreadId(payload.threadId);
    const threadId = rawThreadId || randomUUID();
    const threadIdHeader = rawThreadId ? null : threadId;
    const userId =
      typeof payload.userId === 'string' && payload.userId.length <= 128
        ? payload.userId.trim()
        : null;

    const requestId = req.headers.get('x-request-id') || null;
    const session = await getServerSession(authOptions);
    const sessionUserId = session?.user?.id != null ? String(session.user.id) : null;
    if (sessionUserId && userId && sessionUserId !== userId) {
      logComplianceEvent({
        category: 'security',
        action: 'chat_user_id_mismatch',
        subjectType: 'user',
        subjectId: sessionUserId,
        requestId,
        meta: { threadFp: auditFingerprint(threadId) },
      });
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
      });
    }

    logComplianceEvent({
      category: 'ai',
      action: 'chat_request',
      subjectType: 'user',
      subjectId: sessionUserId,
      requestId,
      meta: {
        mode: payload.chatMode === 'triage' ? 'triage' : 'casual',
        threadFp: auditFingerprint(threadId),
        authenticated: Boolean(sessionUserId),
      },
    });

    const responseLanguage = resolveLanguageNameForChat(payload);
    const patientContext = sanitizePatientContext(payload.patientContext);
    const chatMode = payload.chatMode === 'triage' ? 'triage' : 'casual';

    const lastUserUi = [...uiMessages].reverse().find((m) => m.role === 'user');
    const queryText = (lastUserUi ? textFromUIMessage(lastUserUi) : '').slice(0, 8000);

    let vectorContext = '';
    let graphContext = '';

    // Pinecone + Neo4j: used for both modes. In triage they only appear in INTERNAL ROUTING HINTS
    // (triageContextBlock + WorkflowManager); TRIAGE_STREAM_RULES forbid quoting them to the user.
    if (pc && mistralClient && queryText) {
      try {
        const embeddingResult = await mistralClient.embeddings.create(
          { model: 'mistral-embed', inputs: [queryText] },
          { timeout: 25_000 }
        );
        const embedding = embeddingResult.data[0].embedding;
        const index = pineconeIndex(pc);
        const topK = Math.min(5, Math.max(3, parseInt(process.env.MEDBOT_RAG_TOP_K || '3', 10) || 3));
        const queryResponse = await index.query({
          vector: embedding,
          topK,
          includeMetadata: true,
        });
        const texts = joinMatchTexts(queryResponse.matches);
        if (texts) vectorContext = 'VECTOR DATABASE CONTEXT (Semantic Matches):\n' + texts;
      } catch (e) {
        console.warn('Pinecone query failed:', e);
      }
    }

    graphContext = queryText ? await fetchFromNeo4j(queryText) : '';

    let localKbContext = '';
    if (queryText) {
      try {
        const { retrieveLocalKnowledgeContext } = await import('@/lib/ai/localKnowledgeFallback');
        localKbContext = retrieveLocalKnowledgeContext(queryText, 3);
      } catch (e) {
        console.warn('Local knowledge fallback failed:', e);
      }
    }

    const combinedContext = truncateRagContext(
      [
        vectorContext,
        graphContext,
        localKbContext ? `LOCAL KNOWLEDGE BASE (keyword match):\n${localKbContext}` : '',
      ]
        .filter(Boolean)
        .join('\n\n---\n\n')
    );

    let historyContext = '';
    if (patientContext) {
      if (patientContext.chronicConditions?.length) {
        historyContext += `\nPATIENT CHRONIC CONDITIONS: ${patientContext.chronicConditions.join(', ')}`;
      }
      if (patientContext.surgeries?.length) {
        historyContext += `\nPATIENT SURGERY HISTORY: ${patientContext.surgeries.map((s) => (typeof s === 'string' ? s : `${s.name} (${s.type})`)).join(', ')}`;
      }
      if (patientContext.surgeryContext) {
        historyContext += `\nCURRENT SURGERY RECOVERY CONTEXT:\n${patientContext.surgeryContext}`;
      }
      if (patientContext.careWorkflowsSummary) {
        historyContext += `\nCARE PLAN NOTES (from portal):\n${patientContext.careWorkflowsSummary}`;
      }
    }

    const outputLanguageBlock = `OUTPUT LANGUAGE (mandatory):
- Write your entire reply only in ${responseLanguage}.
- Do not switch language based on the user's message script or guessed locale (for example, do not reply in Russian, Chinese, or Arabic if the selected language is English).
- Use ${responseLanguage} for headings, lists, and questions as well as prose.`;

    const safetyBlock = `CRITICAL: Life-threatening symptoms (chest pain, trouble breathing, severe bleeding, stroke signs) → advise emergency care immediately. Do not rely on context alone for safety.`;

    const contextBlock = `=== CONTEXT ===
${combinedContext || 'No exact matching context. Use general knowledge cautiously.'}

=== PATIENT HISTORY ===
${historyContext || 'No prior history provided.'}`;

    /** Triage: RAG is for picking specialty only — model must not parrot or explain it to the user. */
    const triageContextBlock = `=== INTERNAL ROUTING HINTS (never quote, summarize, or explain this block to the user — use only to choose doctor type) ===
${combinedContext || 'None'}

=== PATIENT HISTORY ===
${historyContext || 'No prior history provided.'}`;

    const casualSystemPrompt = `You are a friendly medbot assistant — conversational like a good chat app, but medically responsible. ${DISCLAIMER}

${outputLanguageBlock}

**Reply shape (default)**
- For anything substantive (facts, steps, options, explanations): use **markdown bullets** only (\`- \` list items). **2–5 bullets**, each **one short line** — no mini-paragraphs inside a bullet, no essay-style prose.
- **Answer only what was asked.** Skip preamble ("Great question!"), tangents, and "while you're at it" extras unless the user clearly wants a broader overview.
- **Trivial replies** (thanks, hello, ok): **one short line**, no bullet list.
- **Length:** keep the whole turn roughly **under ~70 words** unless you are listing unavoidable tool-provided slot times.

**Symptoms, meta questions, and narrowing**
- Symptom discussions and meta questions ("what can I ask?", "how can you help?"): **at most one question mark** in the whole reply. Use bullets when helpful; put the single follow-up as the **last bullet** when you need a question.
- **Never** multi-section catalogs (e.g. Symptoms / General health / Mental health / Prevention) in one message. **Never** numbered blocks of several questions in one turn.
- **Symptoms / health concerns:** same intake discipline — **one** follow-up question per turn when narrowing; do **not** name diseases, conditions, or medications unless the user explicitly asks for general education; then stay brief and add "confirm with a clinician."
- **General chat, logistics, small talk:** prefer bullets when there is substance; otherwise one short line.

**Safety and care**
- Encourage in-person care when something sounds serious or uncertain. You may mention **Book appointment** in the UI when booking fits.

${safetyBlock}

${contextBlock}

When you share substantive health information, fold a light "not a substitute for professional care" reminder into **one bullet or one short line** — no separate disclaimer section. If you ask anything that turn, keep **at most one question** in the whole message.`;

    function userContentToString(content) {
      if (typeof content === 'string') return content;
      if (!Array.isArray(content)) return '';
      return content
        .filter((p) => p && p.type === 'text' && typeof p.text === 'string')
        .map((p) => p.text)
        .join('\n');
    }

    if (chatMode === 'triage' && mistralClient) {
      const coreMessages = uiMessagesToCoreMessages(uiMessages);
      if (coreMessages.length === 0) {
        return new Response(JSON.stringify({ error: 'messages required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
        });
      }

      const wantsSchedulingToolsTriage =
        payload.schedulingAgent === true || userMessageImpliesSchedulingIntent(queryText);
      const emergencyChief = chiefComplaintImpliesImmediateEmergency(queryText);

      if (wantsSchedulingToolsTriage && sessionUserId && !emergencyChief) {
        const { assistantText, trace } = await runBookingToolLoop({
          mistralClient,
          messages: coreMessages,
          patientId: sessionUserId,
          language: responseLanguage,
        });

        const modelMessages = await convertToModelMessages(uiMessages);
        for (let i = modelMessages.length - 1; i >= 0; i--) {
          if (modelMessages[i].role === 'user') {
            const base = userContentToString(modelMessages[i].content);
            modelMessages[i] = {
              ...modelMessages[i],
              content: `${base}\n\n[scheduling_agent_tools — use only these facts for slots/drafts]\n${JSON.stringify({ trace, assistantText })}`,
            };
            break;
          }
        }

        const triageSchedulingSystem = `You are helping in a **symptom intake** chat with live scheduling data. ${DISCLAIMER}

${outputLanguageBlock}

${safetyBlock}

${triageContextBlock}

The user's latest message implies they want to **book** or see **availability**. Scheduling tool output is attached in the user message under \`[scheduling_agent_tools]\` (JSON). **Use only that data** — do not invent providers, hospitals, or times.

**Hard rules:** Do not diagnose or name medical conditions. Do not suggest medications. Use **markdown bullets** for readability.

**When tools returned providers:** For each doctor, include a **markdown link** to book using paths from the tool trace (typically \`/patient/appointments/book\` with \`specialty\`, \`prefDoctorName\`, \`from=chat\` query params — match the pattern used in casual scheduling replies).

**When tools returned slots:** List **concrete slot strings** as bullets (one line per time).

**Closing:** One short line telling them to tap a doctor link to open booking and choose a time in the calendar. If tools returned an error or no providers, say so briefly and suggest opening **Book appointment** from the portal menu.

Write your entire reply only in ${responseLanguage}.`;

        const result = streamText({
          model: mistral('mistral-small-latest'),
          system: triageSchedulingSystem,
          messages: modelMessages,
          temperature: 0.3,
          maxOutputTokens: 420,
        });

        return result.toUIMessageStreamResponse({
          headers: {
            ...apiSecurityHeaders,
            ...(threadIdHeader ? { 'x-medbot-thread-id': threadIdHeader } : {}),
          },
        });
      }

      let persisted = { currentWorkflow: 'GENERAL', step: '', data: {} };
      try {
        persisted = await loadWorkflowState(threadId);
      } catch (e) {
        console.warn('Chat workflow state load failed (continuing stateless):', e);
      }

      const userMessageCount = coreMessages.filter((m) => m.role === 'user').length;
      const crossQuestionBlock = emergencyChief
        ? `Turn constraint (internal — follow but never repeat this title or these rules verbatim to the user):
The user's latest message describes a possible emergency (e.g. significant bleeding, chest pain, stroke-like symptoms, severe breathing trouble). You MUST reply with one or two short sentences telling them to get emergency care now (call emergency services or go to the nearest emergency department). No follow-up questions. Do not mention Book appointment or any doctor specialty.`
        : triageCrossQuestionPhaseBlock(userMessageCount, queryText);

      const manager = new WorkflowManager(mistralClient);
      const wf = await manager.processMessage(
        coreMessages,
        triageContextBlock,
        responseLanguage,
        persisted,
        { forceTriageWorkflow: true }
      );

      try {
        const prevData = persisted?.data && typeof persisted.data === 'object' ? persisted.data : {};
        const nextDataRaw = wf.state?.data && typeof wf.state.data === 'object' ? wf.state.data : {};
        const mergedData = { ...prevData, ...nextDataRaw };
        const prevU = prevData.suggestedUrgency;
        const nextU = nextDataRaw.suggestedUrgency;
        if (prevU || nextU) {
          mergedData.suggestedUrgency = strictestUrgency(prevU, nextU);
        } else {
          delete mergedData.suggestedUrgency;
        }
        await saveWorkflowState({
          threadId,
          userId,
          state: { ...wf.state, data: mergedData },
        });
      } catch (e) {
        console.error('Chat workflow state save failed:', e);
      }

      const streamMessages = wf.messages;
      const firstSystemIdx = streamMessages.findIndex((m) => m.role === 'system');
      let systemPromptTriage;
      let streamCore;
      if (firstSystemIdx >= 0) {
        systemPromptTriage = streamMessages[firstSystemIdx].content;
        streamCore = streamMessages.filter((_, i) => i !== firstSystemIdx);
      } else {
        systemPromptTriage = `You are an expert Virtual Triage assistant. ${DISCLAIMER}\n\n${outputLanguageBlock}\n\n${safetyBlock}\n\n${triageContextBlock}`;
        streamCore = streamMessages;
      }

      const result = streamText({
        model: mistral('mistral-small-latest'),
        system: `${systemPromptTriage}\n\n${TRIAGE_STREAM_RULES}\n\n${crossQuestionBlock}\n\nOUTPUT LANGUAGE (mandatory): Write your entire reply only in ${responseLanguage}.`,
        messages: streamCore,
        temperature: 0.3,
        maxOutputTokens: 120,
      });

      return result.toUIMessageStreamResponse({
        headers: {
          ...apiSecurityHeaders,
          ...(threadIdHeader ? { 'x-medbot-thread-id': threadIdHeader } : {}),
        },
      });
    }

    const wantsSchedulingTools =
      payload.schedulingAgent === true ||
      userMessageImpliesSchedulingIntent(queryText);

    const wantsClinicalTools =
      sessionUserId &&
      (payload.clinicalCareAgent === true ||
        /\b(vitals?|blood pressure|bp\b|glucose|sugar|a1c|hba1c|weight trend|my readings|my numbers|heart rate)\b/i.test(
          queryText
        ));

    if (chatMode !== 'triage' && wantsClinicalTools && mistralClient) {
      const coreForClinical = uiMessagesToCoreMessages(uiMessages);
      if (coreForClinical.length === 0) {
        return new Response(JSON.stringify({ error: 'messages required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
        });
      }

      logComplianceEvent({
        category: 'ai',
        action: 'chat_clinical_tools',
        subjectType: 'user',
        subjectId: sessionUserId,
        requestId,
        meta: { threadFp: auditFingerprint(threadId) },
      });

      const { assistantText, trace } = await runClinicalToolLoop({
        mistralClient,
        messages: coreForClinical,
        patientId: sessionUserId,
        language: responseLanguage,
      });

      const modelMessages = await convertToModelMessages(uiMessages);
      for (let i = modelMessages.length - 1; i >= 0; i--) {
        if (modelMessages[i].role === 'user') {
          const base = userContentToString(modelMessages[i].content);
          modelMessages[i] = {
            ...modelMessages[i],
            content: `${base}\n\n[clinical_tools — use only these facts for vitals]\n${JSON.stringify({ trace, assistantText })}`,
          };
          break;
        }
      }

      const result = streamText({
        model: mistral('mistral-small-latest'),
        system: `${casualSystemPrompt}\n\nYou have access to read-only vitals tool output in the latest user message. Do not invent readings. Present facts as **short markdown bullets**. If the tool says not authenticated, ask them to sign in.`,
        messages: modelMessages,
        temperature: 0.3,
        maxOutputTokens: 280,
      });

      return result.toUIMessageStreamResponse({
        headers: {
          ...apiSecurityHeaders,
          ...(threadIdHeader ? { 'x-medbot-thread-id': threadIdHeader } : {}),
        },
      });
    }

    if (chatMode !== 'triage' && wantsSchedulingTools && mistralClient) {
      const coreForTools = uiMessagesToCoreMessages(uiMessages);
      if (coreForTools.length === 0) {
        return new Response(JSON.stringify({ error: 'messages required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
        });
      }

      const { assistantText, trace } = await runBookingToolLoop({
        mistralClient,
        messages: coreForTools,
        patientId: sessionUserId,
        language: responseLanguage,
      });

      const modelMessages = await convertToModelMessages(uiMessages);
      for (let i = modelMessages.length - 1; i >= 0; i--) {
        if (modelMessages[i].role === 'user') {
          const base = userContentToString(modelMessages[i].content);
          modelMessages[i] = {
            ...modelMessages[i],
            content: `${base}\n\n[scheduling_agent_tools — use only these facts for slots/drafts]\n${JSON.stringify({ trace, assistantText })}`,
          };
          break;
        }
      }

      const result = streamText({
        model: mistral('mistral-small-latest'),
        system: `${casualSystemPrompt}\n\nYou have access to live scheduling tool output in the latest user message ([scheduling_agent_tools]). Do not invent providers, hospitals, or slot times. Summarize facts only. When search_providers returned doctors, include **markdown links** to /patient/appointments/book with specialty and prefDoctorName as in the tool instructions. For slots from list_available_slots, use **tight markdown bullets** (one line per time). Add at most one short next-step line. This is scheduling only — not clinical diagnosis.`,
        messages: modelMessages,
        temperature: 0.3,
        maxOutputTokens: 400,
      });

      return result.toUIMessageStreamResponse({
        headers: {
          ...apiSecurityHeaders,
          ...(threadIdHeader ? { 'x-medbot-thread-id': threadIdHeader } : {}),
        },
      });
    }

    const modelMessages = await convertToModelMessages(uiMessages);

    const result = streamText({
      model: mistral('mistral-small-latest'),
      system: casualSystemPrompt,
      messages: modelMessages,
      temperature: 0.3,
      maxOutputTokens: 180,
    });

    return result.toUIMessageStreamResponse({
      headers: {
        ...apiSecurityHeaders,
        ...(threadIdHeader ? { 'x-medbot-thread-id': threadIdHeader } : {}),
      },
    });
  } catch (error) {
    console.error('Error in chat route:', error);
    const safe =
      process.env.NODE_ENV === 'production' ? 'Internal Server Error' : error?.message || 'Error';
    return new Response(JSON.stringify({ error: safe }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...apiSecurityHeaders },
    });
  }
}
