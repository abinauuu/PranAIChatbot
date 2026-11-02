import { CLINICAL_TOOL_DECLARATIONS } from '@/lib/workflows/clinicalTools';
import { executeClinicalTool } from '@/lib/workflows/clinicalToolExecutor';

function routerModel() {
  return (process.env.MEDBOT_CLINICAL_TOOL_MODEL || 'mistral-small-latest').trim() || 'mistral-small-latest';
}

function toMistralTools() {
  return CLINICAL_TOOL_DECLARATIONS.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

const MAX_STEPS = 4;

/**
 * @param {{ mistralClient: import('@mistralai/mistralai').Mistral, messages: Array<{role: string, content?: string}>, patientId?: string|null, language?: string }} opts
 */
export async function runClinicalToolLoop({ mistralClient, messages, patientId, language = 'English' }) {
  const tools = toMistralTools();
  const trace = [];
  const model = routerModel();
  const systemPreamble = {
    role: 'system',
    content: `You are a clinical support assistant with read-only tools. Use fetch_latest_vitals when the user asks about their stored vitals, trends, or numbers.
Rules:
- Call the tool at most once unless the user changes the question materially.
- Never invent vitals; only summarize tool output.
- Reply in ${language}.
- Keep answers short; remind them these are self-reported portal readings, not a diagnosis.`,
  };

  let convo = [
    systemPreamble,
    ...messages.filter((m) => m.role === 'user' || m.role === 'assistant'),
  ];

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await mistralClient.chat.complete(
      {
        model,
        messages: convo,
        tools,
        toolChoice: 'auto',
        temperature: 0.2,
      },
      { timeout: 45_000 }
    );

    const choice = res?.choices?.[0]?.message;
    if (!choice) {
      trace.push({ name: '_error', args: {}, result: { error: 'empty_model_response' } });
      break;
    }

    const toolCalls = choice.toolCalls;
    if (toolCalls && toolCalls.length > 0) {
      convo.push({
        role: 'assistant',
        content: choice.content || '',
        toolCalls,
      });

      for (const tc of toolCalls) {
        const fn = tc?.function;
        const name = fn?.name;
        let args = {};
        try {
          args = fn?.arguments ? JSON.parse(fn.arguments) : {};
        } catch {
          args = {};
        }
        const result = await executeClinicalTool(name, args, { patientId });
        trace.push({ name, args, result });
        convo.push({
          role: 'tool',
          name,
          content: JSON.stringify(result),
          toolCallId: tc.id,
        });
      }
      continue;
    }

    return { assistantText: choice.content || '', trace };
  }

  return {
    assistantText: 'I could not load your vitals just now. Try again from **Health monitor** or ask in a new message.',
    trace,
  };
}
