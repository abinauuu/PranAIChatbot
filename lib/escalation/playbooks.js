/**
 * Canonical escalation copy for UI + server logging categories (not user-visible PHI).
 */

export const EMERGENCY_PLAYBOOK = {
  chestPain: 'chest_pain_triage',
  stroke: 'stroke_triage',
  bleeding: 'severe_bleeding',
  postpartum: 'postpartum_emergency',
  generic: 'generic_emergency',
};

export const ESCALATION_UI_LINES = {
  emergencyFirst:
    'If this is an emergency, call your local emergency number or ambulance immediately. Do not rely on chat for urgent care.',
  notForEmergencyBooking:
    'Life-threatening symptoms should be treated in person; this app is not a substitute for emergency services.',
};
