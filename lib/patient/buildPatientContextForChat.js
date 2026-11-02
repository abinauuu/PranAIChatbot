import { formatCareWorkflowsSummaryForChat } from "@/lib/patient/careWorkflows";

/**
 * @param {{ medicalHistory?: unknown; surgeryType?: string; preferences?: unknown } | null | undefined} user
 * @returns {Record<string, unknown> | null}
 */
export function buildPatientContextForChatFromSessionUser(user) {
  if (!user) return null;
  const careSummary = formatCareWorkflowsSummaryForChat(user.preferences?.careWorkflows);
  const hasMed = user.medicalHistory || user.surgeryType;
  if (!hasMed && !careSummary) return null;
  const out = /** @type {Record<string, unknown>} */ ({});
  if (hasMed) {
    out.chronicConditions = user.medicalHistory?.chronicConditions || [];
    out.surgeries = user.medicalHistory?.surgeries || [];
    if (user.surgeryType) {
      out.surgeryContext = `Patient is recovering from ${user.surgeryType}.`;
    }
  }
  if (careSummary) {
    out.careWorkflowsSummary = careSummary;
  }
  return out;
}
