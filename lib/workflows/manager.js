/**
 * WorkflowManager — routes triage chat through clinical workflows using Mistral (JSON routing).
 * Sub-workflows only adjust the system prompt; final reply is streamed by /api/chat.
 */

import { triageWorkflow } from './triage.js';
import { schedulingWorkflow } from './scheduling.js';
import { assessmentWorkflow } from './assessment.js';
import { onboardingWorkflow } from './onboarding.js';
import { careWorkflow } from './care.js';
import { BOOKING_URGENCY_LEVELS } from '../bookingUrgency.js';
import {
  CLINICAL_INTENTS,
  getIntentDefinition,
  mergeRouterClinicalIntent,
} from './intents.js';

const WORKFLOWS = {
  TRIAGE: triageWorkflow,
  SCHEDULING: schedulingWorkflow,
  ASSESSMENT: assessmentWorkflow,
  ONBOARDING: onboardingWorkflow,
  CARE: careWorkflow,
};

function workflowRouterModel() {
  return (process.env.MEDBOT_WORKFLOW_ROUTER_MODEL || 'mistral-small-latest').trim() || 'mistral-small-latest';
}

function sanitizeWorkflowRouterData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out = { ...data };
  const raw = String(out.suggestedUrgency ?? '')
    .toLowerCase()
    .trim();
  if (BOOKING_URGENCY_LEVELS.includes(raw)) {
    out.suggestedUrgency = raw;
  } else {
    delete out.suggestedUrgency;
  }
  return out;
}

function parseWorkflowStateJson(text) {
  try {
    const clean = String(text || '')
      .replace(/```json|```/g, '')
      .trim();
    const parsed = JSON.parse(clean);
    const cw = parsed?.currentWorkflow;
    const validKeys = new Set([...Object.keys(WORKFLOWS), 'GENERAL']);
    const dataRaw =
      parsed?.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data)
        ? parsed.data
        : {};
    const sanitized = sanitizeWorkflowRouterData(dataRaw);
    const data = mergeRouterClinicalIntent(parsed, sanitized);
    return {
      currentWorkflow: validKeys.has(cw) ? cw : 'GENERAL',
      step: typeof parsed?.step === 'string' ? parsed.step : '',
      data,
    };
  } catch {
    return {
      currentWorkflow: 'GENERAL',
      step: '',
      data: mergeRouterClinicalIntent({ currentWorkflow: 'GENERAL', step: '' }, {}),
    };
  }
}

export class WorkflowManager {
  /**
   * @param {import('@mistralai/mistralai').Mistral} mistralClient
   */
  constructor(mistralClient) {
    this.mistralClient = mistralClient;
  }

  /**
   * @param {Array<{ role: string, content: string }>} messages
   * @param {{ currentWorkflow?: string, step?: string, data?: object }} persisted
   */
  async determineState(messages, persisted) {
    const recentHistory = messages
      .slice(-8)
      .map((m) => `${m.role}: ${m.content}`)
      .join('\n');

    const prior = {
      currentWorkflow: persisted?.currentWorkflow || 'GENERAL',
      step: persisted?.step || '',
      data: persisted?.data || {},
    };

    const intentList = CLINICAL_INTENTS.join('|');
    const systemPrompt = `You are a clinical conversation router. Output JSON only.

Available workflows:
- TRIAGE: chest pain, emergencies, severe symptoms, stroke signs, heavy bleeding, postpartum emergency.
- SCHEDULING: booking appointments, vaccinations, specialist consults.
- ASSESSMENT: mental health screening (PHQ-9, GAD-7), structured symptom questionnaires.
- ONBOARDING: new patient registration, consent to process health data.
- CARE: chronic disease, post-op recovery, medications, cancer care coordination, pre-op questions.
- GENERAL: small talk, vague health questions, or unclear intent.

Clinical intents (pick the single best match; use snake_case id exactly):
${intentList}

Persisted state from earlier in this thread (may be stale if the user changed topic):
${JSON.stringify(prior)}

Recent messages:
${recentHistory}

Rules:
- If the user clearly switched topic, pick the new workflow.
- If continuing the same clinical thread, keep the same workflow and refine "step".
- Set "clinicalIntent" to one of the ids above. If unclear, omit it (server will infer from workflow + step).
- Optional "intentStepIndex": non-negative integer for structured multi-step flows (max 500).
- Optional in "data": "suggestedUrgency" = one of routine | urgent | emergency when the latest user message clearly implies timing (e.g. chest pain / severe breathlessness → emergency; needs care within 24–48h → urgent; otherwise routine or omit if unclear). Omit the key if unsure.
- Return ONLY valid JSON (no markdown):
{"currentWorkflow":"TRIAGE|SCHEDULING|ASSESSMENT|ONBOARDING|CARE|GENERAL","step":"short label","clinicalIntent":"optional_one_of_list_above","intentStepIndex":0,"data":{}}`;

    try {
      const res = await this.mistralClient.chat.complete(
        {
          model: workflowRouterModel(),
          temperature: 0.1,
          responseFormat: { type: 'json_object' },
          messages: [{ role: 'user', content: systemPrompt }],
        },
        { timeout: 20_000 }
      );
      const raw = res?.choices?.[0]?.message?.content;
      return parseWorkflowStateJson(raw);
    } catch (error) {
      console.error('Workflow determineState failed:', error);
      return {
        currentWorkflow: prior.currentWorkflow || 'GENERAL',
        step: prior.step || '',
        data: prior.data || {},
      };
    }
  }

  /**
   * @param {Array<{ role: string, content: string }>} messages
   * @param {string} context RAG context
   * @param {string} language full language name (e.g. English)
   * @param {{ currentWorkflow?: string, step?: string, data?: object }} persisted
   * @param {{ forceTriageWorkflow?: boolean }} [options]
   * @returns {Promise<{ type: string, messages: Array, state: object }>}
   */
  async processMessage(messages, context, language, persisted, options = {}) {
    let state = await this.determineState(messages, persisted);
    if (options.forceTriageWorkflow) {
      state = { ...state, currentWorkflow: 'TRIAGE' };
    }

    const intentId = state.data?.clinicalIntent;
    const intentDef = getIntentDefinition(intentId);
    const intentBlock = intentDef
      ? `\n=== CLINICAL_INTENT (internal — do not quote these tokens to the user; use for tone and safety) ===\n${intentDef.label} [audit:${intentDef.auditTag}]\n`
      : '';

    if (state.currentWorkflow && WORKFLOWS[state.currentWorkflow]) {
      const richContext = `${intentBlock}${context}`;
      return {
        ...(await WORKFLOWS[state.currentWorkflow].execute(
          null,
          messages,
          state,
          richContext,
          language
        )),
        state,
      };
    }

    return {
      ...(await this.generalChat(messages, `${intentBlock}${context}`, language)),
      state,
    };
  }

  async generalChat(messages, context, language) {
    const systemPrompt = `You are a clinical intake assistant (not a doctor). **Do not diagnose** or name conditions/medications. Goal: **short replies**, **one clarifying question at a time**, then suggest a **doctor type** and **Book appointment** when appropriate.

CONTEXT:
${context}

- Emergency symptoms → urgent emergency care; brief.
- Otherwise → **one** focused question per turn. **No** cause lists, differentials, OTC/drug names, or remedies.
- When context is enough → doctor type in plain words + **Book appointment** below.

Reply only in "${language}".`;

    return {
      type: 'chat',
      messages: [{ role: 'system', content: systemPrompt }, ...messages],
    };
  }
}
