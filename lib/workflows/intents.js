/**
 * Product “14 clinical workflows” as routable intents (one chat stack; intents drive prompts + audit tags).
 * Values are stable API strings — do not rename without a migration note.
 */

export const CLINICAL_INTENTS = [
  'appointment_scheduling_urgency',
  'new_patient_onboarding',
  'in_visit_handoff_results',
  'pediatric_vaccination',
  'mental_health_screening',
  'specialist_consultation',
  'chest_pain_triage',
  'post_surgery_followup',
  'chronic_disease_management',
  'pre_operative_prep',
  'medication_reconciliation',
  'cancer_coordination',
  'routine_vaccination_reminders',
  'emergency_postpartum',
];

const INTENT_SET = new Set(CLINICAL_INTENTS);

/** Fallback when the model omits or misspells intent */
export const CLINICAL_INTENT_GENERAL = 'general_clinical';

/**
 * @typedef {{ workflowKey: string, auditTag: string, label: string, toolsAllowed?: string[] }} ClinicalIntentDef
 */

/** @type {Record<string, ClinicalIntentDef>} */
export const INTENT_REGISTRY = {
  appointment_scheduling_urgency: {
    workflowKey: 'SCHEDULING',
    auditTag: 'scheduling_urgency',
    label: 'Appointment scheduling with urgency',
    toolsAllowed: ['list_available_slots', 'create_appointment_draft'],
  },
  new_patient_onboarding: {
    workflowKey: 'ONBOARDING',
    auditTag: 'onboarding_consent',
    label: 'New patient onboarding and consent',
  },
  in_visit_handoff_results: {
    workflowKey: 'CARE',
    auditTag: 'handoff_results',
    label: 'In-visit handoff and test result delivery',
  },
  pediatric_vaccination: {
    workflowKey: 'SCHEDULING',
    auditTag: 'pediatric_vax',
    label: 'Pediatric vaccination scheduling',
  },
  mental_health_screening: {
    workflowKey: 'ASSESSMENT',
    auditTag: 'mh_phq_gad',
    label: 'Mental health screening (PHQ-9, GAD-7)',
  },
  specialist_consultation: {
    workflowKey: 'SCHEDULING',
    auditTag: 'specialist_booking',
    label: 'Specialist consultation booking',
    toolsAllowed: ['list_available_slots', 'create_appointment_draft'],
  },
  chest_pain_triage: {
    workflowKey: 'TRIAGE',
    auditTag: 'chest_pain_escalation',
    label: 'Chest pain symptom triage and emergency escalation',
  },
  post_surgery_followup: {
    workflowKey: 'CARE',
    auditTag: 'post_op_followup',
    label: 'Post-surgery follow-up coordination',
  },
  chronic_disease_management: {
    workflowKey: 'CARE',
    auditTag: 'chronic_dm_htn',
    label: 'Chronic disease management',
    toolsAllowed: ['fetch_latest_vitals'],
  },
  pre_operative_prep: {
    workflowKey: 'CARE',
    auditTag: 'preop_guidance',
    label: 'Pre-operative preparation guidance',
  },
  medication_reconciliation: {
    workflowKey: 'CARE',
    auditTag: 'med_reconciliation',
    label: 'Medication reconciliation post-discharge',
  },
  cancer_coordination: {
    workflowKey: 'CARE',
    auditTag: 'cancer_care',
    label: 'Cancer treatment coordination',
  },
  routine_vaccination_reminders: {
    workflowKey: 'SCHEDULING',
    auditTag: 'routine_immunization',
    label: 'Routine vaccination reminders',
  },
  emergency_postpartum: {
    workflowKey: 'TRIAGE',
    auditTag: 'postpartum_emergency',
    label: 'Emergency postpartum care triage',
  },
};

/** @param {unknown} raw */
export function normalizeClinicalIntent(raw) {
  if (typeof raw !== 'string') return CLINICAL_INTENT_GENERAL;
  const t = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const aliases = {
    phq9: 'mental_health_screening',
    gad7: 'mental_health_screening',
    mental_health: 'mental_health_screening',
    vaccine: 'pediatric_vaccination',
    vaccination: 'routine_vaccination_reminders',
  };
  const mapped = aliases[t] || t;
  if (INTENT_SET.has(mapped)) return mapped;
  return CLINICAL_INTENT_GENERAL;
}

/** @param {string} intent */
export function getIntentDefinition(intent) {
  const id = normalizeClinicalIntent(intent);
  if (id === CLINICAL_INTENT_GENERAL) return null;
  return INTENT_REGISTRY[id] || null;
}

/**
 * When the router picks a workflow but omits intent, infer a default intent for auditing.
 * @param {string} workflowKey
 * @param {string} [step]
 */
export function defaultIntentForWorkflow(workflowKey, step = '') {
  const w = String(workflowKey || '').toUpperCase();
  const s = String(step || '').toLowerCase();
  if (w === 'TRIAGE') {
    if (s.includes('postpartum') || s.includes('post partum') || s.includes('after birth'))
      return 'emergency_postpartum';
    if (s.includes('chest')) return 'chest_pain_triage';
    return 'chest_pain_triage';
  }
  if (w === 'SCHEDULING') {
    if (s.includes('vaccin') || s.includes('pediatric')) return 'pediatric_vaccination';
    if (s.includes('specialist')) return 'specialist_consultation';
    return 'appointment_scheduling_urgency';
  }
  if (w === 'ASSESSMENT') return 'mental_health_screening';
  if (w === 'ONBOARDING') return 'new_patient_onboarding';
  if (w === 'CARE') {
    if (s.includes('pre')) return 'pre_operative_prep';
    if (s.includes('post') || s.includes('surgery')) return 'post_surgery_followup';
    if (s.includes('chronic')) return 'chronic_disease_management';
    if (s.includes('med')) return 'medication_reconciliation';
    if (s.includes('cancer')) return 'cancer_coordination';
    return 'chronic_disease_management';
  }
  return CLINICAL_INTENT_GENERAL;
}

/**
 * Merge model router output into persisted workflow `data` (clinicalIntent + intentStepIndex).
 * @param {{ currentWorkflow?: string, step?: string, clinicalIntent?: unknown, intentStepIndex?: unknown, data?: Record<string, unknown> }} parsed — raw JSON from the router
 * @param {Record<string, unknown>} sanitizedData — output of sanitizeWorkflowRouterData
 */
export function mergeRouterClinicalIntent(parsed, sanitizedData) {
  const cw = parsed?.currentWorkflow || 'GENERAL';
  const step = typeof parsed?.step === 'string' ? parsed.step : '';
  const fromModel = normalizeClinicalIntent(
    parsed?.clinicalIntent ?? sanitizedData?.clinicalIntent
  );
  let intentStepIndex = 0;
  const rawIdx = parsed?.intentStepIndex ?? sanitizedData?.intentStepIndex;
  if (typeof rawIdx === 'number' && Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx <= 500) {
    intentStepIndex = Math.floor(rawIdx);
  }
  let clinicalIntent = fromModel;
  if (clinicalIntent === CLINICAL_INTENT_GENERAL) {
    clinicalIntent = defaultIntentForWorkflow(cw, step);
  }
  const { clinicalIntent: _c, intentStepIndex: _i, ...rest } = sanitizedData;
  return {
    ...rest,
    clinicalIntent,
    intentStepIndex,
  };
}
