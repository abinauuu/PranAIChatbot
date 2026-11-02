import { getLanguageEnglishName } from '@/utils/languages_extended';

/**
 * Shared POST /api/chat JSON body fields for {@link DefaultChatTransport}.
 * @param {object} p
 * @param {string} p.chatLanguage
 * @param {object | null} p.patientContextForChat
 * @param {string} p.homeChatIntent
 * @param {string | null} p.chatThreadId
 * @param {string | undefined} p.patientId
 * @param {boolean} [p.schedulingAgent]
 * @param {boolean} [p.careAssistant]
 */
export function buildChatApiTransportBody(p) {
  const langCode =
    typeof window !== 'undefined' ? localStorage.getItem('lang') || p.chatLanguage : p.chatLanguage;
  const chatMode =
    p.homeChatIntent === 'triage' ? 'triage' : p.homeChatIntent === 'casual' ? 'casual' : 'unset';
  const resolvedName = getLanguageEnglishName(langCode);
  return {
    language: langCode,
    languageName: resolvedName !== 'Unknown' ? resolvedName : 'English',
    patientContext: p.patientContextForChat,
    chatMode,
    threadId: p.chatThreadId || undefined,
    userId: p.patientId || undefined,
    schedulingAgent: Boolean(p.schedulingAgent),
    careAssistant: Boolean(p.careAssistant),
  };
}
