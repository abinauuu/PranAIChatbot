import { BOOKING_TOOL_DECLARATIONS } from '@/lib/workflows/bookingTools';
import { executeBookingTool } from '@/lib/workflows/bookingToolExecutor';
import { buildPatientBookingPath } from '@/lib/bookingDeepLink';

function bookingToolModel() {
  return (process.env.MEDBOT_BOOKING_TOOL_MODEL || 'mistral-small-latest').trim() || 'mistral-small-latest';
}
const MAX_STEPS = 8;

function toMistralTools() {
  return BOOKING_TOOL_DECLARATIONS.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

/**
 * Non-streaming tool loop; caller streams a final reply to the client.
 * @param {{ mistralClient: import('@mistralai/mistralai').Mistral, messages: Array<{role: string, content?: string, toolCalls?: unknown, toolCallId?: string, name?: string}>, patientId?: string|null, language?: string }} opts
 * @returns {Promise<{ trace: Array<{ name: string, args: object, result: unknown }> }>}
 */
export async function runBookingToolLoop({ mistralClient, messages, patientId, language = 'English' }) {
  const tools = toMistralTools();
  const trace = [];
  const bookingLinkExample = buildPatientBookingPath({
    specialtySlug: 'cardiologist',
    prefDoctorName: 'Dr. Example',
    from: 'chat',
  });
  const systemPreamble = {
    role: 'system',
    content: `You are a scheduling assistant with tools. You are not diagnosing; help with finding providers and real appointment slots only.
Rules:
- Call search_providers when the user names a specialty and/or location (or you need providerId + hospitalId for EHR). Use list_available_slots only with real providerId from search_providers (EHR) and date YYYY-MM-DD.
- If search_providers returns needsDisambiguation, list the hospitals briefly and ask which one they mean (no invented IDs).
- Call create_appointment_draft only after the user agrees on a doctor name and a concrete slot string from list_available_slots.
- Never invent slot times or provider names; only use tool output.
- Reply in ${language}.
- After tools, give a short reply. For each actionable doctor, include a markdown link to book using this path shape (encode names in the URL): ${bookingLinkExample}
- Add one line that they can complete booking and payment in the app if required. For emergencies, tell them to seek urgent or emergency care and do not promise online booking.`,
  };

  /** @type {typeof messages} */
  let convo = [
    systemPreamble,
    ...messages.filter((m) => m.role === 'user' || m.role === 'assistant'),
  ];

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await mistralClient.chat.complete(
      {
        model: bookingToolModel(),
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
        const result = await executeBookingTool(name, args, { patientId });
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
    assistantText:
      'I hit a limit automating scheduling. Please open **Book appointment** in the app to choose a provider and time.',
    trace,
  };
}
