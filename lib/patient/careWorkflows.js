/**
 * Persisted guided clinical flows under `User.preferences.careWorkflows` (JSON).
 * Chat and portal UIs can read the same shape for continuity.
 */

/**
 * @param {unknown} prev
 * @param {unknown} patch
 * @returns {Record<string, unknown>}
 */
export function mergeCareWorkflows(prev, patch) {
  const base =
    prev && typeof prev === 'object' && !Array.isArray(prev) ? { ...prev } : {};
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return base;

  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (v === null) {
      delete base[k];
      continue;
    }
    if (typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      base[k] = mergeCareWorkflows(base[k], v);
    } else {
      base[k] = v;
    }
  }
  base.updatedAt = new Date().toISOString();
  return base;
}

/**
 * Plain-language summary of saved care workflows for chat context (patient-authored notes only).
 * @param {unknown} cw
 * @returns {string}
 */
export function formatCareWorkflowsSummaryForChat(cw) {
  if (!cw || typeof cw !== "object" || Array.isArray(cw)) return "";

  const lines = [];

  const ob = cw.onboarding && typeof cw.onboarding === "object" && !Array.isArray(cw.onboarding) ? cw.onboarding : {};
  const done = [];
  if (ob.profileReviewed) done.push("Profile reviewed");
  if (ob.insuranceReviewed) done.push("Insurance and coverage reviewed");
  if (ob.emergencyContactAdded) done.push("Emergency contact on file");
  if (done.length) lines.push(`Getting started: ${done.join("; ")}`);

  const pre = cw.preOperative && typeof cw.preOperative === "object" && !Array.isArray(cw.preOperative) ? cw.preOperative : {};
  const preParts = [];
  const pd = pre.procedureDate != null ? String(pre.procedureDate).trim() : "";
  if (pd) preParts.push(`Procedure date: ${pd}`);
  const npo = pre.npoNotes != null ? String(pre.npoNotes).trim() : "";
  if (npo) preParts.push(`Fasting / surgery prep notes: ${npo}`);
  const hold = pre.medsToHold != null ? String(pre.medsToHold).trim() : "";
  if (hold) preParts.push(`Medicines to hold or change (from care team): ${hold}`);
  if (preParts.length) lines.push(`Before a procedure:\n${preParts.join("\n")}`);

  const med = cw.medications && typeof cw.medications === "object" && !Array.isArray(cw.medications) ? cw.medications : {};
  const home = med.homeList != null ? String(med.homeList).trim() : "";
  const dis = med.dischargeList != null ? String(med.dischargeList).trim() : "";
  if (home || dis) {
    const mp = [];
    if (home) mp.push(`Medicines at home:\n${home}`);
    if (dis) mp.push(`Changes after a hospital stay:\n${dis}`);
    lines.push(`Medicines:\n${mp.join("\n")}`);
  }

  const cs =
    cw.cancerSupport && typeof cw.cancerSupport === "object" && !Array.isArray(cw.cancerSupport) ? cw.cancerSupport : {};
  const cn = cs.careTeamNotes != null ? String(cs.careTeamNotes).trim() : "";
  const q = cs.questionsForOncologist != null ? String(cs.questionsForOncologist).trim() : "";
  if (cn || q) {
    const cp = [];
    if (cn) cp.push(`Notes from care team or navigator:\n${cn}`);
    if (q) cp.push(`Questions for the next visit:\n${q}`);
    lines.push(`Cancer care:\n${cp.join("\n")}`);
  }

  return lines.join("\n\n").trim();
}
