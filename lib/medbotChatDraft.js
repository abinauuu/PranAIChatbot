/** @typedef {{ v: number, patientKey: string | null, chatThreadId: string, homeChatIntent: string, localMessages: object[], chatMessages: object[] }} MedbotChatDraft */

export const MEDBOT_CHAT_DRAFT_KEY = 'medbot_chat_draft_v1';
/** Legacy single-key draft (pre /chat vs /visit split). */
export const DRAFT_VERSION = 1;

/**
 * @param {'casual' | 'triage'} chatVariant
 */
export function medbotChatDraftKey(chatVariant) {
  return chatVariant === 'triage' ? 'medbot_chat_draft_v1_triage' : 'medbot_chat_draft_v1_casual';
}

/** ~500KB cap to avoid blowing sessionStorage quotas */
const MAX_JSON_LENGTH = 500_000;

/**
 * @param {object | null} patient
 * @returns {string | null}
 */
export function patientKeyFromUser(patient) {
  return patient?.id != null ? String(patient.id) : null;
}

/**
 * @param {object[]} messages
 * @returns {object[]}
 */
export function serializeLocalMessagesForDraft(messages) {
  return messages
    .filter((m) => m && !m.typing)
    .map((m) => {
      const o = { text: m.text, sender: m.sender };
      if (m.useDropdown) o.useDropdown = true;
      if (Array.isArray(m.options)) {
        o.options = m.options.map((opt) => ({
          label: opt.label,
          value: opt.value,
        }));
      }
      if (m.originalText) o.originalText = m.originalText;
      return o;
    });
}

/**
 * @param {object[]} chatMessages
 * @returns {object[]}
 */
export function serializeChatMessagesForDraft(chatMessages) {
  return chatMessages.map((m, i) => {
    const text = (m.parts || [])
      .filter((p) => p.type === 'text')
      .map((p) => p.text)
      .join('');
    return {
      id: typeof m.id === 'string' && m.id ? m.id : `restore-${i}`,
      role: m.role,
      parts: [{ type: 'text', text }],
    };
  });
}

/**
 * @param {object[]} stored
 * @returns {object[]}
 */
export function deserializeChatMessagesForRestore(stored) {
  if (!Array.isArray(stored)) return [];
  return stored.map((m, i) => ({
    id: m.id || `restore-${i}`,
    role: m.role === 'user' ? 'user' : 'assistant',
    parts:
      Array.isArray(m.parts) && m.parts.length
        ? m.parts
        : [{ type: 'text', text: typeof m.text === 'string' ? m.text : '' }],
  }));
}

function isValidIntent(v) {
  return v === 'unset' || v === 'casual' || v === 'triage';
}

/**
 * @param {'casual' | 'triage'} chatVariant
 * @returns {MedbotChatDraft | null}
 */
export function readDraft(chatVariant) {
  if (typeof window === 'undefined') return null;
  try {
    const key = medbotChatDraftKey(chatVariant);
    let raw = sessionStorage.getItem(key);
    if (!raw && chatVariant === 'casual') {
      raw = sessionStorage.getItem(MEDBOT_CHAT_DRAFT_KEY);
      if (raw) {
        try {
          sessionStorage.setItem(key, raw);
          sessionStorage.removeItem(MEDBOT_CHAT_DRAFT_KEY);
        } catch {
          /* ignore */
        }
      }
    }
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (!j || j.v !== DRAFT_VERSION) return null;
    if (!isValidIntent(j.homeChatIntent)) return null;
    if (typeof j.chatThreadId !== 'string' || j.chatThreadId.length < 8) return null;
    if (!Array.isArray(j.localMessages) || !Array.isArray(j.chatMessages)) return null;
    return j;
  } catch {
    return null;
  }
}

/**
 * @param {MedbotChatDraft} draft
 * @param {string | null} patientKey
 */
export function draftMatchesPatient(draft, patientKey) {
  const dk = draft.patientKey == null ? null : String(draft.patientKey);
  const pk = patientKey == null ? null : String(patientKey);
  return dk === pk;
}

/**
 * Meaningful thread: user spoke or there is AI stream history.
 * @param {MedbotChatDraft} draft
 */
export function draftHasConversation(draft) {
  const locUser = draft.localMessages.some(
    (m) => m && m.sender === 'user' && String(m.text || '').trim()
  );
  if (locUser) return true;
  return draft.chatMessages.some((m) => {
    if (!m || !m.parts?.length) return false;
    const t = m.parts
      .filter((p) => p.type === 'text')
      .map((p) => p.text)
      .join('')
      .trim();
    return !!t;
  });
}

/**
 * @param {'casual' | 'triage'} chatVariant
 */
export function clearDraft(chatVariant) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(medbotChatDraftKey(chatVariant));
    sessionStorage.removeItem(MEDBOT_CHAT_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * @param {MedbotChatDraft} snapshot
 * @param {'casual' | 'triage'} chatVariant
 */
export function writeDraft(snapshot, chatVariant) {
  if (typeof window === 'undefined') return;
  try {
    const s = JSON.stringify(snapshot);
    if (s.length > MAX_JSON_LENGTH) return;
    sessionStorage.setItem(medbotChatDraftKey(chatVariant), s);
  } catch {
    /* quota or private mode */
  }
}

/**
 * @param {{
 *   patientKey: string | null,
 *   chatThreadId: string,
 *   homeChatIntent: string,
 *   localMessages: object[],
 *   chatMessages: object[],
 *   sessionDocuments?: object[],
 * }} p
 * @returns {MedbotChatDraft}
 */
export function buildDraftSnapshot({
  patientKey,
  chatThreadId,
  homeChatIntent,
  localMessages,
  chatMessages,
  sessionDocuments,
}) {
  const snap = {
    v: DRAFT_VERSION,
    patientKey,
    chatThreadId,
    homeChatIntent,
    localMessages: serializeLocalMessagesForDraft(localMessages),
    chatMessages: serializeChatMessagesForDraft(chatMessages),
  };
  if (Array.isArray(sessionDocuments) && sessionDocuments.length) {
    snap.sessionDocuments = sessionDocuments;
  }
  return snap;
}

/**
 * Map saved chat rows (text + sender) to UI messages for useChat.
 * @param {{ text?: string, sender?: string }[]} rows
 */
export function historyRowsToUiMessages(rows) {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((m) => m && String(m.text || '').trim())
    .map((m, i) => ({
      id: `hist-${i}-${m.sender === 'user' ? 'u' : 'a'}`,
      role: m.sender === 'user' ? 'user' : 'assistant',
      parts: [{ type: 'text', text: String(m.text) }],
    }));
}
