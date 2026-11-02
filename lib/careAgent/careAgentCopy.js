/**
 * Copy and navigation targets for the care conversational agent (default /chat).
 */

/** Handoff from CareAgentShell composer → MedbotChatShell (`/chat?casual=1`). */
export const CARE_AGENT_PENDING_CHAT_STORAGE_KEY = "hexora_care_pending_chat_v1";

export const CARE_AGENT = {
  title: "Care assistant",

  /** Shown when signed in — options row carries the rest. */
  welcomeReturning:
    "Welcome back! Pick a shortcut below — booking, coverage, appointments, care programs, symptom check, or open chat.",

  /** Shown when not signed in — same shortcuts; gated items prompt sign-in when tapped. */
  welcomeGuest:
    "Pick a shortcut below. We’ll prompt you to sign in when booking, saved insurance, or your calendar needs your account.",

  quickBook: "Book an appointment",
  quickInsurance: "Check insurance coverage",
  quickUpcoming: "View upcoming appointments",
  quickMeds: "Medications",
  quickMental: "Mental health",
  quickChronic: "Chronic care",
  quickSymptoms: "Analyze symptoms",
  quickJustChat: "Just chat",

  authPrompt:
    "That step needs your hospital account. Sign in to continue, or create one if you’re new.",

  btnLogin: "Sign in",
  btnRegister: "Create account",

  insuranceExplainer:
    "Would you like to see if your plan covers a visit? Add payer and member details on the Insurance page (or in My profile); we can also ask when you pay for a booking.",

  upcomingExplainer:
    "Here are your appointments. You can add a new one anytime from Book.",

  bookingFetching: "Pulling your last visits and saved chart notes…",

  bookingPulledIntro:
    "Here’s what I loaded for this booking (high level—full details stay in your profile).",

  preferredDoctorsLabel: "Doctors you’ve booked before:",

  bookingNoPriorDoctor:
    "When you continue, pick a specialty (or use **Analyze symptoms**), then choose doctor, date, and time. We’ll double-check the slot is still open before anything is finalized.",

  bookingFetchFailed:
    "I couldn’t load your saved visits just now. You can still book—open the booking page and choose doctor, date, and time as usual.",

  btnContinueBooking: "Continue to booking",

  bookAgainPrefix: "Based on your last visit, would you like to book with",
  bookAgainSuffix: "again? You can still pick another doctor when you continue.",

  btnBookAgain: "Book with this doctor",
  btnChooseAnother: "Choose another doctor",

  empathInsurance:
    "Would you like to check if your insurance covers this visit? I can guide you step by step.",

  composerPlaceholder: "Type a message to open chat…",
};
