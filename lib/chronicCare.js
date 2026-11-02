/** Keyword → plan id for chat detection (first match wins). */
export const CHRONIC_KEYWORDS = {
  diabetes: ["diabetes", "high sugar", "blood sugar", "glucose"],
  hypertension: ["high bp", "blood pressure", "hypertension"],
  asthma: ["asthma", "wheezing", "breathing problem"],
};

export const CHRONIC_CARE_PLANS = {
  diabetes: {
    title: "Diabetes Care Plan",
    goals: [
      "Maintain fasting glucose 80–130 mg/dL",
      "HbA1c below 7%",
    ],
    lifestyle: [
      "Low sugar & low refined carb diet",
      "30 minutes daily walking",
    ],
    monitoring: [
      "Daily blood sugar check",
      "HbA1c every 3 months",
    ],
    specialist: "endocrinologist",
  },

  hypertension: {
    title: "Hypertension Care Plan",
    goals: ["BP below 130/80 mmHg"],
    lifestyle: ["Low salt diet", "Regular exercise"],
    monitoring: ["BP twice a week"],
    specialist: "cardiologist",
  },

  asthma: {
    title: "Asthma Care Plan",
    goals: ["No night-time symptoms"],
    lifestyle: ["Avoid allergens", "Use inhaler correctly"],
    monitoring: ["Peak flow monitoring"],
    specialist: "pulmonologist",
  },
};

/** Substrings that suggest acute illness — skip chronic shortcut so triage/RAG can run. */
const ACUTE_DENYLIST_PHRASES = [
  "chest pain",
  "can't breathe",
  "cannot breathe",
  "cant breathe",
  "shortness of breath",
  "trouble breathing",
  "worst headache",
  "thunderclap",
  "sudden weakness",
  "face drooping",
  "slurred speech",
  "stroke",
  "unconscious",
  "passed out",
  "severe bleeding",
  "suicide",
  "kill myself",
  "overdose",
];

export function messageSuggestsAcuteEmergency(text) {
  const t = String(text || "").toLowerCase();
  return ACUTE_DENYLIST_PHRASES.some((p) => t.includes(p));
}

export function detectChronicCondition(text) {
  const t = String(text || "").toLowerCase();
  for (const condition of Object.keys(CHRONIC_KEYWORDS)) {
    if (CHRONIC_KEYWORDS[condition].some((k) => t.includes(k))) {
      return condition;
    }
  }
  return null;
}

/**
 * @returns {{ condition: string | null, blockedByAcute?: boolean }}
 */
export function shouldTriggerChronicCareFlow(text) {
  const condition = detectChronicCondition(text);
  if (!condition) return { condition: null };
  if (messageSuggestsAcuteEmergency(text)) return { condition: null, blockedByAcute: true };
  return { condition };
}

/** Map free-text profile labels (e.g. "Type 2 diabetes") to plan keys. */
export function profileLabelToChronicPlanKey(label) {
  const t = String(label || "").toLowerCase();
  if (/\bdiabet/.test(t) || t.includes("blood sugar")) return "diabetes";
  if (/\bhypertension\b/.test(t) || t.includes("high bp") || t.includes("blood pressure")) return "hypertension";
  if (/\basthma\b/.test(t)) return "asthma";
  return null;
}
