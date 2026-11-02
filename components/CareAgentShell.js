"use client";

import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import PatientSidebar from "@/components/PatientSidebar";

import ChatBubble from "@/components/ChatBubble";
import { SparklesIcon } from "@/components/Icons";
import { CARE_AGENT } from "@/lib/careAgent/careAgentCopy";
import { normalizeSpecialtySlug } from "@/lib/specialtySlug";
import { buildChatApiTransportBody } from "@/lib/chat/buildChatApiTransportBody";
import { buildPatientContextForChatFromSessionUser } from "@/lib/patient/buildPatientContextForChat";
import { userMessageImpliesSchedulingIntent } from "@/lib/chat/schedulingIntent";
import {
  clearCareAssistantSnapshot,
  loadCareAssistantSnapshot,
  saveCareAssistantSnapshot,
} from "@/lib/careAssistantPersistence";
import { useLanguage } from "@/context/LanguageContext";

function interpolateCareTemplate(template, vars) {
  let s = String(template || "");
  for (const [k, v] of Object.entries(vars || {})) {
    s = s.split(`{${k}}`).join(String(v ?? ""));
  }
  return s;
}

/** @param {{ id: string; role: string; parts?: Array<{ type: string; text?: string }> }} m */
function textFromCareUiMessage(m) {
  if (!m?.parts?.length) return "";
  return m.parts
    .filter((p) => p.type === "text")
    .map((p) => p.text)
    .join("");
}

/**
 * @typedef {{ id: string; text: string; sender: 'bot'|'user'; transient?: boolean; options?: { label: string; value: string }[]; showBookAgain?: { doctorName: string } }} CareMsg
 */

/** @param {unknown} mh */
function buildHistorySummaryLine(mh) {
  if (!mh || typeof mh !== "object") {
    return "No conditions, allergies, or surgeries are on file yet.";
  }
  const ch = Array.isArray(mh.chronicConditions) ? mh.chronicConditions.filter(Boolean) : [];
  const al = Array.isArray(mh.allergies) ? mh.allergies.filter(Boolean) : [];
  const su = Array.isArray(mh.surgeries) ? mh.surgeries.filter(Boolean) : [];
  const parts = [];
  if (ch.length) parts.push(`${ch.length} chronic condition${ch.length > 1 ? "s" : ""}`);
  if (al.length) parts.push(`${al.length} allerg${al.length > 1 ? "ies" : "y"}`);
  if (su.length) parts.push(`${su.length} surger${su.length > 1 ? "ies" : "y"}`);
  if (!parts.length) return "No conditions, allergies, or surgeries are on file yet.";
  return `Your chart notes include ${parts.join(", ")} (see your profile for details).`;
}

/** @param {unknown[]} appointments */
function uniqueDoctorNamesByRecency(appointments) {
  if (!Array.isArray(appointments) || appointments.length === 0) return [];
  const sorted = [...appointments].sort((a, b) => {
    const ca = new Date(a?.createdAt || 0).getTime();
    const cb = new Date(b?.createdAt || 0).getTime();
    return cb - ca;
  });
  const seen = new Set();
  const out = [];
  for (const a of sorted) {
    const n = typeof a?.doctorName === "string" ? a.doctorName.trim() : "";
    if (!n) continue;
    const key = n.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(n);
    if (out.length >= 5) break;
  }
  return out;
}

export default function CareAgentShell() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const patient = session?.user || null;
  const { language: chatLanguage, tChat } = useLanguage();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [messages, setMessages] = useState(/** @type {CareMsg[]} */ ([]));
  const [chatThreadId, setChatThreadId] = useState(() =>
    typeof crypto !== "undefined" ? crypto.randomUUID() : "care-chat"
  );
  /** Last care booking handoff (for deep-link when user taps “Book with this doctor”). */
  const [careBookingContext, setCareBookingContext] = useState(
    /** @type {{ lastDoctorName: string | null; lastDoctorType: string | null } | null} */ (null)
  );
  /** Inline symptom triage in this thread only (no second panel). Matches Medbot opening steps. */
  const [careTriagePhase, setCareTriagePhase] = useState(
    /** @type {null | "pain" | "duration" | "symptom"} */ (null)
  );
  const [pendingTriageDuration, setPendingTriageDuration] = useState(/** @type {string | null} */ (null));

  const triageDurationOptionsCare = useMemo(
    () => [
      { label: tChat("triage_dur_days"), value: "care_inline_triage_dur_days" },
      { label: tChat("triage_dur_weeks"), value: "care_inline_triage_dur_weeks" },
      { label: tChat("triage_dur_months"), value: "care_inline_triage_dur_months" },
      { label: tChat("triage_dur_skip"), value: "care_inline_triage_dur_skip" },
    ],
    [tChat]
  );

  const triagePainOptionsCare = useMemo(
    () => [
      { label: tChat("triage_pain_mild"), value: "care_inline_pain_mild" },
      { label: tChat("triage_pain_moderate"), value: "care_inline_pain_moderate" },
      { label: tChat("triage_pain_severe"), value: "care_inline_pain_severe" },
    ],
    [tChat]
  );

  const authenticated = status === "authenticated" && Boolean(patient?.id);

  const patientContextForChat = useMemo(
    () => buildPatientContextForChatFromSessionUser(patient),
    [patient]
  );

  const schedulingAgentNextRequestRef = useRef(false);
  const chatTransportBodyRef = useRef({
    chatLanguage: "en",
    patientContextForChat: null,
    homeChatIntent: /** @type {'casual'} */ ("casual"),
    chatThreadId: "",
    patientId: undefined,
  });

  useLayoutEffect(() => {
    chatTransportBodyRef.current = {
      chatLanguage,
      patientContextForChat,
      homeChatIntent: careTriagePhase === "symptom" ? "triage" : "casual",
      chatThreadId,
      patientId: patient?.id,
    };
  }, [chatLanguage, patientContextForChat, chatThreadId, patient?.id, careTriagePhase]);

  /* Transport `body()` runs on send, not during render; refs must be read there for latest thread + intent. */
  /* eslint-disable react-hooks/refs -- body callback reads refs only when POST /api/chat runs */
  const [transport] = useState(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        credentials: "include",
        body: () =>
          buildChatApiTransportBody({
            chatLanguage: chatTransportBodyRef.current.chatLanguage,
            patientContextForChat: chatTransportBodyRef.current.patientContextForChat,
            homeChatIntent: chatTransportBodyRef.current.homeChatIntent,
            chatThreadId: chatTransportBodyRef.current.chatThreadId,
            patientId: chatTransportBodyRef.current.patientId,
            schedulingAgent: schedulingAgentNextRequestRef.current,
            careAssistant: true,
          }),
      })
  );
  /* eslint-enable react-hooks/refs */

  const {
    messages: careAiMessages,
    sendMessage,
    setMessages: setCareAiMessages,
    status: careAiStatus,
    error: careAiError,
    clearError: clearCareAiError,
  } = useChat({
    transport,
  });

  const careAiBusy = careAiStatus === "submitted" || careAiStatus === "streaming";

  const careChatMessagesRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  useLayoutEffect(() => {
    const el = careChatMessagesRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [messages, careAiMessages, careAiStatus]);

  const pushBot = useCallback((text, extra = {}) => {
    setMessages((prev) => [...prev, { id: `b-${Date.now()}-${Math.random()}`, text, sender: "bot", ...extra }]);
  }, []);

  const pushUser = useCallback((text) => {
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, text, sender: "user" }]);
  }, []);

  const actionBookHandledRef = useRef(false);

  const sessionKey = patient?.id ?? "guest";

  const runCareBookingIntro = useCallback(async () => {
    if (!authenticated || !patient?.id) return;
    const loadingId = `b-${Date.now()}-loading`;
    setMessages((prev) => [
      ...prev,
      { id: loadingId, text: CARE_AGENT.bookingFetching, sender: "bot", transient: true },
    ]);
    try {
      const [apptRes, patientRes] = await Promise.all([
        fetch("/api/appointments", { credentials: "include" }),
        fetch(`/api/patients?id=${encodeURIComponent(patient.id)}`, { credentials: "include" }),
      ]);
      const rawAppts = apptRes.ok ? await apptRes.json() : [];
      const profile = patientRes.ok ? await patientRes.json() : null;
      const appointments = Array.isArray(rawAppts) ? rawAppts : [];
      const sortedBySlot = [...appointments].sort((a, b) => {
        const ta = a?.slot ? String(a.slot) : "";
        const tb = b?.slot ? String(b.slot) : "";
        return tb.localeCompare(ta);
      });
      const last = sortedBySlot[0];
      const lastDoctorName = typeof last?.doctorName === "string" && last.doctorName.trim() ? last.doctorName.trim() : null;
      const lastDoctorType = typeof last?.doctorType === "string" && last.doctorType.trim() ? last.doctorType.trim() : null;
      setCareBookingContext({ lastDoctorName, lastDoctorType });

      const historyLine = buildHistorySummaryLine(profile?.medicalHistory);
      const preferred = uniqueDoctorNamesByRecency(appointments);

      setMessages((prev) => prev.filter((m) => m.id !== loadingId));

      let text = `${CARE_AGENT.bookingPulledIntro}\n\n${historyLine}`;
      if (preferred.length) {
        text += `\n\n**${CARE_AGENT.preferredDoctorsLabel}** ${preferred.join(", ")}.`;
      }

      if (lastDoctorName) {
        text += `\n\n${CARE_AGENT.bookAgainPrefix} **${lastDoctorName}** ${CARE_AGENT.bookAgainSuffix}`;
        pushBot(text, { showBookAgain: { doctorName: lastDoctorName } });
      } else {
        text += `\n\n${CARE_AGENT.bookingNoPriorDoctor}`;
        pushBot(text, {
          options: [{ label: CARE_AGENT.btnContinueBooking, value: "continue_booking" }],
        });
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== loadingId));
      setCareBookingContext(null);
      pushBot(CARE_AGENT.bookingFetchFailed, {
        options: [{ label: CARE_AGENT.btnContinueBooking, value: "continue_booking" }],
      });
    }
  }, [authenticated, patient, pushBot]);

  const beginCareBookingFlow = useCallback(() => {
    pushUser(CARE_AGENT.quickBook);
    if (!authenticated) {
      pushBot(CARE_AGENT.authPrompt, {
        options: [
          { label: CARE_AGENT.btnLogin, value: "login" },
          { label: CARE_AGENT.btnRegister, value: "register" },
        ],
      });
      return;
    }
    void runCareBookingIntro();
  }, [authenticated, pushUser, pushBot, runCareBookingIntro]);

  const openWelcome = useCallback(() => {
    const options = [
      { label: CARE_AGENT.quickBook, value: "book" },
      { label: CARE_AGENT.quickInsurance, value: "insurance" },
    ];
    if (authenticated) {
      options.push({ label: CARE_AGENT.quickUpcoming, value: "upcoming" });
    }
    options.push(
      { label: CARE_AGENT.quickMeds, value: "link_meds" },
      { label: CARE_AGENT.quickMental, value: "link_mental" },
      { label: CARE_AGENT.quickChronic, value: "link_chronic" },
      { label: CARE_AGENT.quickSymptoms, value: "symptoms" },
      { label: CARE_AGENT.quickJustChat, value: "just_chat" }
    );
    const welcomeText = authenticated ? CARE_AGENT.welcomeReturning : CARE_AGENT.welcomeGuest;
    setMessages((prev) => {
      if (
        prev.some(
          (m) =>
            m.sender === "bot" &&
            (m.text === CARE_AGENT.welcomeReturning || m.text === CARE_AGENT.welcomeGuest)
        )
      ) {
        return prev;
      }
      return [...prev, { id: `b-${Date.now()}-${Math.random()}`, text: welcomeText, sender: "bot", options }];
    });
  }, [authenticated]);

  useLayoutEffect(() => {
    if (status === "loading") return;
    const snap = loadCareAssistantSnapshot(sessionKey);
    if (snap && Array.isArray(snap.messages) && snap.messages.length > 0) {
      setMessages(snap.messages);
      if (Array.isArray(snap.careAiMessages) && snap.careAiMessages.length > 0) {
        setCareAiMessages(snap.careAiMessages);
      } else {
        setCareAiMessages([]);
      }
      setCareTriagePhase(snap.careTriagePhase ?? null);
      setPendingTriageDuration(snap.pendingTriageDuration ?? null);
      if (typeof snap.chatThreadId === "string" && snap.chatThreadId.length > 0) {
        setChatThreadId(snap.chatThreadId);
      }
    } else {
      setMessages([]);
      setCareAiMessages([]);
      setCareTriagePhase(null);
      setPendingTriageDuration(null);
      try {
        setChatThreadId(crypto.randomUUID());
      } catch {
        /* ignore */
      }
      openWelcome();
    }
  }, [status, sessionKey, openWelcome, setCareAiMessages]);

  useEffect(() => {
    if (status === "loading") return;
    const t = setTimeout(() => {
      if (messages.length === 0 && careAiMessages.length === 0) {
        clearCareAssistantSnapshot();
        return;
      }
      saveCareAssistantSnapshot(sessionKey, {
        chatThreadId,
        messages,
        careAiMessages,
        careTriagePhase,
        pendingTriageDuration,
      });
    }, 350);
    return () => clearTimeout(t);
  }, [
    status,
    sessionKey,
    chatThreadId,
    messages,
    careAiMessages,
    careTriagePhase,
    pendingTriageDuration,
  ]);

  useEffect(() => {
    if (status === "loading") return;
    if (searchParams.get("action") !== "book" || actionBookHandledRef.current) return;
    actionBookHandledRef.current = true;
    router.replace("/chat", { scroll: false });
    if (authenticated) {
      queueMicrotask(() => {
        setMessages([]);
        beginCareBookingFlow();
      });
    }
  }, [status, searchParams, router, authenticated, beginCareBookingFlow]);

  const handleOption = useCallback(
    (value) => {
      switch (value) {
        case "book": {
          beginCareBookingFlow();
          return;
        }
        case "continue_booking": {
          pushUser(CARE_AGENT.btnContinueBooking);
          router.push("/patient/appointments/book?from=care");
          return;
        }
        case "book_other_doctor": {
          pushUser(CARE_AGENT.btnChooseAnother);
          if (!authenticated) {
            pushBot(CARE_AGENT.authPrompt, {
              options: [
                { label: CARE_AGENT.btnLogin, value: "login" },
                { label: CARE_AGENT.btnRegister, value: "register" },
              ],
            });
            return;
          }
          router.push("/patient/appointments/book?from=care");
          return;
        }
        case "insurance": {
          pushUser(CARE_AGENT.quickInsurance);
          if (!authenticated) {
            pushBot(CARE_AGENT.authPrompt, {
              options: [
                { label: CARE_AGENT.btnLogin, value: "login" },
                { label: CARE_AGENT.btnRegister, value: "register" },
              ],
            });
            return;
          }
          pushBot(`${CARE_AGENT.empathInsurance}\n\n${CARE_AGENT.insuranceExplainer}`, {
            options: [{ label: "Open insurance", value: "open_insurance" }],
          });
          return;
        }
        case "upcoming": {
          pushUser(CARE_AGENT.quickUpcoming);
          if (!authenticated) {
            pushBot(CARE_AGENT.authPrompt, {
              options: [
                { label: CARE_AGENT.btnLogin, value: "login" },
                { label: CARE_AGENT.btnRegister, value: "register" },
              ],
            });
            return;
          }
          pushBot(CARE_AGENT.upcomingExplainer);
          router.push("/patient/appointments?from=care");
          return;
        }
        case "link_meds": {
          pushUser(CARE_AGENT.quickMeds);
          router.push("/patient/medications");
          return;
        }
        case "link_mental": {
          pushUser(CARE_AGENT.quickMental);
          router.push("/patient/mental-health");
          return;
        }
        case "link_chronic": {
          pushUser(CARE_AGENT.quickChronic);
          router.push("/patient/chronic");
          return;
        }
        case "symptoms": {
          pushUser(CARE_AGENT.quickSymptoms);
          if (patient?.surgeryType) {
            pushBot(
              interpolateCareTemplate(tChat("triage_surgery_pain_prompt"), {
                surgeryType: patient.surgeryType,
              }),
              { options: triagePainOptionsCare }
            );
            setCareTriagePhase("pain");
          } else {
            pushBot(tChat("intent_triage_duration_prompt"), { options: triageDurationOptionsCare });
            setCareTriagePhase("duration");
          }
          return;
        }
        case "care_inline_pain_mild":
        case "care_inline_pain_moderate":
        case "care_inline_pain_severe": {
          const labelMap = {
            care_inline_pain_mild: tChat("triage_pain_mild"),
            care_inline_pain_moderate: tChat("triage_pain_moderate"),
            care_inline_pain_severe: tChat("triage_pain_severe"),
          };
          pushUser(labelMap[value]);
          pushBot(tChat("triage_after_pain_duration_prompt"), { options: triageDurationOptionsCare });
          setCareTriagePhase("duration");
          return;
        }
        case "care_inline_triage_dur_days":
        case "care_inline_triage_dur_weeks":
        case "care_inline_triage_dur_months": {
          const labelMap = {
            care_inline_triage_dur_days: tChat("triage_dur_days"),
            care_inline_triage_dur_weeks: tChat("triage_dur_weeks"),
            care_inline_triage_dur_months: tChat("triage_dur_months"),
          };
          const label = labelMap[value];
          pushUser(label);
          setPendingTriageDuration(label);
          pushBot(tChat("triage_ask_main_symptom"));
          setCareTriagePhase("symptom");
          return;
        }
        case "care_inline_triage_dur_skip": {
          pushUser(tChat("triage_dur_skip"));
          pushBot(tChat("triage_skip_symptom_prompt"));
          setCareTriagePhase("symptom");
          return;
        }
        case "just_chat": {
          pushUser(CARE_AGENT.quickJustChat);
          router.push("/chat?casual=1");
          return;
        }
        case "login": {
          pushUser(CARE_AGENT.btnLogin);
          router.push("/patient/register?redirect=/chat&auth=login");
          return;
        }
        case "register": {
          pushUser(CARE_AGENT.btnRegister);
          router.push("/patient/register?redirect=/chat&auth=register");
          return;
        }
        case "open_profile": {
          pushUser("Open profile");
          router.push("/patient/profile");
          return;
        }
        case "open_insurance": {
          pushUser("Open insurance");
          router.push("/patient/insurance");
          return;
        }
        case "book_again": {
          pushUser(CARE_AGENT.btnBookAgain);
          if (!authenticated) {
            pushBot(CARE_AGENT.authPrompt, {
              options: [
                { label: CARE_AGENT.btnLogin, value: "login" },
                { label: CARE_AGENT.btnRegister, value: "register" },
              ],
            });
            return;
          }
          {
            const slug = normalizeSpecialtySlug(careBookingContext?.lastDoctorType || "general-physician");
            const name = careBookingContext?.lastDoctorName?.trim();
            if (name) {
              router.push(
                `/patient/appointments/book?from=care&specialty=${encodeURIComponent(slug)}&prefDoctorName=${encodeURIComponent(name)}`
              );
            } else {
              router.push("/patient/appointments/book?from=care");
            }
          }
          return;
        }
        default:
          return;
      }
    },
    [
      authenticated,
      beginCareBookingFlow,
      careBookingContext,
      patient?.surgeryType,
      pushBot,
      pushUser,
      router,
      tChat,
      triageDurationOptionsCare,
      triagePainOptionsCare,
    ]
  );

  const handleRestart = useCallback(() => {
    clearCareAssistantSnapshot();
    setCareAiMessages([]);
    setMessages([]);
    setCareTriagePhase(null);
    setPendingTriageDuration(null);
    clearCareAiError();
    try {
      setChatThreadId(crypto.randomUUID());
    } catch {
      /* ignore */
    }
    openWelcome();
  }, [openWelcome, setCareAiMessages, clearCareAiError]);

  const submitComposer = useCallback(async () => {
    const raw = composerText.trim();
    if (!raw || careAiBusy) return;
    let text = raw;
    if (careTriagePhase === "symptom" && pendingTriageDuration) {
      text = `Symptom duration: ${pendingTriageDuration}. Main concern: ${raw}`;
      setPendingTriageDuration(null);
    }
    schedulingAgentNextRequestRef.current = userMessageImpliesSchedulingIntent(text);
    setComposerText("");
    await sendMessage({ text });
  }, [composerText, careAiBusy, sendMessage, careTriagePhase, pendingTriageDuration]);

  return (
    <div className="page-wrapper with-sidebar">
      <div className={`sidebar-overlay ${sidebarOpen ? "active" : ""}`} onClick={() => setSidebarOpen(false)} role="presentation" />

      <PatientSidebar
        patient={patient}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        activePage="chat"
      />

      <div className="chat-wrapper">
        <div className="chat-container">
          <div className="patient-bar">
            <div className="patient-info flex items-center gap-2">
              <SparklesIcon />
              <span className="patient-name">{CARE_AGENT.title}</span>
            </div>
            <div className="patient-actions flex flex-wrap gap-2 justify-end">
              <button type="button" className="btn btn-secondary" onClick={handleRestart}>
                Start over
              </button>
              {!authenticated && (
                <>
                  <button type="button" className="btn btn-secondary" onClick={() => router.push("/patient/register?redirect=/chat&auth=login")}>
                    {CARE_AGENT.btnLogin}
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => router.push("/patient/register?redirect=/chat&auth=register")}>
                    {CARE_AGENT.btnRegister}
                  </button>
                </>
              )}
            </div>
          </div>

          <div ref={careChatMessagesRef} className="chat-messages">
            {messages.map((msg) => (
              <div key={msg.id}>
                <ChatBubble text={msg.text} sender={msg.sender} />
                {msg.options && (
                  <div className="option-menu">
                    {msg.options.map((opt) => (
                      <button key={opt.value} type="button" className="option-btn" onClick={() => handleOption(opt.value)}>
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
                {msg.showBookAgain && authenticated && (
                  <div className="option-menu">
                    <button type="button" className="option-btn" onClick={() => handleOption("book_again")}>
                      {CARE_AGENT.btnBookAgain}
                    </button>
                    <button type="button" className="option-btn" onClick={() => handleOption("book_other_doctor")}>
                      {CARE_AGENT.btnChooseAnother}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {careAiMessages.map((m) => (
              <div key={m.id}>
                <ChatBubble
                  text={textFromCareUiMessage(m)}
                  sender={m.role === "user" ? "user" : "bot"}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 border-t border-neutral-200/80 pt-3">
            {careAiError ? (
              <p className="px-1 text-sm text-red-600" role="alert">
                {careAiError.message || "Something went wrong. Try again."}
              </p>
            ) : null}
            <p className="px-1 text-sm text-neutral-600">
              Booking and insurance use the same secure flows as the rest of the portal. Use <strong>Analyze symptoms</strong> in shortcuts for a guided check in this chat. Type below to ask about specialists, locations, and availability. For general conversation, use <strong>Just chat</strong> or open{" "}
              <button
                type="button"
                className="btn btn-link p-0 align-baseline"
                onClick={() => router.push("/chat?triage=1")}
              >
                full visit assistant
              </button>
              .
            </p>
            <div className="chat-input-area">
              <input
                className="form-input"
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void submitComposer();
                  }
                }}
                placeholder={
                  careTriagePhase === "symptom" ? tChat("chat_input_symptom_short") : CARE_AGENT.composerPlaceholder
                }
                aria-label={
                  careTriagePhase === "symptom" ? tChat("chat_input_symptom_short") : CARE_AGENT.composerPlaceholder
                }
                disabled={careAiBusy}
              />
              <button type="button" className="btn btn-primary" onClick={() => void submitComposer()} disabled={careAiBusy}>
                {careAiBusy ? "…" : "Send"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
