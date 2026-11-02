"use client";

import {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { useSession, signOut } from "next-auth/react";
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import dynamic from "next/dynamic";

const ChatBubble = dynamic(() => import("@/components/ChatBubble"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center p-6 text-slate-500 text-sm">Loading chat…</div>
  ),
});
const EmergencyModal = dynamic(() => import("@/components/EmergencyModal"), { ssr: false });
import PatientSidebar from "@/components/PatientSidebar";
import LanguageDropdown from "@/components/LanguageDropdown";
import {
  detectChatLanguageKeyword,
  isIndianLanguageCode,
} from "@/utils/languages_extended";
import { useRouter, useSearchParams } from "next/navigation";
import { PHQ9, GAD7, SCORE_OPTIONS } from "@/utils/mentalHealth"
import { normalizeSpecialtySlug } from "@/lib/specialtySlug";
import { getDueVaccinesFromDobDDMMYYYY } from "@/lib/pediatricVaccinationSchedule";
import { useLanguage } from "@/context/LanguageContext";
import { resolveScriptedBundle } from "@/lib/fetchScriptedBundleClient";
import { normalizeBookingUrgency } from "@/lib/bookingUrgency";
import { classifyUrgencyFromText } from "@/lib/urgencyFromText";
import { hasPostpartumCue } from "@/lib/triage/postpartumEmergency";
import { interpretPhq9Total, interpretGad7Total } from "@/lib/mentalHealth/scoring";
import {
  CHRONIC_CARE_PLANS,
  shouldTriggerChronicCareFlow,
} from "@/lib/chronicCare";
import {
  buildDraftSnapshot,
  clearDraft,
  draftHasConversation,
  draftMatchesPatient,
  deserializeChatMessagesForRestore,
  historyRowsToUiMessages,
  patientKeyFromUser,
  readDraft,
  writeDraft,
} from "@/lib/medbotChatDraft";
import { CARE_AGENT_PENDING_CHAT_STORAGE_KEY } from "@/lib/careAgent/careAgentCopy";
import { buildChatApiTransportBody } from "@/lib/chat/buildChatApiTransportBody";
import { buildPatientContextForChatFromSessionUser } from "@/lib/patient/buildPatientContextForChat";
import { userMessageImpliesSchedulingIntent } from "@/lib/chat/schedulingIntent";

// Icons
const HeartPulseIcon = () => (
  <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    <path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
  </svg>
);

const SendIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const UserIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const HistoryIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l4 2" />
  </svg>
);

const FileUploadIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
    <path d="M14 2v6h6" />
    <path d="M12 18v-6" />
    <path d="M9 15l3-3 3 3" />
  </svg>
);

const LogOutIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const UserPlusIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="19" y1="8" x2="19" y2="14" />
    <line x1="22" y1="11" x2="16" y2="11" />
  </svg>
);

// Sidebar Icons
const MenuIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </svg>
);

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const MonitorIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
  </svg>
);

const ProfileIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const LoginIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
    <polyline points="10 17 15 12 10 7" />
    <line x1="15" y1="12" x2="3" y2="12" />
  </svg>
);

const ClipboardIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
  </svg>
);

const HospitalIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 21h18M5 21V7l8-4 8 4v14M13 11h4M13 15h4M13 19h4M5 11h4M5 15h4M5 19h4" />
  </svg>
);

const SyringeIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m18 2 4 4M21 3l-4 9-5 5-4-4 5-5 9-4z" />
    <path d="m14 11-3 3" />
    <path d="m5 19-3 3" />
    <path d="m2 22 3-3" />
    <path d="m5 12-3 3 3 3 3-3z" />
  </svg>
);

const XRayIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8z" />
    <path d="m9 8 6 8" />
    <path d="m15 8-6 8" />
  </svg>
);

const CalendarIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
    <path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" />
  </svg>
);

const PillIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
    <path d="m8.5 8.5 7 7" />
  </svg>
);

const RobotIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="10" rx="2" />
    <circle cx="12" cy="5" r="2" />
    <path d="M12 7v4" />
    <line x1="8" y1="16" x2="8" y2="16" />
    <line x1="16" y1="16" x2="16" y2="16" />
  </svg>
);

const BrainIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z" />
    <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z" />
  </svg>
);

const LockIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const FileTextIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
    <polyline points="10 9 9 9 8 9" />
  </svg>
);

const ImageIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </svg>
);

const FolderIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);

/** Fallback if /api/triage-step fails (English). */
const PAIN_TRIAGE_FALLBACK_QUESTION =
  "Is the pain severe, sudden, or getting worse quickly?";

const POSTPARTUM_QUESTIONS = {
  en: [
    "Are you soaking more than one pad per hour, passing large clots, or is bleeding getting heavier?",
    "Do you have a fever of 38°C (100.4°F) or higher?",
    "Do you have a severe headache, vision changes, or a seizure?",
    "Do you have chest pain, trouble breathing, or severe belly pain?",
    "Is your baby struggling to breathe, very blue, limp, or not feeding?",
  ],
  hi: [
    "क्या आप एक घंटे में एक से अधिक पैड भिगो रहे हैं, बड़े थक्के आ रहे हैं, या रक्तस्राव बढ़ रहा है?",
    "क्या आपको 38°C (100.4°F) या उससे अधिक बुखार है?",
    "क्या आपको गंभीर सिरदर्द, दृष्टि में बदलाव या दौरे पड़ रहे हैं?",
    "क्या छाती में दर्द, सांस लेने में तकलीफ या पेट में गंभीर दर्द है?",
    "क्या आपके शिशु को सांस लेने में कठिनाई, नीला पड़ना, सुस्ती या दूध न पीना जैसी समस्या है?",
  ],
};

function getPostpartumQuestions(code) {
  return POSTPARTUM_QUESTIONS[code || "en"] ?? POSTPARTUM_QUESTIONS.en;
}

/**
 * Helper Functions for Message Management
 * These utilities simplify common message operations and reduce code duplication
 */

/**
 * Creates a bot message object
 * @param {string} text - Message text
 * @param {Object} options - Optional message options (options, useDropdown, typing)
 * @returns {Object} Message object
 */
const createBotMessage = (text, options = {}) => ({
  text,
  sender: "bot",
  ...options
});

/**
 * Creates a user message object
 * @param {string} text - Message text
 * @returns {Object} Message object
 */
const createUserMessage = (text) => ({
  text,
  sender: "user"
});

/**
 * Batch adds multiple localMessages to state
 * @param {Function} setLocalMessages - State setter function
 * @param {Array} newMessages - Array of message objects to add
 */
const addMessages = (setLocalMessages, newMessages) => {
  setLocalMessages(prev => [...prev, ...newMessages]);
};

/** Map AI SDK UI messages to simple bubbles for ChatBubble */
function uiMessageToBubble(m) {
  const text = (m.parts || [])
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('');
  return { text, sender: m.role === 'user' ? 'user' : 'bot', role: m.role };
}

/** Plain text from a UI message (same shape as /api/chat textFromUIMessage). */
function textFromUIMessageParts(m) {
  if (!m?.parts?.length) return '';
  return m.parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('')
    .trim();
}

/** Flat transcript for history API (matches persistThreadToHistoryBeforeNewChat shape). */
function buildFullTranscriptForHistory(localMessages, chatMessages) {
  return [
    ...localMessages.map((m) => ({ text: m.text, sender: m.sender })),
    ...chatMessages.map((m) => {
      const b = uiMessageToBubble(m);
      return { text: b.text, sender: b.sender };
    }),
  ].filter((m) => m.text && String(m.text).trim());
}

const BOOKING_SYMPTOMS_MAX_LEN = 4000;
/** Include very short symptom words ("fever", "rash") that were previously dropped. */
const MIN_USER_SYMPTOM_LEN = 2;

/**
 * Builds the booking symptom field from home chat: user-reported lines (including short
 * replies and Yes/No triage answers) plus clinician-relevant bot diagnosis blocks and,
 * in triage mode, the latest AI assistant reply from /api/chat.
 */
function buildBookingSymptomsSummary(localMessages, chatMessages, opts = {}) {
  const { appendLastChatAssistant = false } = opts;

  const NON_SYMPTOM_USER_LINES = new Set([
    'Help with a symptom or health concern',
    'Chat with medbot',
    'A few days',
    '2–8 weeks',
    'Over 2 months',
    "I'll type it myself",
  ]);

  const normalize = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const isMeaningfulUser = (t) => {
    const s = normalize(t);
    if (!s || s.length < MIN_USER_SYMPTOM_LEN) return false;
    if (NON_SYMPTOM_USER_LINES.has(s)) return false;
    return true;
  };

  const clip = (t, max) => {
    const s = normalize(t);
    if (!s) return '';
    return s.length > max ? `${s.slice(0, max - 3)}...` : s;
  };

  const isClinicalLocalBotText = (s) => {
    if (!s || s.length < 50) return false;
    if (s.includes('Analyzing your symptoms further')) return false;
    if (/^Would you like to book\b/i.test(s) && s.length < 220) return false;
    if (/^Please choose an option/i.test(s)) return false;
    return /Possible condition:|Possible condition\b|not a medical diagnosis|not a diagnosis\.|Screening Result|संभावित|संभाव्य|சாத்தியமான|సంభావ్య|Based on your answers|An urgent consultation is recommended|mental health screening is/i.test(
      s
    );
  };

  const isSubstantiveAssistantRag = (s) => {
    if (!s || s.length < 120) return false;
    if (/^Please choose an option/i.test(s)) return false;
    if (/^Unable to connect to triage AI/i.test(s)) return false;
    return /symptom|pain|fever|cough|diagnos|condition|doctor|clinic|urgent|emergency|treatment|medication|recommend|when to seek|seek care/i.test(
      s
    );
  };

  const fromChatUser = [];
  for (const m of chatMessages) {
    if (m.role !== 'user') continue;
    const t = textFromUIMessageParts(m);
    if (t) fromChatUser.push(t);
  }

  const fromLocalUser = [];
  for (const msg of localMessages) {
    if (msg.sender === 'user' && msg.text) fromLocalUser.push(msg.text);
  }

  const chatUserNorm = new Set(fromChatUser.map((t) => normalize(t)));

  const lines = [];
  lines.push('Symptom summary (for your visit):');
  lines.push('');

  let lastUserNorm = '';
  for (const m of chatMessages) {
    if (m.role !== 'user') continue;
    const raw = textFromUIMessageParts(m);
    if (!isMeaningfulUser(raw)) continue;
    const n = normalize(raw);
    if (n === lastUserNorm) continue;
    lastUserNorm = n;
    lines.push(`- ${clip(raw, 500)}`);
  }

  const seenLocalExtra = new Set();
  const extraLocal = [];
  for (const t of fromLocalUser) {
    const n = normalize(t);
    if (!isMeaningfulUser(t)) continue;
    if (chatUserNorm.has(n) || seenLocalExtra.has(n)) continue;
    if (n === lastUserNorm) continue;
    seenLocalExtra.add(n);
    extraLocal.push(t);
    chatUserNorm.add(n);
    lastUserNorm = n;
  }
  if (extraLocal.length) {
    lines.push('');
    lines.push('Also from your choices and messages:');
    for (const t of extraLocal) {
      lines.push(`- ${clip(t, 500)}`);
    }
  }

  const clinicalKeys = new Set();
  const localClinicalRaw = [];
  for (const msg of localMessages) {
    if (msg?.sender !== 'bot' || !msg.text || msg.typing) continue;
    if (!isClinicalLocalBotText(normalize(msg.text))) continue;
    localClinicalRaw.push(msg.text);
  }
  if (localClinicalRaw.length) {
    lines.push('');
    lines.push('Clinical notes from chat:');
    for (const raw of localClinicalRaw.slice(-2)) {
      const s = normalize(raw);
      const key = s.slice(0, 240);
      if (clinicalKeys.has(key)) continue;
      clinicalKeys.add(key);
      lines.push('');
      lines.push(clip(s, 1200));
    }
  }

  if (appendLastChatAssistant) {
    for (let i = chatMessages.length - 1; i >= 0; i--) {
      const m = chatMessages[i];
      if (m.role !== 'assistant') continue;
      const raw = textFromUIMessageParts(m);
      const s = normalize(raw);
      if (!isSubstantiveAssistantRag(s)) break;
      const key = s.slice(0, 240);
      if (clinicalKeys.has(key)) break;
      lines.push('');
      lines.push('AI triage conversation (most recent reply):');
      lines.push('');
      lines.push(clip(raw, 1500));
      break;
    }
  }

  const out = lines.join('\n').slice(0, BOOKING_SYMPTOMS_MAX_LEN);

  return out;
}

/**
 * Linear transcript for LLM booking summary: scripted/local turns first, then /api/chat turns.
 * Includes assistant turns so the model can infer duration, context, and patient replies.
 */
function buildBookingTranscript(localMessages, chatMessages) {
  const out = [];
  for (const m of localMessages) {
    if (!m?.text || m.typing) continue;
    const t = String(m.text).replace(/\s+/g, ' ').trim();
    if (!t) continue;
    out.push({
      role: m.sender === 'user' ? 'user' : 'assistant',
      text: t.slice(0, 8000),
    });
  }
  for (const m of chatMessages) {
    if (m.role !== 'user' && m.role !== 'assistant') continue;
    const t = textFromUIMessageParts(m);
    if (!t) continue;
    out.push({ role: m.role, text: t.slice(0, 8000) });
  }
  return out;
}

function interpolate(template, vars) {
  let s = String(template || "");
  for (const [k, v] of Object.entries(vars || {})) {
    s = s.split(`{${k}}`).join(String(v ?? ""));
  }
  return s;
}

function buildWelcomeMessagesFromBundle(bundle, patient) {
  const line1 = patient
    ? interpolate(bundle.chat_welcome_patient, { name: patient.name })
    : bundle.chat_welcome_guest;
  return [
    { text: line1, sender: "bot" },
    {
      text: bundle.chat_how_use_today,
      sender: "bot",
      options: [
        { label: bundle.home_intent_casual, value: "intent_casual" },
        { label: bundle.home_intent_triage, value: "intent_triage" },
      ],
    },
  ];
}

/** Opening messages for /chat (care, casual, or ?triage=1) — no intent chips. */
function buildOpeningMessagesFromBundle(bundle, patient, chatVariant) {
  const line1 = patient
    ? interpolate(bundle.chat_welcome_patient, { name: patient.name })
    : bundle.chat_welcome_guest;
  if (chatVariant === "casual") {
    return [
      { text: line1, sender: "bot" },
      { text: bundle.intent_casual_reply, sender: "bot" },
    ];
  }
  const out = [{ text: line1, sender: "bot" }];
  if (patient?.surgeryType) {
    out.push({
      text: interpolate(bundle.triage_surgery_pain_prompt, {
        surgeryType: patient.surgeryType,
      }),
      sender: "bot",
      options: [
        { label: bundle.triage_pain_mild, value: "pain_mild" },
        { label: bundle.triage_pain_moderate, value: "pain_moderate" },
        { label: bundle.triage_pain_severe, value: "pain_severe" },
      ],
    });
  } else {
    out.push({
      text: bundle.intent_triage_duration_prompt,
      sender: "bot",
      options: [
        { label: bundle.triage_dur_days, value: "triage_dur_days" },
        { label: bundle.triage_dur_weeks, value: "triage_dur_weeks" },
        { label: bundle.triage_dur_months, value: "triage_dur_months" },
        { label: bundle.triage_dur_skip, value: "triage_dur_skip" },
      ],
    });
  }
  return out;
}

function buildOpeningMessagesFromTChat(tChat, patient, chatVariant, triageDurationOptions) {
  const line1 = patient
    ? interpolate(tChat("chat_welcome_patient"), { name: patient.name })
    : tChat("chat_welcome_guest");
  if (chatVariant === "casual") {
    return [
      { text: line1, sender: "bot" },
      { text: tChat("intent_casual_reply"), sender: "bot" },
    ];
  }
  const out = [{ text: line1, sender: "bot" }];
  if (patient?.surgeryType) {
    out.push({
      text: interpolate(tChat("triage_surgery_pain_prompt"), {
        surgeryType: patient.surgeryType,
      }),
      sender: "bot",
      options: [
        { label: tChat("triage_pain_mild"), value: "pain_mild" },
        { label: tChat("triage_pain_moderate"), value: "pain_moderate" },
        { label: tChat("triage_pain_severe"), value: "pain_severe" },
      ],
    });
  } else {
    out.push({
      text: tChat("intent_triage_duration_prompt"),
      sender: "bot",
      options: triageDurationOptions,
    });
  }
  return out;
}

function emergencyContactForDiagnose(user) {
  const ec = user?.preferences?.emergencyContact;
  if (!ec || typeof ec !== "object") return undefined;
  const name = ec.name != null ? String(ec.name).trim() : "";
  const phone = ec.phone != null ? String(ec.phone).trim() : "";
  if (!name && !phone) return undefined;
  return {
    name: name || null,
    phone: phone || null,
    relation: ec.relation != null ? String(ec.relation) : null,
  };
}

function patientContextForDiagnose(patient) {
  if (!patient?.medicalHistory && !patient?.surgeryType) {
    return {
      chronicConditions: [],
      surgeries: [],
      surgeryContext: null,
    };
  }
  return {
    chronicConditions: patient.medicalHistory?.chronicConditions || [],
    surgeries: patient.medicalHistory?.surgeries || [],
    surgeryContext: patient.surgeryType
      ? `Patient is recovering from ${patient.surgeryType}.`
      : null,
  };
}

/** User text likely describes physical pain — use LLM yes/no triage instead of only chest pain. */
function reportsPhysicalPain(text) {
  const t = String(text || "").toLowerCase();
  if (/\b(no pain|pain[- ]free|without pain|painless)\b/i.test(t)) return false;
  return (
    /\bpain\b|\bpainful\b/i.test(t) ||
    /\b(ache|aching|headache|migraine|toothache|earache|stomach ache)\b/i.test(t) ||
    /\bhurts?\b|\bhurting\b/i.test(t) ||
    /\bsore(?:ness)?\b/i.test(t) ||
    /\bcramps?\b|\bcramping\b/i.test(t) ||
    /\bthrobb(?:ing|es)?\b/i.test(t) ||
    /\b(sprain|strained|bruised|tender)\b/i.test(t)
  );
}

export default function MedbotChatShell({
  chatVariant,
  activeSidebarPage,
  onExitToCareAssistant,
  /** When true, render only the chat column (for stacking under Care assistant on /chat). */
  embeddedInCare = false,
}) {
  if (chatVariant !== "casual" && chatVariant !== "triage") {
    throw new Error("MedbotChatShell: chatVariant must be casual or triage");
  }
  const threadStorageKey =
    chatVariant === "triage" ? "medbot_chat_thread_visit" : "medbot_chat_thread_chat";
  const lockedHomeIntent = chatVariant === "triage" ? "triage" : "casual";

  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status: sessionStatus } = useSession();
  const patient = session?.user || null;
  const [loading, setLoading] = useState(false);
  const [pendingDiagnosis, setPendingDiagnosis] = useState(null);

  const { chatLanguage, setChatLanguage, t, tChat } = useLanguage();

  const homeIntentOptions = useMemo(
    () => [
      { label: tChat("home_intent_casual"), value: "intent_casual" },
      { label: tChat("home_intent_triage"), value: "intent_triage" },
    ],
    [tChat, chatLanguage]
  );

  const triageDurationOptions = useMemo(
    () => [
      { label: tChat("triage_dur_days"), value: "triage_dur_days" },
      { label: tChat("triage_dur_weeks"), value: "triage_dur_weeks" },
      { label: tChat("triage_dur_months"), value: "triage_dur_months" },
      { label: tChat("triage_dur_skip"), value: "triage_dur_skip" },
    ],
    [tChat, chatLanguage]
  );

  const painTriageYesNoOptions = useMemo(
    () => [
      { label: tChat("chat_yes"), value: "pain_yes" },
      { label: tChat("chat_no"), value: "pain_no" },
    ],
    [tChat, chatLanguage]
  );

  const postpartumYesNoOptions = useMemo(
    () => [
      { label: tChat("chat_yes"), value: "pp_yes" },
      { label: tChat("chat_no"), value: "pp_no" },
    ],
    [tChat, chatLanguage]
  );

  const [homeChatIntent, setHomeChatIntent] = useState(lockedHomeIntent);
  /** After user picks symptom duration (buttons), wait for typed symptom before calling AI. */
  const [pendingTriageDuration, setPendingTriageDuration] = useState(null);

  const [chatThreadId, setChatThreadId] = useState("");
  /** Prevents double-appending triage intro (e.g. double click or Strict Mode quirks). */
  const triageIntentStartedRef = useRef(false);
  const resumedChatIdRef = useRef(null);
  const suppressDraftWriteRef = useRef(true);
  const lastDraftJsonRef = useRef("");

  useLayoutEffect(() => {
    try {
      const rid = sessionStorage.getItem("medbot_resume_chat_api_id");
      if (rid) {
        resumedChatIdRef.current = rid;
        sessionStorage.removeItem("medbot_resume_chat_api_id");
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const c = new URLSearchParams(window.location.search).get("continueChat");
        if (c) return;
      }
      let t = sessionStorage.getItem(threadStorageKey);
      if (!t || t.length < 8) {
        t = crypto.randomUUID();
        sessionStorage.setItem(threadStorageKey, t);
      }
      setChatThreadId((prev) => (prev && prev.length >= 8 ? prev : t));
    } catch {
      setChatThreadId((prev) => (prev && prev.length >= 8 ? prev : crypto.randomUUID()));
    }
  }, [threadStorageKey]);

  const [localMessages, setLocalMessages] = useState([]);
  const [sessionDocuments, setSessionDocuments] = useState([]);
  const [bookingSummaryBusy, setBookingSummaryBusy] = useState(false);

  const [translatedMap, setTranslatedMap] = useState(() => new Map());

  const translateText = async (text, from, to) => {
    const key = `${from || ""}::${to}::${text}`;
    if (translatedMap.has(key)) return translatedMap.get(key);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, from, to, context: "Medical chat UI" }),
      });
      if (!res.ok) return null;
      const j = await res.json();
      const translatedText =
        j && typeof j.translatedText === "string" ? j.translatedText : null;
      if (!translatedText) return null;
      setTranslatedMap((prev) => {
        const next = new Map(prev);
        next.set(key, translatedText);
        return next;
      });
      return translatedText;
    } catch {
      return null;
    }
  };

  const [uiMessagesTranslated, setUiMessagesTranslated] = useState([]);

  const patientContextForChat = buildPatientContextForChatFromSessionUser(patient);

  /**
   * useChat() keeps the first Chat instance and does not swap in a new transport when deps change.
   * A static body object would freeze chatMode at "unset" from the first render, routing all
   * requests to casual mode. Read latest intent/context from a ref inside body() each request.
   */
  const chatTransportBodyRef = useRef({
    chatLanguage,
    patientContextForChat,
    homeChatIntent,
    chatThreadId,
    patientId: patient?.id,
  });
  chatTransportBodyRef.current = {
    chatLanguage,
    patientContextForChat,
    homeChatIntent,
    chatThreadId,
    patientId: patient?.id,
  };

  /** Set true right before sendMessage when the user text should run the scheduling tool loop. */
  const schedulingAgentNextRequestRef = useRef(false);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        credentials: "include",
        body: () => {
          const s = chatTransportBodyRef.current;
          return buildChatApiTransportBody({
            chatLanguage: s.chatLanguage,
            patientContextForChat: s.patientContextForChat,
            homeChatIntent: s.homeChatIntent,
            chatThreadId: s.chatThreadId,
            patientId: s.patientId,
            schedulingAgent: schedulingAgentNextRequestRef.current,
            careAssistant: false,
          });
        },
      }),
    []
  );

  const {
    messages: chatMessages,
    sendMessage,
    setMessages: setChatMessages,
    status: chatStatus,
    error: chatError,
    clearError: clearChatError,
  } = useChat({
    transport,
  });

  const chatBusy = chatStatus === "submitted" || chatStatus === "streaming";

  const applyContinueFailureWelcome = useCallback(() => {
    try {
      const nextId = crypto.randomUUID();
      sessionStorage.setItem(threadStorageKey, nextId);
      setChatThreadId(nextId);
    } catch {
      setChatThreadId(crypto.randomUUID());
    }
    resumedChatIdRef.current = null;
    setHomeChatIntent(lockedHomeIntent);
    setChatMessages([]);
    triageIntentStartedRef.current = chatVariant === "triage";
    setPendingTriageDuration(null);
    setLocalMessages(buildOpeningMessagesFromTChat(tChat, patient, chatVariant, triageDurationOptions));
    clearDraft(chatVariant);
    lastDraftJsonRef.current = "";
    suppressDraftWriteRef.current = false;
  }, [
    patient,
    tChat,
    triageDurationOptions,
    setChatMessages,
    chatVariant,
    lockedHomeIntent,
    threadStorageKey,
  ]);

  useLayoutEffect(() => {
    const continueChatId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("continueChat")
        : null;

    if (continueChatId) {
      return;
    }

    if (sessionStatus === "loading") {
      return;
    }

    const pk = patientKeyFromUser(patient);
    const draft = readDraft(chatVariant);
    if (draft && draftMatchesPatient(draft, pk) && draftHasConversation(draft)) {
      const normalized =
        draft.homeChatIntent === "unset" ? "casual" : draft.homeChatIntent;
      if (normalized !== lockedHomeIntent) {
        clearDraft(chatVariant);
      } else {
        try {
          sessionStorage.setItem(threadStorageKey, draft.chatThreadId);
        } catch {
          /* ignore */
        }
        setChatThreadId(draft.chatThreadId);
        setHomeChatIntent(lockedHomeIntent);
        setChatMessages(deserializeChatMessagesForRestore(draft.chatMessages));
        setLocalMessages(
          draft.localMessages.map((m) => ({
            ...m,
            options: Array.isArray(m.options) ? m.options : undefined,
          }))
        );
        setSessionDocuments(
          Array.isArray(draft.sessionDocuments) ? draft.sessionDocuments : []
        );
        triageIntentStartedRef.current = lockedHomeIntent === "triage";
        setPendingTriageDuration(null);
        try {
          sessionStorage.removeItem(CARE_AGENT_PENDING_CHAT_STORAGE_KEY);
        } catch {
          /* ignore */
        }
        queueMicrotask(() => {
          suppressDraftWriteRef.current = false;
        });
        return;
      }
    }

    clearDraft(chatVariant);
    localStorage.removeItem("currentSymptoms");
    localStorage.removeItem("currentDoctorType");

    setHomeChatIntent(lockedHomeIntent);
    setChatMessages([]);
    setSessionDocuments([]);
    triageIntentStartedRef.current = chatVariant === "triage";
    setPendingTriageDuration(null);

    setLocalMessages(buildOpeningMessagesFromTChat(tChat, patient, chatVariant, triageDurationOptions));
    queueMicrotask(() => {
      suppressDraftWriteRef.current = false;
    });
    // Intentionally only patient/session identity — not tChat — so language changes do not wipe the thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patient, setChatMessages, sessionStatus, chatVariant, lockedHomeIntent, threadStorageKey]);

  useEffect(() => {
    const continueChatId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("continueChat")
        : null;
    if (continueChatId) return;
    if (sessionStatus === "loading") return;

    setLocalMessages((prev) => {
      if (prev.some((m) => m.sender === "user")) return prev;
      if (prev.length > 2) return prev;
      return buildOpeningMessagesFromTChat(tChat, patient, chatVariant, triageDurationOptions);
    });
  }, [tChat, triageDurationOptions, patient, sessionStatus, chatVariant]);

  useEffect(() => {
    const id = searchParams.get("continueChat");
    if (!id) return;
    if (sessionStatus === "loading") return;
    if (sessionStatus === "unauthenticated") {
      router.replace("/chat");
      return;
    }
    if (!patient?.id) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/chats/${encodeURIComponent(id)}`, {
          credentials: "include",
        });
        if (cancelled) return;
        if (!res.ok) {
          if (!cancelled) {
            router.replace("/chat");
            applyContinueFailureWelcome();
          }
          return;
        }
        const chat = await res.json();
        if (cancelled) return;
        if (!chat) {
          if (!cancelled) {
            router.replace("/chat");
            applyContinueFailureWelcome();
          }
          return;
        }

        const thread =
          chat.threadId && String(chat.threadId).length >= 8
            ? String(chat.threadId)
            : crypto.randomUUID();

        const uiMsgs = historyRowsToUiMessages(chat.messages || []);

        const sym = String(chat.symptoms || "").trim();
        const dt = String(chat.doctorType || "").trim();
        const nextIntent =
          sym.length > 20 || (dt && dt !== "General") ? "triage" : "casual";
        const landingPath = nextIntent === "triage" ? "/chat?triage=1" : "/chat";
        const landingThreadKey =
          nextIntent === "triage" ? "medbot_chat_thread_visit" : "medbot_chat_thread_chat";

        try {
          sessionStorage.setItem(landingThreadKey, thread);
        } catch {
          /* ignore */
        }

        const pk = patientKeyFromUser(patient);
        try {
          sessionStorage.removeItem(CARE_AGENT_PENDING_CHAT_STORAGE_KEY);
        } catch {
          /* ignore */
        }
        clearDraft("casual");
        clearDraft("triage");
        writeDraft(
          buildDraftSnapshot({
            patientKey: pk,
            chatThreadId: thread,
            homeChatIntent: nextIntent,
            localMessages: [],
            chatMessages: uiMsgs,
            sessionDocuments: Array.isArray(chat.documents) ? chat.documents : [],
          }),
          nextIntent === "triage" ? "triage" : "casual"
        );

        localStorage.removeItem("currentSymptoms");
        localStorage.removeItem("currentDoctorType");

        try {
          sessionStorage.setItem("medbot_resume_chat_api_id", id);
        } catch {
          /* ignore */
        }

        if (!cancelled) router.replace(landingPath);
      } catch {
        if (!cancelled) {
          router.replace("/chat");
          applyContinueFailureWelcome();
        }
      } finally {
        if (!cancelled) suppressDraftWriteRef.current = false;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, sessionStatus, patient?.id, patient, router, applyContinueFailureWelcome]);

  useEffect(() => {
    if (suppressDraftWriteRef.current) return;
    const pk = patientKeyFromUser(patient);
    const snapshot = buildDraftSnapshot({
      patientKey: pk,
      chatThreadId,
      homeChatIntent,
      localMessages,
      chatMessages,
      sessionDocuments,
    });
    const json = JSON.stringify(snapshot);
    if (json === lastDraftJsonRef.current) return;
    const t = setTimeout(() => {
      if (suppressDraftWriteRef.current) return;
      lastDraftJsonRef.current = json;
      writeDraft(snapshot, chatVariant);
    }, 400);
    return () => clearTimeout(t);
  }, [patient, chatThreadId, homeChatIntent, localMessages, chatMessages, chatVariant, sessionDocuments]);

  // Keep one row per chat message immediately (same length as chatMessages) so the UI never shows a stale/shorter tail while translating or streaming.
  useLayoutEffect(() => {
    const next = chatMessages.map((m, idx) => {
      const bubble = uiMessageToBubble(m);
      const id =
        m.id && String(m.id).length > 0 ? m.id : `chat-${idx}-${m.role || "unknown"}`;
      return {
        id,
        text: bubble.text,
        sender: bubble.sender,
        role: bubble.role,
        displayText: bubble.text || "",
        originalText: bubble.text || "",
      };
    });
    setUiMessagesTranslated(next);
  }, [chatMessages, chatLanguage]);

  useEffect(() => {
    const to = chatLanguage || "en";
    if (to === "en") return;
    if (chatBusy) return;

    let cancelled = false;
    const run = async () => {
      const next = [];
      for (let idx = 0; idx < chatMessages.length; idx++) {
        const m = chatMessages[idx];
        const bubble = uiMessageToBubble(m);
        const id =
          m.id && String(m.id).length > 0 ? m.id : `chat-${idx}-${m.role || "unknown"}`;
        if (!bubble.text) {
          next.push({
            id,
            text: bubble.text,
            sender: bubble.sender,
            role: bubble.role,
            displayText: bubble.text || "",
            originalText: bubble.text || "",
          });
          continue;
        }
        const translated = await translateText(bubble.text, "", to);
        if (cancelled) return;
        next.push({
          id,
          text: bubble.text,
          sender: bubble.sender,
          role: bubble.role,
          displayText: translated || bubble.text,
          originalText: bubble.text,
        });
      }
      if (!cancelled) setUiMessagesTranslated(next);
    };
    void run();
    return () => {
      cancelled = true;
    };
    // intentionally not depending on translatedMap to avoid loops
  }, [chatMessages, chatLanguage, chatBusy]);

  const handleBookAppointmentClick = async () => {
    if (bookingSummaryBusy) return;
    setBookingSummaryBusy(true);
    const fallback = (() => {
      try {
        return buildBookingSymptomsSummary(localMessages, chatMessages, {
          appendLastChatAssistant: homeChatIntent === 'triage',
        });
      } catch {
        return '';
      }
    })();

    let summary = fallback;
    const transcript = buildBookingTranscript(localMessages, chatMessages);
    if (transcript.length > 0) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 28_000);
      try {
        const res = await fetch('/api/booking-conversation-summary', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript }),
          signal: ctrl.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.summary === 'string' && data.summary.trim()) {
            summary = data.summary.trim();
          }
        }
      } catch (e) {
        console.warn('LLM booking summary failed; using heuristic summary', e);
      } finally {
        clearTimeout(timer);
      }
    }

    try {
      if (summary) {
        localStorage.setItem('currentSymptoms', summary);
        localStorage.setItem(
          'urgency',
          normalizeBookingUrgency(classifyUrgencyFromText(summary))
        );
      }
      if (chatThreadId) {
        try {
          localStorage.setItem('bookingChatThreadId', chatThreadId);
        } catch {
          /* ignore */
        }
      }
    } catch (e) {
      console.warn('Failed to persist symptoms for booking', e);
    }
    setBookingSummaryBusy(false);
    if (patient) {
      router.push('/patient/appointments/book');
      return;
    }
    let registerType = 'general-physician';
    if (pendingDiagnosis?.doctorType) {
      registerType = normalizeSpecialtySlug(pendingDiagnosis.doctorType);
    } else {
      try {
        const stored = localStorage.getItem('currentDoctorType');
        if (stored && String(stored).trim()) {
          registerType = normalizeSpecialtySlug(stored);
        }
      } catch {
        /* ignore */
      }
    }
    router.push(`/register?type=${encodeURIComponent(registerType)}`);
  };

  useEffect(() => {
    if (!chatError) return;
    setLocalMessages((prev) => [
      ...prev,
      {
        text: 'Unable to connect to triage AI. Please try again.',
        sender: 'bot',
      },
    ]);
    clearChatError();
  }, [chatError, clearChatError]);

  const [step, setStep] = useState("symptoms");
  // language | symptoms | vaccination_dob


  // Pain triage (LLM-driven yes/no steps via /api/triage-step)
  const [painLlmTriage, setPainLlmTriage] = useState(false);
  const [painLlmQaHistory, setPainLlmQaHistory] = useState([]);
  const [painLlmPendingQuestion, setPainLlmPendingQuestion] = useState("");
  const [triageSymptoms, setTriageSymptoms] = useState(null);

  const [postpartumTriage, setPostpartumTriage] = useState(null);
  const [postpartumAnswers, setPostpartumAnswers] = useState([]);
  const [postpartumTriageSymptoms, setPostpartumTriageSymptoms] = useState(null);

  const [mentalMode, setMentalMode] = useState(null); // "PHQ9" | "GAD7"
  const [mentalStep, setMentalStep] = useState(0);
  const [mentalAnswers, setMentalAnswers] = useState([]);

  // 🔹 NEW: Dynamic Triage State
  const [triageQuestions, setTriageQuestions] = useState([]);
  const [triageIndex, setTriageIndex] = useState(0);
  const [triageAnswers, setTriageAnswers] = useState([]);

  const messagesForRender = useMemo(
    () => [
      ...localMessages.map((m, i) => ({ ...m, rowKey: `local-${i}` })),
      ...uiMessagesTranslated.map((m) => ({
        text: m.displayText,
        sender: m.sender,
        originalText: m.originalText,
        rowKey: m.id,
      })),
    ],
    [localMessages, uiMessagesTranslated]
  );

  const [localInput, setLocalInput] = useState("");
  const setInput = (val) => {
    setLocalInput(val);
  };


  // Document upload states
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);

  // Sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);

  const pageWrapperRef = useRef(null);
  const chatMessagesRef = useRef(null);

  useLayoutEffect(() => {
    const el = chatMessagesRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [localMessages, chatMessages, uiMessagesTranslated, chatStatus]);

  const detectLanguage = (text) => detectChatLanguageKeyword(text);

  const handleLanguageChange = async (lang) => {
    if (!isIndianLanguageCode(lang)) return;
    const bundle = await resolveScriptedBundle(lang);

    setChatLanguage(lang);
    setHomeChatIntent(lockedHomeIntent);
    setLocalMessages((prev) => {
      const shouldRewriteOpening = !prev.some((m) => m.sender === "user");
      if (shouldRewriteOpening) {
        return buildOpeningMessagesFromBundle(bundle, patient, chatVariant);
      }
      return prev;
    });
  };

  const saveChat = async (symptoms, doctorType) => {
    if (!patient) return;

    const transcript = buildFullTranscriptForHistory(localMessages, chatMessages);
    const msgs =
      transcript.length > 0
        ? transcript
        : localMessages.map((m) => ({ text: m.text, sender: m.sender }));

    try {
      const rid = resumedChatIdRef.current;
      const url = rid ? `/api/chats/${encodeURIComponent(rid)}` : "/api/chats";
      const method = rid ? "PATCH" : "POST";
      const body = rid
        ? {
            symptoms,
            doctorType: doctorType || "General",
            messages: msgs,
            documents: sessionDocuments,
            threadId: chatThreadId,
          }
        : {
            patientId: patient.id,
            patientName: patient.name,
            symptoms,
            doctorType,
            localMessages: msgs,
            documents: sessionDocuments,
            threadId: chatThreadId,
          };

      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        let detail = `Request failed (${res.status})`;
        try {
          const j = await res.json();
          if (j && typeof j.error === "string") detail = j.error;
        } catch {
          /* ignore */
        }
        console.error("Failed to save chat:", detail);
      }
    } catch (error) {
      console.error("Failed to save chat:", error);
    }
  };

  /** Saves the current home thread (scripted + AI turns) so it appears in Chat history before starting over. */
  const persistThreadToHistoryBeforeNewChat = async () => {
    if (!patient?.id) return;

    const userInLocal = localMessages.some((m) => m.sender === "user");
    const userInAi = chatMessages.some(
      (m) => m.role === "user" && textFromUIMessageParts(m).trim()
    );
    if (!userInLocal && !userInAi) return;

    let summary = buildBookingSymptomsSummary(localMessages, chatMessages, {
      appendLastChatAssistant: homeChatIntent === 'triage',
    })?.trim();
    if (!summary) {
      const firstLocal = localMessages.find((m) => m.sender === "user");
      if (firstLocal?.text) summary = String(firstLocal.text).trim().slice(0, 500);
    }
    if (!summary) {
      const um = chatMessages.find((m) => m.role === "user");
      const t = um ? textFromUIMessageParts(um) : "";
      summary = t.trim().slice(0, 500) || "Medbot home chat";
    }

    const transcript = buildFullTranscriptForHistory(localMessages, chatMessages);

    let doctorType = "General";
    try {
      const dt = localStorage.getItem("currentDoctorType");
      if (dt) doctorType = dt;
    } catch {
      /* ignore */
    }

    try {
      const rid = resumedChatIdRef.current;
      const url = rid ? `/api/chats/${encodeURIComponent(rid)}` : "/api/chats";
      const method = rid ? "PATCH" : "POST";
      const payload = rid
        ? {
            symptoms: summary.slice(0, 500),
            doctorType,
            messages: transcript,
            documents: sessionDocuments,
            threadId: chatThreadId,
          }
        : {
            patientId: patient.id,
            patientName: patient.name,
            symptoms: summary.slice(0, 500),
            doctorType,
            localMessages: transcript,
            documents: sessionDocuments,
            threadId: chatThreadId,
          };

      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        let detail = `Request failed (${res.status})`;
        try {
          const j = await res.json();
          if (j && typeof j.error === "string") detail = j.error;
        } catch {
          /* ignore */
        }
        console.error("Failed to persist chat before new chat:", detail);
      }
    } catch (error) {
      console.error("Failed to persist chat before new chat:", error);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter") {
      handleSend();
    }
  };

  const startMentalHealthAssessment = (symptoms) => {
    const type = symptoms.toLowerCase().includes("anxiety") ? "GAD7" : "PHQ9";

    setMentalMode(type);
    setMentalStep(0);
    setMentalAnswers([]);

    setLocalMessages(prev => [
      ...prev,
      {
        text: `I’d like to ask you a few questions to understand how you’ve been feeling.
This is a short ${type} screening. Answer honestly.`,
        sender: "bot",
      },
      {
        text: type === "GAD7" ? GAD7[0] : PHQ9[0],
        sender: "bot",
        options: SCORE_OPTIONS,
      },
    ]);
  };

  const finishMentalAssessment = (answers, type) => {
    const score = answers.reduce((a, b) => a + b, 0);
    const interp =
      type === "PHQ9" ? interpretPhq9Total(score) : interpretGad7Total(score);
    const level = interp.level;

    fetch("/api/diagnose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        symptoms: `Mental health screening: ${type}, score ${score}, level ${level}`,
        language: chatLanguage,
        patientId: patient?.id ?? undefined,
        contact: emergencyContactForDiagnose(patient),
      }),
    });

    if (patient?.id) {
      void fetch("/api/mental-health-assessments", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: patient.id,
          type,
          score,
          level: interp.level,
          severity: interp.severity,
          answers,
        }),
      }).catch(() => {});
    }

    setLocalMessages(prev => [
      ...prev,
      {
        text: `${type} Screening Result

Score: ${score}
Level: ${level}

This is a screening result, not a diagnosis.`,
        sender: "bot",
      },
      {
        text: "Would you like to talk to a mental health professional?",
        sender: "bot",
        options: [
          { label: "Book Appointment", value: "mental_booking" },
        ],
      },
    ]);

    void (async () => {
      let doctors = [];
      try {
        const res = await fetch("/api/doctors?type=psychiatrist");
        const j = await res.json();
        doctors = Array.isArray(j.doctors) ? j.doctors : [];
      } catch {
        doctors = [];
      }
      setPendingDiagnosis({
        source: "mental",
        doctorType: "psychiatrist",
        doctors,
        symptoms: `Mental health screening: ${type} score ${score}`,
      });
    })();

    setMentalMode(null);
    setMentalStep(0);
    setMentalAnswers([]);
  };

  const buildPainTriageSymptomsForDiagnose = (chiefComplaint, qaHistory) => {
    const contextString = qaHistory
      .map((qa) => `Q: ${qa.question} A: ${qa.answerYes ? "Yes" : "No"}`)
      .join(". ");
    return contextString ? `${chiefComplaint} (${contextString})` : chiefComplaint;
  };

  const runPainLlmTriageCompletion = async (urgency, chiefComplaint, qaHistory) => {
    const symptomsPayload = buildPainTriageSymptomsForDiagnose(chiefComplaint, qaHistory);
    localStorage.setItem("urgency", urgency);
    if (urgency === "emergency") {
      setShowEmergency(true);
    }

    setLocalMessages((prev) => [
      ...prev.filter((m) => !m.typing),
      {
        text:
          urgency === "emergency"
            ? "Based on your answers, this may be a medical emergency."
            : "An urgent consultation with a clinician is recommended.",
        sender: "bot",
      },
      {
        text: "Analyzing your symptoms further...",
        sender: "bot",
        typing: true,
      },
    ]);

    try {
      const res = await fetch("/api/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symptoms: symptomsPayload,
          language: chatLanguage,
          patientId: patient?.id ?? undefined,
          contact: emergencyContactForDiagnose(patient),
          patientContext: patientContextForDiagnose(patient),
        }),
      });

      const data = await res.json();

      const summaryText =
        chatLanguage === "hi"
          ? `संभावित रोग / स्थिति:\n\n${data.summary}\n\nयह अंतिम चिकित्सा निदान नहीं है।`
          : chatLanguage === "mr"
            ? `संभाव्य आजार / स्थिती:\n\n${data.summary}\n\nहा अंतिम वैद्यकीय निदान नाही.`
            : chatLanguage === "ta"
              ? `சாத்தியமான நிலை:\n\n${data.summary}\n\nஇது இறுதி மருத்துவ முடிவு அல்ல.`
              : chatLanguage === "te"
                ? `సంభావ్య పరిస్థితి:\n\n${data.summary}\n\nఇది తుది వైద్య నిర్ధారణ కాదు.`
                : `Possible condition:\n\n${data.summary}\n\nThis is not a medical diagnosis.`;

      const bookQuestion =
        chatLanguage === "hi"
          ? "क्या आप डॉक्टर से परामर्श के लिए अपॉइंटमेंट बुक करना चाहेंगे?"
          : chatLanguage === "mr"
            ? "डॉक्टरकडे सल्ल्यासाठी अपॉइंटमेंट बुक करायची आहे का?"
            : chatLanguage === "ta"
              ? "மருத்துவருடன் ஆலோசனைக்கு நேரம்செலுத்த வேண்டுமா?"
              : chatLanguage === "te"
                ? "డాక్టర్‌ను సంప్రదించేందుకు అపాయింట్‌మెంట్ బుక్ చేయాలా?"
                : "Would you like to book a consultation with a doctor?";

      const bookOption = {
        label:
          chatLanguage === "hi"
            ? "अपॉइंटमेंट बुक करें"
            : chatLanguage === "mr"
              ? "अपॉइंटमेंट बुक करा"
              : chatLanguage === "ta"
                ? "நியமனம் பதிவு செய்யவும்"
                : chatLanguage === "te"
                  ? "అపాయింట్‌మెంట్ బుక్ చేయండి"
                  : "Book Appointment",
        value: "recommend_specialist",
      };

      const emergencyNoBookingText =
        chatLanguage === "hi"
          ? "संभावित आपात स्थिति के लिए ऑनलाइन अपॉइंटमेंट बुक न करें। यदि आप पहले से आपात सेवाओं से संपर्क नहीं कर चुके हैं, तो तुरंत कॉल करें या निकटतम आपातकालीन विभाग जाएं।"
          : chatLanguage === "mr"
            ? "संभाव्य आणीबाणीसाठी ऑनलाइन अपॉइंटमेंट बुक करू नका. जर तुम्ही आधीच आणीबाणी सेवांशी संपर्क केला नसेल तर लगेच कॉल करा किंवा जवळच्या आणीबाणी विभागात जा."
            : chatLanguage === "ta"
              ? "அவசரசிகிச்சை தேவைப்படக்கூடிய அறிகுறிகளுக்கு இணையத்தில் நேரம் பதிவு செய்ய வேண்டாம். நீங்கள் ஏற்கனவே அவசர சேவையை அழைக்கவில்லை என்றால், உடனே அழைக்கவும் அல்லது அருகிலுள்ள அவசரசிகிச்சைக்குச் செல்லவும்."
              : chatLanguage === "te"
                ? "అత్యవసర పరిస్థితుల కోసం ఆన్‌లైన్ అపాయింట్‌మెంట్ బుక్ చేయకండి. మీరు ఇప్పటికే అత్యవసర సేవలను సంప్రదించకపోతే, వెంటనే కాల్ చేయండి లేదా సమీప ఎమర్జెన్సీ విభాగానికి వెళ్లండి."
                : "Do not use online booking for symptoms that may need emergency care. If you are not already in touch with emergency services, call them now or go to the nearest emergency department.";

      if (urgency === "emergency") {
        setLocalMessages((prev) => [
          ...prev.filter((m) => !m.typing),
          { text: summaryText, sender: "bot" },
          { text: emergencyNoBookingText, sender: "bot" },
        ]);
      } else {
        setLocalMessages((prev) => [
          ...prev.filter((m) => !m.typing),
          { text: summaryText, sender: "bot" },
          {
            text: bookQuestion,
            sender: "bot",
            options: [bookOption],
          },
        ]);
        setPendingDiagnosis({
          source: "pain_triage",
          doctorType: data.doctorType,
          doctors: data.doctors,
          symptoms: symptomsPayload,
          diseaseInfo: data.summary,
        });
      }
    } catch {
      if (urgency === "emergency") {
        setLocalMessages((prev) => [
          ...prev.filter((m) => !m.typing),
          {
            text:
              "We could not finish the analysis right now. If your symptoms could be an emergency, call emergency services immediately. Do not rely on this app instead of emergency care.",
            sender: "bot",
          },
        ]);
      } else {
        setLocalMessages((prev) => [
          ...prev.filter((m) => !m.typing),
          {
            text:
              "Unable to analyze symptoms. When you are stable, you may book an urgent (non-emergency) visit with a doctor.",
            sender: "bot",
          },
        ]);
      }
    }

    setPainLlmTriage(false);
    setPainLlmQaHistory([]);
    setPainLlmPendingQuestion("");
    setTriageSymptoms(null);
    setLoading(false);
  };

  const handleOptionSelect = async (value) => {

    if (value === "intent_casual") {
      triageIntentStartedRef.current = false;
      setPendingTriageDuration(null);
      setHomeChatIntent("casual");
      setLocalMessages((prev) => [
        ...prev,
        { text: tChat("home_intent_casual"), sender: "user" },
        {
          text: tChat("intent_casual_reply"),
          sender: "bot",
        },
      ]);
      return;
    }

    if (value === "intent_triage") {
      if (triageIntentStartedRef.current) return;
      triageIntentStartedRef.current = true;
      setHomeChatIntent("triage");
      setLocalMessages((prev) => {
        const next = [
          ...prev,
          { text: tChat("home_intent_triage"), sender: "user" },
        ];
        if (patient?.surgeryType) {
          next.push({
            text: interpolate(tChat("triage_surgery_pain_prompt"), {
              surgeryType: patient.surgeryType,
            }),
            sender: "bot",
            options: [
              { label: tChat("triage_pain_mild"), value: "pain_mild" },
              { label: tChat("triage_pain_moderate"), value: "pain_moderate" },
              { label: tChat("triage_pain_severe"), value: "pain_severe" },
            ],
          });
        } else {
          next.push({
            text: tChat("intent_triage_duration_prompt"),
            sender: "bot",
            options: triageDurationOptions,
          });
        }
        return next;
      });
      return;
    }

    if (value === "pain_mild" || value === "pain_moderate" || value === "pain_severe") {
      const labelMap = {
        pain_mild: tChat("triage_pain_mild"),
        pain_moderate: tChat("triage_pain_moderate"),
        pain_severe: tChat("triage_pain_severe"),
      };
      setLocalMessages((prev) => [
        ...prev,
        { text: labelMap[value], sender: "user" },
        {
          text: tChat("triage_after_pain_duration_prompt"),
          sender: "bot",
          options: triageDurationOptions,
        },
      ]);
      return;
    }

    if (value === "triage_dur_days" || value === "triage_dur_weeks" || value === "triage_dur_months") {
      const labelMap = {
        triage_dur_days: tChat("triage_dur_days"),
        triage_dur_weeks: tChat("triage_dur_weeks"),
        triage_dur_months: tChat("triage_dur_months"),
      };
      const label = labelMap[value];
      setPendingTriageDuration(label);
      setLocalMessages((prev) => [
        ...prev,
        { text: label, sender: "user" },
        {
          text: tChat("triage_ask_main_symptom"),
          sender: "bot",
        },
      ]);
      return;
    }

    if (value === "triage_dur_skip") {
      setLocalMessages((prev) => [
        ...prev,
        { text: tChat("triage_dur_skip"), sender: "user" },
        {
          text: tChat("triage_skip_symptom_prompt"),
          sender: "bot",
        },
      ]);
      return;
    }

    if (value === "chronic_tracking" && !patient) {
      setLocalMessages(prev => [
        ...prev,
        {
          text: "Please login to monitor your condition.",
          sender: "bot",
          options: [
            { label: "Login / Register", value: "login_redirect" },
          ],
        },
      ]);
      return;
    }


    // 🧠 Mental health screening flow
    if (mentalMode && typeof value === "number") {
      const newAnswers = [...mentalAnswers, value];
      setMentalAnswers(newAnswers);

      const questions = mentalMode === "GAD7" ? GAD7 : PHQ9;
      const nextStep = mentalStep + 1;

      if (nextStep < questions.length) {
        setMentalStep(nextStep);
        setLocalMessages(prev => [
          ...prev,
          {
            text: questions[nextStep],
            sender: "bot",
            options: SCORE_OPTIONS,
          },
        ]);
      } else {
        finishMentalAssessment(newAnswers, mentalMode);
      }
      return;
    }

    // 🩺 Chronic follow-up booking
    if (value === "chronic_booking" && pendingDiagnosis?.source === "chronic") {
      localStorage.setItem("urgency", "routine");
      localStorage.setItem("currentSymptoms", pendingDiagnosis.symptoms);

      router.push(`/register?type=${pendingDiagnosis.doctorType}`);
      return;
    }

    // 📊 Chronic tracking → Monitoring page
    if (value === "chronic_tracking") {
      router.push("/patient/monitor");
      return;
    }

    if (value === "chronic_ai_guidance" && pendingDiagnosis?.source === "chronic") {
      const { symptoms, condition } = pendingDiagnosis;
      setLocalMessages((prev) => [
        ...prev,
        {
          text: "Ask AI about my symptoms (with my chronic care context)",
          sender: "user",
        },
      ]);
      setPendingDiagnosis(null);
      setHomeChatIntent("triage");
      const urgency = classifyUrgencyFromText(symptoms);
      localStorage.setItem("urgency", urgency);
      if (urgency === "emergency") setShowEmergency(true);
      schedulingAgentNextRequestRef.current = false;
      await sendMessage({
        text: `[Chronic condition: ${condition}] ${symptoms}`,
      });
      return;
    }

    //for pedia booking
    if (value === "book_vaccine") {
      router.push("/register?type=pediatrician");
      return;
    }

    // Postpartum structured triage (yes = red flag)
    if (value === "pp_yes" || value === "pp_no") {
      const answer = value === "pp_yes";
      const userLabel = answer ? tChat("chat_yes") : tChat("chat_no");
      setLocalMessages((prev) => [...prev, { text: userLabel, sender: "user" }]);
      const newAnswers = [...postpartumAnswers, answer];
      setPostpartumAnswers(newAnswers);

      const nextStep = postpartumTriage.step + 1;
      const ppQs = getPostpartumQuestions(chatLanguage);

      if (nextStep < ppQs.length) {
        setPostpartumTriage({ step: nextStep });
        setLocalMessages((prev) => [
          ...prev,
          {
            text: ppQs[nextStep],
            sender: "bot",
            options: postpartumYesNoOptions,
          },
        ]);
      } else {
        const redFlagCount = newAnswers.filter(Boolean).length;
        const urgency = redFlagCount >= 1 ? "emergency" : "urgent";
        localStorage.setItem("urgency", urgency);
        if (urgency === "emergency") setShowEmergency(true);

        const sx = postpartumTriageSymptoms;
        setLocalMessages((prev) => [
          ...prev,
          {
            text:
              urgency === "emergency"
                ? "Based on your answers, you may have postpartum warning signs that need emergency care."
                : "Your answers suggest you should speak with a clinician soon about your recovery.",
            sender: "bot",
          },
          { text: "Analyzing your symptoms further...", sender: "bot", typing: true },
        ]);

        try {
          const res = await fetch("/api/diagnose", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              symptoms: sx,
              language: chatLanguage,
              patientId: patient?.id ?? undefined,
              contact: emergencyContactForDiagnose(patient),
              patientContext: patientContextForDiagnose(patient),
            }),
          });
          const data = await res.json();

          const summaryText =
            chatLanguage === "hi"
              ? `संभावित रोग / स्थिति:\n\n${data.summary}\n\nयह अंतिम चिकित्सा निदान नहीं है।`
              : `Possible condition:\n\n${data.summary}\n\nThis is not a medical diagnosis.`;

          const bookQuestion =
            chatLanguage === "hi"
              ? "क्या आप डॉक्टर से परामर्श के लिए अपॉइंटमेंट बुक करना चाहेंगे?"
              : "Would you like to book a consultation with a doctor?";

          const bookOption = {
            label: chatLanguage === "hi" ? "अपॉइंटमेंट बुक करें" : "Book Appointment",
            value: "recommend_specialist",
          };

          const emergencyNoBookingPp =
            chatLanguage === "hi"
              ? "संभावित प्रसवोत्तर आपात स्थिति के लिए ऑनलाइन अपॉइंटमेंट बुक न करें। तुरंत आपात सेवाओं से संपर्क करें या निकटतम आपातकालीन विभाग जाएं।"
              : "Do not use online booking for a possible postpartum emergency. Contact emergency services or go to the nearest emergency department now.";

          if (urgency === "emergency") {
            setLocalMessages((prev) => [
              ...prev.filter((m) => !m.typing),
              { text: summaryText, sender: "bot" },
              { text: emergencyNoBookingPp, sender: "bot" },
            ]);
          } else {
            setLocalMessages((prev) => [
              ...prev.filter((m) => !m.typing),
              { text: summaryText, sender: "bot" },
              { text: bookQuestion, sender: "bot", options: [bookOption] },
            ]);
            setPendingDiagnosis({
              source: "postpartum",
              doctorType: data.doctorType,
              doctors: data.doctors,
              symptoms: sx,
              diseaseInfo: data.summary,
            });
          }
        } catch {
          setLocalMessages((prev) => [
            ...prev.filter((m) => !m.typing),
            {
              text:
                urgency === "emergency"
                  ? "We could not finish the analysis. If you have severe bleeding, high fever, breathing problems, or similar symptoms, seek emergency care now."
                  : "Unable to analyze symptoms right now. When you can, contact your maternity provider or book an urgent visit.",
              sender: "bot",
            },
          ]);
        }

        setPostpartumTriage(null);
        setPostpartumAnswers([]);
        setPostpartumTriageSymptoms(null);
      }
      return;
    }

    // Pain triage (LLM next question via /api/triage-step)
    if (value === "pain_yes" || value === "pain_no") {
      if (!painLlmTriage || !triageSymptoms || !painLlmPendingQuestion) {
        return;
      }

      const answer = value === "pain_yes";
      const userLabel = answer ? tChat("chat_yes") : tChat("chat_no");
      const pendingQ = painLlmPendingQuestion;
      const newHistory = [...painLlmQaHistory, { question: pendingQ, answerYes: answer }];

      setPainLlmQaHistory(newHistory);
      setLocalMessages((prev) => [...prev, { text: userLabel, sender: "user" }]);

      setLoading(true);
      setLocalMessages((prev) => [
        ...prev,
        { text: "One moment…", sender: "bot", typing: true },
      ]);

      try {
        const res = await fetch("/api/triage-step", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chiefComplaint: triageSymptoms,
            language: chatLanguage,
            qaHistory: newHistory,
            patientContext: patientContextForDiagnose(patient),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "triage-step failed");
        }

        setLocalMessages((prev) => prev.filter((m) => !m.typing));

        if (data.phase === "done") {
          await runPainLlmTriageCompletion(data.urgency, triageSymptoms, newHistory);
        } else if (data.phase === "ask" && data.question) {
          setPainLlmPendingQuestion(data.question);
          setLocalMessages((prev) => [
            ...prev,
            {
              text: data.question,
              sender: "bot",
              options: painTriageYesNoOptions,
            },
          ]);
          setLoading(false);
        } else {
          await runPainLlmTriageCompletion("urgent", triageSymptoms, newHistory);
        }
      } catch {
        setLocalMessages((prev) => [
          ...prev.filter((m) => !m.typing),
          {
            text: PAIN_TRIAGE_FALLBACK_QUESTION,
            sender: "bot",
            options: painTriageYesNoOptions,
          },
        ]);
        setPainLlmPendingQuestion(PAIN_TRIAGE_FALLBACK_QUESTION);
        setLoading(false);
      }

      return;
    }

    // 🔹 NEW: Specialist confirmation
    if (value === "recommend_specialist" && pendingDiagnosis) {
      const { doctorType, doctors, symptoms, source } = pendingDiagnosis;

      // 🔒 FINAL SAFETY OVERRIDE
      let finalSymptoms = symptoms;

      if (source === "mental") {
        finalSymptoms = symptoms; // mental screening text
      }

      if (source === "physical" || source === "document_analysis") {
        finalSymptoms = symptoms;
      }

      if (source === "pain_triage" && !reportsPhysicalPain(symptoms || "")) {
        return;
      }

      if (source === "postpartum" && !hasPostpartumCue(symptoms || "")) {
        return;
      }

      const safeDoctorType = doctorType || "general-physician";
      const safeDoctors = Array.isArray(doctors) ? doctors : [];

      setLocalMessages(prev => [
        ...prev,
        {
          text: `Recommended specialist: ${safeDoctorType.replace("-", " ")}`,
          sender: "bot",
        },
        {
          text: safeDoctors.length
            ? `Available doctors:\n${safeDoctors
              .map(d => `• ${d.name} (${d.specialization})`)
              .join("\n")}`
            : "No doctors are available right now. You can still proceed with booking.",
          sender: "bot",
        },
      ]);

      await saveChat(finalSymptoms, safeDoctorType);

      localStorage.removeItem("currentSymptoms");
      localStorage.setItem("currentSymptoms", finalSymptoms);
      localStorage.removeItem("currentDoctorType");
      localStorage.setItem("currentDoctorType", safeDoctorType);


      if (patient) {
        // logged-in user → go to booking
        setTimeout(() => {
          router.push(`/register?type=${safeDoctorType}`);
        }, 2000);
      } else {
        // not logged in → show login message
        setLocalMessages(prev => [
          ...prev,
          {
            text:
              chatLanguage === "hi"
                ? "अपॉइंटमेंट बुक करने के लिए कृपया लॉगिन या रजिस्टर करें।"
                : chatLanguage === "mr"
                  ? "अपॉइंटमेंट बुक करण्यासाठी कृपया लॉगिन किंवा नोंदणी करा."
                  : chatLanguage === "ta"
                    ? "அப்பாயிண்ட்மெண்ட் பதிவு செய்ய தயவுசெய்து உள்நுழையவும் அல்லது பதிவு செய்யவும்."
                    : chatLanguage === "te"
                      ? "అపాయింట్‌మెంట్ బుక్ చేయడానికి దయచేసి లాగిన్ లేదా నమోదు చేయండి."
                      : "Please login or register to book an appointment.",
            sender: "bot",
            options: [
              {
                label:
                  chatLanguage === "hi"
                    ? "लॉगिन / रजिस्टर"
                    : chatLanguage === "mr"
                      ? "लॉगिन / नोंदणी"
                      : chatLanguage === "ta"
                        ? "உள்நுழை / பதிவு"
                        : chatLanguage === "te"
                          ? "లాగిన్ / నమోదు"
                          : "Login / Register",
                value: "login_redirect",
              },
            ],
          },
        ]);
      }


      setPendingDiagnosis(null);
      return;
    }

    // 🔹 Language selection (existing logic)
    if (step === "language") {
      void (async () => {
        try {
          if (!isIndianLanguageCode(value)) return;
          const bundle = await resolveScriptedBundle(value);
          setChatLanguage(value);
          setStep("symptoms");
          setHomeChatIntent(lockedHomeIntent);
          setLocalMessages((prev) => {
            const shouldRewriteOpening = !prev.some((m) => m.sender === "user");
            if (shouldRewriteOpening) {
              return buildOpeningMessagesFromBundle(bundle, patient, chatVariant);
            }
            return prev;
          });
        } catch (e) {
          console.error(e);
        }
      })();
      return;
    }


    if (value === "track_readings") {
      router.push('/patient/monitor');
      // Optionally provide a message
      setLocalMessages(prev => [...prev, { text: "Opening your health monitor...", sender: "bot" }]);
      return;
    }

    if (value === "mental_booking") {
      router.push("/register?type=psychiatrist");
      return;
    }



    // 🔐 Login / Register redirect from chatbot
    if (value === "login_redirect") {
      router.push("/patient/register");
      return;
    }


  };

  const localizeDiseaseText = (text, lang) => {
    const safeText =
      typeof text === "string" && text.trim().length > 0
        ? text
        : lang === "hi"
          ? "लक्षणों के आधार पर स्पष्ट रोग निर्धारित नहीं किया जा सका।"
          : "Based on the symptoms, a clear condition could not be determined.";

    if (lang === "hi") {
      return `🦠 संभावित रोग / स्थिति:\n\n${safeText}\n\n⚠️ यह अंतिम चिकित्सा निदान नहीं है।`;
    }

    return `🦠 Possible condition:\n\n${safeText}\n\n⚠️ This is not a medical diagnosis.`;
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type
      const validTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
      if (!validTypes.includes(file.type)) {
        alert('Please upload a PDF or image file (JPG, PNG)');
        return;
      }

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        alert('File size must be less than 10MB');
        return;
      }

      setSelectedFile(file);
    }
  };

  const handleUploadDocument = async () => {
    if (!selectedFile) {
      alert('Please select a file first');
      return;
    }

    setUploadingFile(true);
    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await fetch('/api/analyze-document', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        // Add analysis to chat
        setLocalMessages(prev => [
          ...prev,
          { text: `📄 Uploaded: ${selectedFile.name}`, sender: 'user' },
          { text: data.analysis, sender: 'bot' }
        ]);

        // Track document
        setSessionDocuments(prev => [...prev, {
          name: selectedFile.name,
          type: selectedFile.type.includes('pdf') ? 'pdf' : 'image',
          url: '#' // Placeholder
        }]);

        if (data.specialist) {
          const specKey = normalizeSpecialtySlug(data.specialist);
          let availableDoctors = [];
          try {
            const docRes = await fetch(`/api/doctors?type=${encodeURIComponent(specKey)}`);
            const docData = await docRes.json();
            availableDoctors = Array.isArray(docData.doctors) ? docData.doctors : [];
          } catch {
            availableDoctors = [];
          }

          setPendingDiagnosis({
            source: "document_analysis",
            doctorType: specKey,
            doctors: availableDoctors,
            symptoms: `Document Analysis: ${selectedFile.name}`
          });

          setLocalMessages(prev => [
            ...prev,
            {
              text: `Based on the analysis, I recommend consulting a **${data.specialist}**. Would you like to check availability?`,
              sender: "bot",
              options: [
                { label: "Book Appointment", value: "recommend_specialist" }
              ]
            }
          ]);
        }

        // Close modal and reset
        setShowUploadModal(false);
        setSelectedFile(null);
      } else {
        alert(data.error || 'Failed to analyze document');
      }
    } catch (error) {
      console.error('Upload error:', error);
      alert('Failed to upload document. Please try again.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSend = async () => {

    if (loading || chatBusy) return;

    // STEP 1: Language selection (UNCHANGED)

    if (step === "language") {
      const lang = detectLanguage(localInput);

      if (!lang) {
        setLocalMessages((prev) => [
          ...prev,
          { text: tChat("chat_invalid_language"), sender: "bot" },
        ]);
      } else {
        const bundle = await resolveScriptedBundle(lang);

        setChatLanguage(lang);
        setStep("symptoms");

        setHomeChatIntent(lockedHomeIntent);
        triageIntentStartedRef.current = chatVariant === "triage";
        setPendingTriageDuration(null);
        const noUserYet = !localMessages.some((m) => m.sender === "user");
        const welcome = buildOpeningMessagesFromBundle(bundle, patient, chatVariant);
        setLocalMessages(
          noUserYet
            ? [{ text: localInput, sender: "user" }, ...welcome]
            : [
                ...localMessages,
                { text: localInput, sender: "user" },
                ...welcome,
              ]
        );
      }

      setInput("");
      return;
    }

    // STEP 2: Symptoms → AI
    if (!localInput.trim() || loading || chatBusy) return;

    const userInput = localInput.trim();

    // 🚸 1️⃣ HANDLE DOB FIRST
    if (step === "vaccination_dob") {
      const dobRegex = /^\d{2}-\d{2}-\d{4}$/;

      if (!dobRegex.test(userInput)) {
        setLocalMessages(prev => [
          ...prev,
          {
            text:
              chatLanguage === "hi"
                ? "कृपया सही प्रारूप में तारीख डालें (DD-MM-YYYY)।"
                : "Please enter DOB in DD-MM-YYYY format.",
            sender: "bot",
          },
        ]);
        return;
      }

      localStorage.setItem("childDOB", userInput);

      const dueVaccines = getDueVaccinesFromDobDDMMYYYY(userInput);
      localStorage.setItem("vaccinesDue", JSON.stringify(dueVaccines));

      setLocalMessages(prev => [
        ...prev,
        { text: userInput, sender: "user" },
        {
          text:
            dueVaccines.length > 0
              ? `💉 Vaccines due:\n${dueVaccines
                .map((v) => `• ${v.name}${v.dose ? ` (${v.dose})` : ""}`)
                .join("\n")}`
              : "✅ No vaccines due yet.",
          sender: "bot",
        },
        {
          text: "Would you like to book a vaccination appointment?",
          sender: "bot",
          options: [
            { label: "Yes", value: "book_vaccine" },
            { label: "Later", value: "cancel_vaccine" },
          ],
        },
      ]);

      setStep("symptoms");
      setInput("");
      return;
    }

    const vaccinationKeywords = [
      "vaccination",
      "vaccine",
      "immunization",
      "baby vaccine",
      "child vaccination",
    ];

    if (vaccinationKeywords.some(k => localInput.toLowerCase().includes(k))) {
      setLocalMessages(prev => [
        ...prev,
        {
          text:
            chatLanguage === "hi"
              ? "कृपया बच्चे की जन्म तिथि बताएं (DD-MM-YYYY)।"
              : chatLanguage === "mr"
                ? "कृपया बाळाची जन्मतारीख सांगा (DD-MM-YYYY)."
                : chatLanguage === "ta"
                  ? "குழந்தையின் பிறந்த தேதியை கூறவும் (DD-MM-YYYY)."
                  : chatLanguage === "te"
                    ? "దయచేసి పిల్లల పుట్టిన తేదీ చెప్పండి (DD-MM-YYYY)."
                    : "Please tell the child’s date of birth (DD-MM-YYYY).",
          sender: "bot",
        },
      ]);

      setStep("vaccination_dob");
      setInput("");
      return;
    }

    const userSymptoms = userInput;

    let effectiveSymptoms = userSymptoms;
    const durationHold = pendingTriageDuration;
    if (durationHold != null && homeChatIntent === "triage") {
      setPendingTriageDuration(null);
      effectiveSymptoms = `Symptom duration: ${durationHold}. Main concern: ${userSymptoms}`;
    }

    setInput("");

    if (!reportsPhysicalPain(effectiveSymptoms)) {
      setTriageSymptoms(null);
    }

    // 🩺 CHRONIC DISEASE FLOW (before AI triage chat; acute phrases fall through to normal triage)
    const { condition: chronicCondition } = shouldTriggerChronicCareFlow(userSymptoms);

    if (chronicCondition) {
      const plan = CHRONIC_CARE_PLANS[chronicCondition];

      setLocalMessages(prev => [
        ...prev,
        { text: userSymptoms, sender: "user" },
        {
          text: `🩺 It looks like you may be managing a chronic condition.

📌 Condition: ${chronicCondition.toUpperCase()}`,
          sender: "bot",
        },
        {
          text: `📋 ${plan.title}

🎯 Goals:
${plan.goals.map(g => `• ${g}`).join("\n")}

🥗 Lifestyle:
${plan.lifestyle.map(l => `• ${l}`).join("\n")}

📊 Monitoring:
${plan.monitoring.map(m => `• ${m}`).join("\n")}`,
          sender: "bot",
        },
        {
          text: "What would you like to do next?",
          sender: "bot",
          options: [
            { label: "Book follow-up", value: "chronic_booking" },
            { label: "Track readings", value: "chronic_tracking" },
            { label: "Ask AI about symptoms", value: "chronic_ai_guidance" },
          ],
        },
      ]);

      setPendingDiagnosis({
        source: "chronic",
        condition: chronicCondition,
        doctorType: plan.specialist,
        symptoms: userSymptoms,
      });

      // ✅ STORE chronic disease context for monitoring page
      localStorage.setItem(
        "activeChronicDisease",
        JSON.stringify({
          disease: chronicCondition, // diabetes | hypertension | asthma
          detectedAt: new Date().toISOString(),
          source: "chatbot",
        })
      );


      return; // ⛔ STOP normal RAG flow
    }



    const isMentalHealthQuery = (text) => {
      const t = text.toLowerCase();
      return [
        "anxiety",
        "depression",
        "stress",
        "panic",
        "sad",
        "hopeless",
        "sleep problem",
        "overthinking",
        "mental",
      ].some(k => t.includes(k));
    };

    if (isMentalHealthQuery(userSymptoms) && !reportsPhysicalPain(effectiveSymptoms)) {
      setLocalMessages((prev) => [...prev, { text: userSymptoms, sender: "user" }]);
      startMentalHealthAssessment(userSymptoms);
      return;
    }

    // 🧠 Mental health assessment input handler (if needed for text input, currently options only)

    // 🔹 DYNAMIC TRIAGE ANSWER HANDLING
    if (triageQuestions.length > 0) {
      setLocalMessages((prev) => [...prev, { text: userSymptoms, sender: "user" }]);
      const currentQuestion = triageQuestions[triageIndex];
      const answer = userSymptoms; // Input is the answer

      const updatedAnswers = [...triageAnswers, { q: currentQuestion, a: answer }];
      setTriageAnswers(updatedAnswers);

      const nextIndex = triageIndex + 1;

      if (nextIndex < triageQuestions.length) {
        setTriageIndex(nextIndex);
        setLocalMessages(prev => [
          ...prev,
          { text: triageQuestions[nextIndex], sender: "bot" }
        ]);
      } else {
        // ✅ All questions answered -> Final Diagnosis
        setTriageQuestions([]); // Clear triage mode
        setTriageIndex(0);

        // Construct combined context
        const contextString = updatedAnswers.map(qa => `Q: ${qa.q} A: ${qa.a}`).join(". ");
        const finalSymptomQuery = `${triageSymptoms} (${contextString})`;

        setLoading(true);
        setLocalMessages(prev => [
          ...prev,
          { text: "Thanks. Analyzing all details now...", sender: "bot", typing: true }
        ]);

        // Call API again with full context
        try {
          const res = await fetch("/api/diagnose", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              symptoms: finalSymptomQuery,
              language: chatLanguage,
              patientId: patient?.id ?? undefined,
              contact: emergencyContactForDiagnose(patient),
              patientContext: patientContextForDiagnose(patient),
            }),
          });
          const data = await res.json();

          if (data.detected_conditions && data.detected_conditions.length > 0 && patient) {
            // ... (Auto-save logic omitted for brevity in this specific block, can be same as main flow) ...
          }

          const summaryLine =
            chatLanguage === "hi"
              ? `संभावित निदान:\n\n${data.summary}`
              : `Possible condition:\n\n${data.summary}`;

          if (data.urgency === "emergency") {
            setShowEmergency(true);
            setLocalMessages((prev) => [
              ...prev.filter((m) => !m.typing),
              { text: summaryLine, sender: "bot" },
              {
                text:
                  "This may be an emergency. Seek emergency care now; do not use online booking for this.",
                sender: "bot",
              },
            ]);
          } else {
            setLocalMessages((prev) => [
              ...prev.filter((m) => !m.typing),
              { text: summaryLine, sender: "bot" },
              {
                text: "Would you like to book a consultation?",
                sender: "bot",
                options: [
                  { label: "Book Appointment", value: "recommend_specialist" },
                ],
              },
            ]);

            setPendingDiagnosis({
              source: "dynamic_triage",
              doctorType: data.doctorType,
              doctors: data.doctors,
              symptoms: finalSymptomQuery,
              diseaseInfo: data.summary,
            });
          }
        } catch {
          setLocalMessages((prev) => [
            ...prev.filter((m) => !m.typing),
            { text: "Error finishing diagnosis.", sender: "bot" },
          ]);
        } finally {
          setLoading(false);
        }
      }

      setInput("");
      return;
    }


    // 🛑 Block RAG while mental assessment is active
    if (mentalMode) {
      setLocalMessages((prev) => [...prev, { text: userSymptoms, sender: "user" }]);
      return;
    }

    // Postpartum triage (structured) — skipped when user reports physical pain (LLM pain triage handles it)
    if (
      !painLlmTriage &&
      !postpartumTriage &&
      !reportsPhysicalPain(effectiveSymptoms) &&
      hasPostpartumCue(effectiveSymptoms)
    ) {
      setLocalMessages((prev) => [...prev, { text: userSymptoms, sender: "user" }]);
      setPostpartumTriageSymptoms(effectiveSymptoms);
      setPostpartumTriage({ step: 0 });
      setPostpartumAnswers([]);
      setLocalMessages((prev) => [
        ...prev,
        {
          text: getPostpartumQuestions(chatLanguage)[0],
          sender: "bot",
          options: postpartumYesNoOptions,
        },
      ]);
      setInput("");
      return;
    }

    // Pain triage trigger (LLM-driven yes/no for any reported physical pain)
    if (reportsPhysicalPain(effectiveSymptoms) && !painLlmTriage) {
      setTriageSymptoms(effectiveSymptoms);
      setPainLlmTriage(true);
      setPainLlmQaHistory([]);
      setPainLlmPendingQuestion("");
      setLoading(true);
      setLocalMessages((prev) => [
        ...prev,
        { text: effectiveSymptoms, sender: "user" },
        { text: "One moment…", sender: "bot", typing: true },
      ]);
      setInput("");

      try {
        const res = await fetch("/api/triage-step", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chiefComplaint: effectiveSymptoms,
            language: chatLanguage,
            qaHistory: [],
            patientContext: patientContextForDiagnose(patient),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "triage-step failed");
        }

        setLocalMessages((prev) => prev.filter((m) => !m.typing));

        if (data.phase === "done") {
          await runPainLlmTriageCompletion(data.urgency, effectiveSymptoms, []);
        } else if (data.phase === "ask" && data.question) {
          setPainLlmPendingQuestion(data.question);
          setLocalMessages((prev) => [
            ...prev,
            {
              text: data.question,
              sender: "bot",
              options: painTriageYesNoOptions,
            },
          ]);
          setLoading(false);
        } else {
          await runPainLlmTriageCompletion("urgent", effectiveSymptoms, []);
        }
      } catch {
        setLocalMessages((prev) => [
          ...prev.filter((m) => !m.typing),
          {
            text: PAIN_TRIAGE_FALLBACK_QUESTION,
            sender: "bot",
            options: painTriageYesNoOptions,
          },
        ]);
        setPainLlmPendingQuestion(PAIN_TRIAGE_FALLBACK_QUESTION);
        setLoading(false);
      }

      return;
    }

    const urgency = classifyUrgencyFromText(effectiveSymptoms);
    localStorage.setItem("urgency", urgency);

    if (urgency === "emergency") {
      setShowEmergency(true);
    }

    schedulingAgentNextRequestRef.current = userMessageImpliesSchedulingIntent(effectiveSymptoms);
    await sendMessage({ text: effectiveSymptoms });

  };

  const handleSendRef = useRef(/** @type {() => Promise<void>} */ (async () => {}));
  handleSendRef.current = handleSend;

  const carePendingFromHubHandledRef = useRef(false);
  useEffect(() => {
    if (chatVariant !== "casual") return;
    if (sessionStatus === "loading") return;
    if (searchParams.get("continueChat")) return;
    if (carePendingFromHubHandledRef.current) return;

    let pending = "";
    try {
      pending = sessionStorage.getItem(CARE_AGENT_PENDING_CHAT_STORAGE_KEY) || "";
      if (pending) sessionStorage.removeItem(CARE_AGENT_PENDING_CHAT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    const trimmed = pending.trim();
    if (!trimmed) return;

    carePendingFromHubHandledRef.current = true;
    setLocalInput(trimmed);
    queueMicrotask(() => {
      void handleSendRef.current();
    });
  }, [chatVariant, sessionStatus, searchParams]);

  const resetChatToFresh = async (saveToHistory) => {
    if (saveToHistory) {
      await persistThreadToHistoryBeforeNewChat();
    }

    resumedChatIdRef.current = null;
    clearDraft(chatVariant);
    lastDraftJsonRef.current = "";

    try {
      const nextId = crypto.randomUUID();
      sessionStorage.setItem(threadStorageKey, nextId);
      setChatThreadId(nextId);
    } catch {
      setChatThreadId(crypto.randomUUID());
    }
    setChatMessages([]);
    clearChatError();
    localStorage.removeItem("currentSymptoms");
    localStorage.removeItem("currentDoctorType");
    localStorage.removeItem("urgency");
    triageIntentStartedRef.current = chatVariant === "triage";
    setPendingTriageDuration(null);
    setHomeChatIntent(lockedHomeIntent);
    setPendingDiagnosis(null);
    setPainLlmTriage(false);
    setPainLlmQaHistory([]);
    setPainLlmPendingQuestion("");
    setTriageSymptoms(null);
    setPostpartumTriage(null);
    setPostpartumAnswers([]);
    setPostpartumTriageSymptoms(null);
    setMentalMode(null);
    setMentalStep(0);
    setMentalAnswers([]);
    setTriageQuestions([]);
    setTriageIndex(0);
    setTriageAnswers([]);
    setStep("symptoms");
    setLoading(false);
    setLocalMessages(
      buildOpeningMessagesFromTChat(tChat, patient, chatVariant, triageDurationOptions)
    );
    setSessionDocuments([]);
    setLocalInput("");
  };

  const handleNewConversation = async () => {
    await resetChatToFresh(true);
  };

  const handleClearChat = () => {
    if (typeof window !== "undefined" && !window.confirm(tChat("clear_chat_confirm"))) {
      return;
    }
    void resetChatToFresh(false);
  };

  const handleLogout = async () => {
    // Clear auth via NextAuth
    await signOut({ callbackUrl: "/" });

    resumedChatIdRef.current = null;
    clearDraft("casual");
    clearDraft("triage");
    lastDraftJsonRef.current = "";

    // Optional: keep language OR reset it (your choice)
    // localStorage.removeItem("lang");

    // Reset states
    setChatLanguage("en");
    setStep("language");
    setPendingDiagnosis(null);
    setInput("");
    setLoading(false);
    setHomeChatIntent(lockedHomeIntent);
    setPendingTriageDuration(null);

    // Reset chat localMessages to initial state
    setChatMessages([]);
    setLocalMessages([
      { text: "Hello! Welcome to medbot.", sender: "bot" },
      {
        text: t("select_language"),
        sender: "bot",
        useDropdown: true,
      },
    ]);
  };

  const renderMainChatPanel = () => (
    <>
          {/* Patient Info Bar */}
          <div className="patient-bar">
            {patient ? (
              <>
                <div className="patient-info">
                  <span className="patient-name">Welcome, {patient.name}</span>
                </div>
                <div className="patient-actions">
                  {typeof onExitToCareAssistant === "function" && chatVariant === "triage" ? (
                    <button type="button" className="btn btn-secondary" onClick={onExitToCareAssistant}>
                      Back to care assistant
                    </button>
                  ) : null}
                  <LanguageDropdown
                    onSelect={handleLanguageChange}
                    selectedLanguage={chatLanguage}
                  />
                  <button
                    type="button"
                    onClick={() => void handleNewConversation()}
                    className="btn btn-secondary"
                    title={
                      patient
                        ? "Save this conversation to Chat history and start a fresh chat"
                        : "Start a fresh chat (sign in to save conversations in Chat history)"
                    }
                  >
                    New chat
                  </button>
                  <button
                    type="button"
                    onClick={handleClearChat}
                    className="btn btn-secondary"
                    title={tChat("clear_chat_title")}
                  >
                    {tChat("clear_chat")}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="patient-info">
                  <span className="text-muted">Chat freely - register when booking</span>
                </div>
                <div className="patient-actions">
                  {typeof onExitToCareAssistant === "function" && chatVariant === "triage" ? (
                    <button type="button" className="btn btn-secondary" onClick={onExitToCareAssistant}>
                      Back to care assistant
                    </button>
                  ) : null}
                  <LanguageDropdown
                    onSelect={handleLanguageChange}
                    selectedLanguage={chatLanguage}
                  />
                  <button
                    type="button"
                    onClick={() => void handleNewConversation()}
                    className="btn btn-secondary"
                    title="Start a fresh chat (sign in to save conversations in Chat history)"
                  >
                    New chat
                  </button>
                  <button
                    type="button"
                    onClick={handleClearChat}
                    className="btn btn-secondary"
                    title={tChat("clear_chat_title")}
                  >
                    {tChat("clear_chat")}
                  </button>
                  <button onClick={() => router.push("/patient/register")} className="btn btn-primary">
                    <LoginIcon />
                    Login / Register
                  </button>
                </div>
              </>
            )}
          </div>
          <div ref={chatMessagesRef} className="chat-messages">
            {messagesForRender.map((msg) => (
              <div key={msg.rowKey}>
                <ChatBubble text={msg.text} sender={msg.sender} originalText={msg.originalText} />

                {msg.useDropdown && (
                  <div className="option-menu">
                    <LanguageDropdown
                      onSelect={handleOptionSelect}
                      selectedLanguage={chatLanguage}
                    />
                  </div>
                )}

                {msg.options && (
                  <div className="option-menu">
                    {msg.options.map((opt) => (
                      <button
                        key={opt.value}
                        className="option-btn"
                        onClick={() => handleOptionSelect(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {homeChatIntent === "triage" && (
            <div className="triage-booking-bar">
              <button
                type="button"
                className="btn btn-primary"
                disabled={bookingSummaryBusy}
                onClick={handleBookAppointmentClick}
              >
                {bookingSummaryBusy ? 'Preparing summary…' : 'Book appointment'}
              </button>
              <span className="text-muted triage-booking-bar-hint">
                Connect with a clinician when you are ready.
              </span>
            </div>
          )}

          <div className="chat-input-area">
            <input
              className="form-input"
              value={localInput}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={
                pendingTriageDuration != null && homeChatIntent === "triage"
                  ? tChat("chat_input_triage_send")
                  : homeChatIntent === "casual"
                    ? tChat("chat_input_casual")
                    : tChat("chat_input_symptom_short")
              }
            />
            <button
              onClick={() => setShowUploadModal(true)}
              className="btn btn-attachment"
              title="Upload Document"
            >
              <FileUploadIcon />
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={loading || chatBusy}
              className="btn btn-primary"
            >
              <SendIcon />
              <span>{t("send")}</span>
            </button>
          </div>
    </>
  );

  const uploadModalEl =
        showUploadModal && (
          <div className="modal-overlay" onClick={() => { setShowUploadModal(false); setSelectedFile(null); }}>
            <div className="upload-modal" onClick={(e) => e.stopPropagation()}>
              {/* Modal Header */}
              <div className="upload-modal-header">
                <div className="upload-modal-icon">
                  <FileUploadIcon />
                </div>
                <div>
                  <h3>Upload Medical Document</h3>
                  <p>Attach lab reports, X-rays, or prescriptions</p>
                </div>
                <button
                  className="upload-modal-close"
                  onClick={() => { setShowUploadModal(false); setSelectedFile(null); }}
                >
                  <CloseIcon />
                </button>
              </div>

              {/* Upload Zone */}
              <div
                className={`upload-zone ${selectedFile ? 'has-file' : ''}`}
                onClick={() => document.getElementById('file-input').click()}
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('drag-over'); }}
                onDragLeave={(e) => { e.preventDefault(); e.currentTarget.classList.remove('drag-over'); }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('drag-over');
                  const file = e.dataTransfer.files[0];
                  if (file) {
                    const validTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
                    if (validTypes.includes(file.type) && file.size <= 10 * 1024 * 1024) {
                      setSelectedFile(file);
                    }
                  }
                }}
              >
                <input
                  id="file-input"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  style={{ display: 'none' }}
                />

                {selectedFile ? (
                  <div className="upload-file-preview">
                    <div className="upload-file-icon">
                      {selectedFile.type.includes('pdf') ? <FileTextIcon /> : <ImageIcon />}
                    </div>
                    <div className="upload-file-info">
                      <span className="upload-file-name">{selectedFile.name}</span>
                      <span className="upload-file-size">
                        {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                    </div>
                    <button
                      className="upload-file-remove"
                      onClick={(e) => { e.stopPropagation(); setSelectedFile(null); }}
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <div className="upload-placeholder">
                    <div className="upload-placeholder-icon"><FolderIcon /></div>
                    <span className="upload-placeholder-text">
                      Drag & drop or <strong>browse</strong>
                    </span>
                    <span className="upload-placeholder-hint">
                      PDF, JPG, PNG up to 10MB
                    </span>
                  </div>
                )}
              </div>

              {/* Supported Types */}
              <div className="upload-types">
                <div className="upload-type">
                  <span className="upload-type-icon"><ClipboardIcon /></span>
                  <span>Lab Reports</span>
                </div>
                <div className="upload-type">
                  <span className="upload-type-icon"><XRayIcon /></span>
                  <span>X-rays / Scans</span>
                </div>
                <div className="upload-type">
                  <span className="upload-type-icon"><PillIcon /></span>
                  <span>Prescriptions</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="upload-actions">
                <button
                  onClick={handleUploadDocument}
                  className="upload-action-btn analyze"
                  disabled={!selectedFile || uploadingFile}
                >
                  <span className="upload-action-icon"><RobotIcon /></span>
                  <div className="upload-action-content">
                    <span className="upload-action-title">
                      {uploadingFile ? 'Analyzing...' : 'Analyze with AI'}
                    </span>
                    <span className="upload-action-desc">Get instant medical insights</span>
                  </div>
                </button>

                <button
                  onClick={async () => {
                    if (!selectedFile) return;
                    // Just attach without AI analysis
                    setSessionDocuments(prev => [...prev, {
                      name: selectedFile.name,
                      type: selectedFile.type.includes('pdf') ? 'pdf' : 'image',
                      url: '#',
                      attachedAt: new Date().toISOString()
                    }]);
                    setLocalMessages(prev => [
                      ...prev,
                      { text: `Attached: ${selectedFile.name}\n\nThis document will be shared with your doctor.`, sender: 'user' }
                    ]);
                    setShowUploadModal(false);
                    setSelectedFile(null);
                  }}
                  className="upload-action-btn attach"
                  disabled={!selectedFile || uploadingFile}
                >
                  <span className="upload-action-icon"><UserIcon /></span>
                  <div className="upload-action-content">
                    <span className="upload-action-title">Attach for Doctor</span>
                    <span className="upload-action-desc">Share with your healthcare provider</span>
                  </div>
                </button>
              </div>

              {/* Footer Note */}
              <div className="upload-footer">
                <span className="upload-footer-icon"><LockIcon /></span>
                <span>Your documents are securely stored and only visible to you and your doctor.</span>
              </div>
            </div>
          </div>
        );

  if (embeddedInCare) {
    return (
      <>
        <section
          className="w-full border-t border-neutral-200/80 pt-6 mt-6 flex flex-col min-h-0"
          aria-labelledby="care-symptom-check-heading"
        >
          <h3 id="care-symptom-check-heading" className="text-sm font-semibold text-neutral-700 mb-3 px-1">
            Symptom check
          </h3>
          <div className="rounded-xl border border-neutral-200/70 bg-slate-50/40 flex flex-col min-h-[min(42vh,380px)] max-h-[min(68vh,560px)] overflow-hidden">
            {renderMainChatPanel()}
          </div>
        </section>
        {uploadModalEl}
        <EmergencyModal
          isOpen={showEmergency}
          onClose={() => setShowEmergency(false)}
          triggerSource="triage"
        />
      </>
    );
  }

  return (
    <div ref={pageWrapperRef} className="page-wrapper with-sidebar">
      {/* Sidebar Overlay */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'active' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <PatientSidebar
        patient={patient}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        activePage={activeSidebarPage}
      />

      <div className="chat-wrapper">
        {/* Chat Container */}
        <div className="chat-container">
          {renderMainChatPanel()}

        </div>

        {uploadModalEl}


      </div>
      <EmergencyModal
        isOpen={showEmergency}
        onClose={() => setShowEmergency(false)}
        triggerSource="triage"
      />
    </div>
  );
}