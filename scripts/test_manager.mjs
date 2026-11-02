import { WorkflowManager } from '../lib/workflows/manager.js';
import { MockOpenAI } from '../lib/mock-ai.js';

const mockAi = new MockOpenAI();

/** Mimics @mistralai/mistralai chat.complete for routing tests. */
const mockMistral = {
  chat: {
    complete: async ({ messages }) => {
      const prompt = messages[0]?.content || '';
      const lines = prompt.split('\n');
      let lastUser = '';
      for (const line of lines) {
        const m = line.match(/^user:\s*(.*)$/i);
        if (m) lastUser = m[1] || '';
      }
      const json = mockAi.mockDetermineState(lastUser.toLowerCase());
      return { choices: [{ message: { content: json } }] };
    },
  },
};

async function test() {
  console.log('Starting WorkflowManager Tests...');
  const manager = new WorkflowManager(mockMistral);

  const testCases = [
    { input: 'I have severe chest pain', expected: 'TRIAGE' },
    { input: 'I need to book an appointment', expected: 'SCHEDULING' },
    { input: "I've been feeling really depressed lately", expected: 'ASSESSMENT' },
    { input: 'I am a new patient', expected: 'ONBOARDING' },
    { input: 'I need help managing my diabetes', expected: 'CARE' },
    { input: 'Hello there', expected: 'GENERAL' },
  ];

  for (const tcase of testCases) {
    const response = await manager.processMessage(
      [{ role: 'user', content: tcase.input }],
      'Mock Context',
      'English',
      {}
    );

    const systemMsg = response.messages?.find((m) => m.role === 'system')?.content ?? '';

    let detected = 'UNKNOWN';
    if (systemMsg.includes('Current Workflow: TRIAGE')) detected = 'TRIAGE';
    else if (systemMsg.includes('Current Workflow: SCHEDULING')) detected = 'SCHEDULING';
    else if (systemMsg.includes('Current Workflow: ASSESSMENT')) detected = 'ASSESSMENT';
    else if (systemMsg.includes('Current Workflow: ONBOARDING')) detected = 'ONBOARDING';
    else if (systemMsg.includes('Current Workflow: CARE')) detected = 'CARE';
    else if (systemMsg.includes('clinical intake assistant')) detected = 'GENERAL';

    if (detected === tcase.expected) {
      console.log(`[PASS] Input: "${tcase.input}" -> Routed to: ${detected}`);
    } else {
      console.error(
        `[FAIL] Input: "${tcase.input}" -> Expected: ${tcase.expected}, Got: ${detected}`
      );
    }
  }
}

test().catch(console.error);
