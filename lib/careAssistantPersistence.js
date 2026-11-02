const STORAGE_KEY = "hexora_care_assistant_v1";

/**
 * @param {string} userKey
 * @returns {null | {
 *   userKey: string;
 *   chatThreadId: string;
 *   messages: unknown[];
 *   careAiMessages: unknown[];
 *   careTriagePhase: null | "pain" | "duration" | "symptom";
 *   pendingTriageDuration: string | null;
 *   savedAt?: number;
 * }}
 */
export function loadCareAssistantSnapshot(userKey) {
  if (typeof window === "undefined" || !userKey) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data?.userKey !== userKey) return null;
    if (!Array.isArray(data.messages)) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * @param {string} userKey
 * @param {object} snapshot
 */
export function saveCareAssistantSnapshot(userKey, snapshot) {
  if (typeof window === "undefined" || !userKey) return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        userKey,
        ...snapshot,
        savedAt: Date.now(),
      })
    );
  } catch {
    /* quota / private mode */
  }
}

export function clearCareAssistantSnapshot() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
