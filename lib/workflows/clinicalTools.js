/**
 * Read-only clinical tools for authenticated chat (vitals snapshot).
 */

export const CLINICAL_TOOL_DECLARATIONS = [
  {
    name: 'fetch_latest_vitals',
    description:
      'Load the patient’s latest saved vitals (from their monitor / portal). Use when they ask about blood pressure, glucose, weight, or trends.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
];
