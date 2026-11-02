/**
 * Booking tools: executed server-side via {@link ./bookingToolExecutor.js} and {@link ./bookingAgentLoop.js}.
 */

export const BOOKING_TOOL_DECLARATIONS = [
  {
    name: 'search_providers',
    description:
      'Find doctors for a specialty: EHR (FHIR) providers and/or static directory doctors. Call this before list_available_slots when the user names a specialty or location. Use locationQuery to match hospital city/region/name (configure optional city/region on hospitals in EHR_HOSPITALS_JSON). If needsDisambiguation is true, list hospital options for the user.',
    parameters: {
      type: 'object',
      properties: {
        specialty: {
          type: 'string',
          description: 'Specialty label or slug, e.g. cardiologist, Cardiology, dermatologist',
        },
        hospitalId: {
          type: 'string',
          description: 'When known, scope EHR search to this configured hospital id',
        },
        locationQuery: {
          type: 'string',
          description: 'City, region, or area to match against hospital metadata or directory doctor location',
        },
        source: {
          type: 'string',
          enum: ['auto', 'ehr', 'directory'],
          description: 'auto: try both; ehr: FHIR only; directory: Prisma listed doctors only',
        },
      },
      required: ['specialty'],
    },
  },
  {
    name: 'list_available_slots',
    description: 'Fetch open appointment slots for a provider and date from the configured EHR or directory.',
    parameters: {
      type: 'object',
      properties: {
        hospitalId: { type: 'string' },
        providerId: { type: 'string' },
        date: { type: 'string', description: 'ISO date YYYY-MM-DD' },
      },
      required: ['providerId', 'date'],
    },
  },
  {
    name: 'create_appointment_draft',
    description: 'Prepare a draft booking record before payment (does not finalize until checkout completes).',
    parameters: {
      type: 'object',
      properties: {
        doctorName: { type: 'string' },
        slot: { type: 'string' },
        urgency: { type: 'string', enum: ['routine', 'urgent', 'emergency'] },
      },
      required: ['doctorName', 'slot'],
    },
  },
];
