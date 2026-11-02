"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useState, useEffect, useLayoutEffect, Suspense, useRef, useCallback } from "react";
import { useSession } from "next-auth/react";
import InsuranceDropdown from "@/components/InsuranceDropdown";
import EmergencyModal from '@/components/EmergencyModal';
import { ESCALATION_UI_LINES } from '@/lib/escalation/playbooks';
import { normalizeBookingUrgency } from '@/lib/bookingUrgency';
import { LOCAL_FALLBACK_HOSPITALS } from '@/lib/localBookingHospitals';
import { StethoscopeIcon } from "@/components/Icons";
import {
  loadStripeJs,
  loadRazorpayCheckoutScript,
  postCreatePaymentIntent,
  postConfirmPaymentIntent,
  openRazorpayCheckout,
} from '@/lib/payments/bookingPaymentClient';

const SymptomDisplay = ({ symptomString }) => {
  if (!symptomString) return null;

  let mainSymptom = "";
  let qaPairs = [];

  // Parse: "Main (Q: ... A: ...)"
  const match = symptomString.match(/^(.*?)\s*\((.*)\)$/);

  if (match) {
    mainSymptom = match[1].trim();
    if (mainSymptom === 'null' || mainSymptom === 'undefined') mainSymptom = 'Symptom Assessment';

    const qaContent = match[2];
    // Pattern to split by "Q: " but keep the delimiter or just lookahead
    // Hard split:
    const segments = qaContent.split('Q: ').filter(Boolean);

    qaPairs = segments.map(seg => {
      // Split into Question and Answer
      // seg looks like "How long...? A: 1 week. "
      const parts = seg.split(' A: ');
      return {
        question: parts[0]?.trim(),
        answer: parts[1]?.trim().replace(/[.,;]$/, '') // remove trailing punctuation
      };
    });
  } else {
    mainSymptom = symptomString;
  }

  return (
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-5 shadow-sm">
      <div className="flex items-center gap-2 mb-3 border-b border-blue-100 pb-2">
        <div className="p-1.5 bg-blue-100/50 text-blue-600 rounded-lg">
          <StethoscopeIcon className="w-4 h-4" />
        </div>
        <h4 className="text-blue-900 font-bold text-sm uppercase tracking-wide">
          Symptom Details
        </h4>
      </div>

      {mainSymptom && mainSymptom !== 'Symptom Assessment' && (
        <div className="mb-3 font-semibold text-lg text-gray-800">
          {mainSymptom}
        </div>
      )}

      {qaPairs.length > 0 ? (
        <div className="space-y-3">
          {qaPairs.map((pair, idx) => (
            <div key={idx} className="text-sm bg-white/60 p-3 rounded-lg border border-blue-100/50">
              <p className="text-blue-800 font-semibold mb-1">Q: {pair.question}</p>
              <p className="text-gray-700 pl-2">A: {pair.answer}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-gray-700 italic">{symptomString}</p>
      )}
    </div>
  );
};

// Icons
const ArrowLeftIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 19-7-7 7-7" />
    <path d="M19 12H5" />
  </svg>
);

const ClockIcon = () => (
  <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const InboxIcon = () => (
  <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
    <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
  </svg>
);

const LoaderIcon = () => (
  <svg className="icon-md animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);

const LockIcon = () => (
  <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

const REGISTER_TEXT = {
  en: {
    title: "Available Specialists",
    subtitle: "Select a time slot to book your appointment",
    back: "Back",
    loading: "Loading doctors...",
    noDoctors: "No doctors available for this specialty",
    symptoms: "Your symptoms",
    note: "You'll need to register before booking an appointment.",
    slots: "Available Slots",
    book: "Book Appointment",
    loginRequired: "Registration Required",
    loginMsg: "Please login or register to book an appointment.",
    cancel: "Cancel",
    register: "Register / Login",
    success: "Appointment booked successfully",
    enterCode: "Enter Verification Code",
  },

  hi: {
    title: "उपलब्ध विशेषज्ञ डॉक्टर",
    subtitle: "अपॉइंटमेंट बुक करने के लिए समय चुनें",
    back: "वापस",
    loading: "डॉक्टर लोड हो रहे हैं...",
    noDoctors: "इस विशेषज्ञता के लिए कोई डॉक्टर उपलब्ध नहीं है",
    symptoms: "आपके लक्षण",
    note: "अपॉइंटमेंट बुक करने के लिए रजिस्ट्रेशन आवश्यक है।",
    slots: "उपलब्ध समय",
    book: "अपॉइंटमेंट बुक करें",
    loginRequired: "रजिस्ट्रेशन आवश्यक",
    loginMsg: "अपॉइंटमेंट बुक करने के लिए लॉगिन या रजिस्टर करें।",
    cancel: "रद्द करें",
    register: "रजिस्टर / लॉगिन",
    success: "अपॉइंटमेंट सफलतापूर्वक बुक हो गया",
  },

  mr: {
    title: "उपलब्ध तज्ञ डॉक्टर",
    subtitle: "अपॉइंटमेंट बुक करण्यासाठी वेळ निवडा",
    back: "मागे",
    loading: "डॉक्टर लोड होत आहेत...",
    noDoctors: "या तज्ञतेसाठी डॉक्टर उपलब्ध नाहीत",
    symptoms: "तुमची लक्षणे",
    note: "अपॉइंटमेंटसाठी नोंदणी आवश्यक आहे.",
    slots: "उपलब्ध वेळ",
    book: "अपॉइंटमेंट बुक करा",
    loginRequired: "नोंदणी आवश्यक",
    loginMsg: "अपॉइंटमेंटसाठी लॉगिन किंवा नोंदणी करा.",
    cancel: "रद्द करा",
    register: "नोंदणी / लॉगिन",
    success: "अपॉइंटमेंट यशस्वीरीत्या बुक झाली",
  },

  ta: {
    title: "கிடைக்கும் நிபுணர் மருத்துவர்கள்",
    subtitle: "நியமனத்தை பதிவு செய்ய நேரத்தைத் தேர்ந்தெடுக்கவும்",
    back: "பின்செல்",
    loading: "மருத்துவர்கள் ஏற்றப்படுகிறது...",
    noDoctors: "இந்த நிபுணத்துவத்திற்கு மருத்துவர்கள் இல்லை",
    symptoms: "உங்கள் அறிகுறிகள்",
    note: "நியமனம் பதிவு செய்ய பதிவு அவசியம்.",
    slots: "கிடைக்கும் நேரங்கள்",
    book: "நியமனம் பதிவு செய்யவும்",
    loginRequired: "பதிவு அவசியம்",
    loginMsg: "நியமனம் பதிவு செய்ய உள்நுழையவும் அல்லது பதிவு செய்யவும்.",
    cancel: "ரத்து",
    register: "பதிவு / உள்நுழை",
    success: "நியமனம் வெற்றிகரமாக பதிவு செய்யப்பட்டது",
  },

  te: {
    title: "లభ్యమైన నిపుణుల డాక్టర్లు",
    subtitle: "అపాయింట్‌మెంట్ బుక్ చేయడానికి సమయాన్ని ఎంచుకోండి",
    back: "వెనుకకు",
    loading: "డాక్టర్లు లోడ్ అవుతున్నారు...",
    noDoctors: "ఈ నిపుణతకు డాక్టర్లు అందుబాటులో లేరు",
    symptoms: "మీ లక్షణాలు",
    note: "అపాయింట్‌మెంట్ కోసం నమోదు అవసరం.",
    slots: "అందుబాటులో ఉన్న సమయాలు",
    book: "అపాయింట్‌మెంట్ బుక్ చేయండి",
    loginRequired: "నమోదు అవసరం",
    loginMsg: "అపాయింట్‌మెంట్ కోసం లాగిన్ లేదా నమోదు చేయండి.",
    cancel: "రద్దు",
    register: "నమోదు / లాగిన్",
    success: "అపాయింట్‌మెంట్ విజయవంతంగా బుక్ అయింది",
  },
};

const EHR_SLOTS_POLL_MS_REG = (() => {
  try {
    const n = Number(process.env.NEXT_PUBLIC_EHR_SLOTS_POLL_MS);
    return Number.isFinite(n) && n >= 5000 ? n : 0;
  } catch {
    return 0;
  }
})();

function RegisterContent() {
  const params = useSearchParams();
  const router = useRouter();
  const [language, setLanguage] = useState("en");
  const [bookingSlot, setBookingSlot] = useState(null);
  const [isVaccination, setIsVaccination] = useState(false);
  const [currentSymptoms, setCurrentSymptoms] = useState("");


  const [doctors, setDoctors] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [usingEhr, setUsingEhr] = useState(false);
  const [slotsByProvider, setSlotsByProvider] = useState({});
  const [slotsLoadingByProvider, setSlotsLoadingByProvider] = useState({});
  const slotPollProvidersRef = useRef(new Set());
  const [stripePayCtx, setStripePayCtx] = useState(null);
  const stripeMountRef = useRef(null);
  const stripeInstanceRef = useRef(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const [patientContext, setPatientContext] = useState(null); // { chronicConditions, surgeries }
  const [showEmergency, setShowEmergency] = useState(false);
  const [showVerification, setShowVerification] = useState(false);
  const { data: session } = useSession();
  const patient = session?.user || null;
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const t = REGISTER_TEXT[language] || REGISTER_TEXT.en;
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const rawType = params.get("type");


  const safeType = isVaccination
    ? "pediatrician"
    : rawType || "general-physician";

  useEffect(() => {
    const vaccineFlag =
      rawType === "pediatric" ||
      rawType === "vaccination" ||
      (typeof window !== "undefined" &&
        localStorage.getItem("vaccineType") === "pediatric");

    setIsVaccination(vaccineFlag);
  }, [rawType]);

  useEffect(() => {
    const storedSymptoms = localStorage.getItem("currentSymptoms");
    if (storedSymptoms) {
      setCurrentSymptoms(storedSymptoms);
    }
  }, []);



  const urgency =
    isVaccination
      ? "routine"
      : typeof window !== "undefined"
        ? normalizeBookingUrgency(localStorage.getItem("urgency"))
        : "routine";

  // 💰 Consultation fee (mock)
  const CONSULTATION_FEE_MAP = {
    "general-physician": 500,
    cardiologist: 1500,
    dermatologist: 800,
  };


  const vaccinesDue =
    typeof window !== "undefined"
      ? JSON.parse(localStorage.getItem("vaccinesDue") || "[]")
      : [];


  const consultationFee = CONSULTATION_FEE_MAP[safeType] || 500;

  // 🧮 Billing & payment states
  const [insuranceCoverage, setInsuranceCoverage] = useState(0);
  const [netPayable, setNetPayable] = useState(0);

  const [showPayment, setShowPayment] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  /** Mock PSP: intent created; user confirms explicitly (demo UX). */
  const [demoMockIntent, setDemoMockIntent] = useState(null);

  // 🧾 Insurance states
  const [showInsurance, setShowInsurance] = useState(false);
  const [provider, setProvider] = useState("");
  const [policyNumber, setPolicyNumber] = useState("");
  const [insuranceResult, setInsuranceResult] = useState(null);
  const [checkingInsurance, setCheckingInsurance] = useState(false);

  //for vaccination
  const [vaccinationDate, setVaccinationDate] = useState("");
  const [vaccinationSlot, setVaccinationSlot] = useState("");



  useEffect(() => {
    const storedLang = localStorage.getItem("lang");
    if (storedLang) setLanguage(storedLang);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchHospitals = async () => {
      try {
        const res = await fetch("/api/hospitals");
        const data = await res.json();
        const hs = Array.isArray(data?.hospitals) ? data.hospitals : [];
        if (cancelled) return;
        setHospitals(hs);
        setUsingEhr(hs.length > 0);
      } catch {
        if (cancelled) return;
        setHospitals([]);
        setUsingEhr(false);
      }
    };
    fetchHospitals();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    const fetchProvidersFromEhr = async () => {
      if (!selectedHospital) {
        setDoctors([]);
        setIsLoading(false);
        return;
      }
      try {
        const res = await fetch(
          `/api/providers?hospitalId=${encodeURIComponent(selectedHospital)}&specialty=${encodeURIComponent(safeType)}`
        );
        const data = await res.json();
        const providers = Array.isArray(data?.providers) ? data.providers : [];
        if (cancelled) return;
        setDoctors(
          providers.map((p) => ({
            id: p.id,
            name: p.name || "Provider",
            hospitalId: selectedHospital,
            specialty: p.specialty || safeType,
          }))
        );
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to fetch providers:", error);
        setDoctors([]);
      } finally {
        if (cancelled) return;
        setIsLoading(false);
      }
    };

    const fetchStaticDoctors = async () => {
      try {
        const response = await fetch(`/api/doctors?type=${safeType}`);
        const data = await response.json();
        if (cancelled) return;
        setDoctors(data.doctors || []);
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to fetch doctors:", error);
        setDoctors([]);
      } finally {
        if (cancelled) return;
        setIsLoading(false);
      }
    };

    if (!safeType) {
      setIsLoading(false);
      return () => {};
    }

    if (usingEhr) fetchProvidersFromEhr();
    else fetchStaticDoctors();

    return () => {
      cancelled = true;
    };
  }, [safeType, usingEhr, selectedHospital]);


  // ▶️ Resume booking after successful login
  useEffect(() => {
    if (!patient) return;

    const pending = localStorage.getItem("pendingBooking");
    if (!pending) return;

    const { doctor, slot } = JSON.parse(pending);

    localStorage.removeItem("pendingBooking");

    bookAppointment(doctor, slot);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bookAppointment is stable; avoid re-running when it changes
  }, [patient]);


  const handleSlotSelect = async (doctor, slot) => {
    if (isVaccination && !selectedHospital) {
      alert("Please select a hospital for vaccination.");
      return;
    }

    if (isVaccination) {
      if (!selectedHospital || !vaccinationDate || !vaccinationSlot) {
        alert("Please select hospital, vaccination date, and time slot.");
        return;
      }
    }

    if (usingEhr && doctor && typeof doctor === "object" && slot && typeof slot === "object") {
      setSelectedBooking({
        doctor: doctor.name,
        slot: `${slot.start} | ${slot.label || slot.start}`,
        providerId: doctor.id,
        slotId: slot.id,
      });
    } else {
      setSelectedBooking({ doctor, slot });
    }
    setShowInsurance(true);
  };

  const loadSlotsForProvider = useCallback(
    async (provider, opts = {}) => {
      if (!usingEhr) return;
      if (!selectedHospital || !provider?.id) return;
      const date = new Date().toISOString().slice(0, 10);

      slotPollProvidersRef.current.add(provider.id);

      setSlotsLoadingByProvider((m) => ({ ...m, [provider.id]: true }));
      try {
        const refreshQ = opts.refresh ? "&refresh=1" : "";
        const res = await fetch(
          `/api/availability/slots?hospitalId=${encodeURIComponent(selectedHospital)}&providerId=${encodeURIComponent(
            provider.id
          )}&date=${encodeURIComponent(date)}${refreshQ}`
        );
        const data = await res.json();
        const slots = Array.isArray(data?.slots) ? data.slots : [];
        setSlotsByProvider((m) => ({ ...m, [provider.id]: slots }));
      } catch (e) {
        console.error("Failed to load slots:", e);
        setSlotsByProvider((m) => ({ ...m, [provider.id]: [] }));
      } finally {
        setSlotsLoadingByProvider((m) => ({ ...m, [provider.id]: false }));
      }
    },
    [usingEhr, selectedHospital]
  );

  useEffect(() => {
    if (!usingEhr || !selectedHospital || EHR_SLOTS_POLL_MS_REG <= 0 || doctors.length === 0) {
      return undefined;
    }
    const t = setInterval(() => {
      for (const id of slotPollProvidersRef.current) {
        const doc = doctors.find((d) => d.id === id);
        if (doc) void loadSlotsForProvider(doc, { refresh: true });
      }
    }, EHR_SLOTS_POLL_MS_REG);
    return () => clearInterval(t);
  }, [usingEhr, selectedHospital, doctors, loadSlotsForProvider]);

  useLayoutEffect(() => {
    if (!stripePayCtx?.clientSecret || !stripePayCtx?.publishableKey) {
      stripeInstanceRef.current = null;
      return undefined;
    }
    const el = stripeMountRef.current;
    if (!el) return undefined;
    let cancelled = false;
    let paymentElement = null;
    (async () => {
      try {
        const StripeCtor = await loadStripeJs();
        if (cancelled || !stripeMountRef.current) return;
        el.innerHTML = "";
        const stripe = StripeCtor(stripePayCtx.publishableKey);
        const elements = stripe.elements({ clientSecret: stripePayCtx.clientSecret });
        paymentElement = elements.create("payment");
        paymentElement.mount(stripeMountRef.current);
        stripeInstanceRef.current = { stripe, elements };
      } catch (e) {
        console.error(e);
        alert(e?.message || "Stripe failed to load");
        setStripePayCtx(null);
      }
    })();
    return () => {
      cancelled = true;
      stripeInstanceRef.current = null;
      try {
        paymentElement?.unmount?.();
      } catch {
        /* ignore */
      }
      if (el) el.innerHTML = "";
    };
  }, [stripePayCtx]);


  const verifyInsurance = async () => {
    if (!provider || !policyNumber) return;

    setCheckingInsurance(true);

    try {
      const res = await fetch("/api/insurance/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payerId: provider,
          memberId: policyNumber,
          procedureCode: safeType || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInsuranceResult({
          eligible: false,
          reason: data.error || "Verification failed",
        });
        return;
      }
      setInsuranceResult(data);
    } catch (err) {
      setInsuranceResult({ eligible: false, reason: "Verification failed" });
    } finally {
      setCheckingInsurance(false);
    }
  };

  const confirmBookingAfterInsurance = async () => {
    if (!insuranceResult?.eligible || !selectedBooking) return;

    setShowInsurance(false);
    setInsuranceResult(null);
    setProvider("");
    setPolicyNumber("");

    setBookingSlot(selectedBooking.slot);
    await bookAppointment(selectedBooking.doctor, selectedBooking.slot);
  };

  const bookWithoutInsurance = async () => {
    setShowInsurance(false);
    setInsuranceResult(null);
    setProvider("");
    setPolicyNumber("");

    if (!selectedBooking) return;

    setBookingSlot(selectedBooking.slot);
    await bookAppointment(selectedBooking.doctor, selectedBooking.slot);
  };

  const completeStripeAndBook = async () => {
    const ctx = stripeInstanceRef.current;
    if (!ctx?.stripe || !ctx.elements || !stripePayCtx) return;
    if (!selectedBooking) return;
    setPaymentLoading(true);
    try {
      const { error } = await ctx.stripe.confirmPayment({
        elements: ctx.elements,
        confirmParams: {
          return_url: `${window.location.origin}${window.location.pathname}${window.location.search}`,
        },
        redirect: "if_required",
      });
      if (error) throw new Error(error.message);
      await postConfirmPaymentIntent({ intentId: stripePayCtx.intentId, psp: "stripe" });
      if (urgency === "emergency") setShowEmergency(true);
      setBookingSlot(selectedBooking.slot);
      await bookAppointment(
        selectedBooking.doctor,
        selectedBooking.slot,
        selectedBooking
      );
      setStripePayCtx(null);
      setDemoMockIntent(null);
      setShowPayment(false);
    } catch (err) {
      if (err?.message) alert(err.message);
      else alert("Payment failed");
    } finally {
      setPaymentLoading(false);
    }
  };

  const processPaymentAndBook = async () => {
    if (!selectedBooking) return;

    if (netPayable <= 0) {
      if (urgency === "emergency") setShowEmergency(true);
      setBookingSlot(selectedBooking.slot);
      await bookAppointment(
        selectedBooking.doctor,
        selectedBooking.slot,
        selectedBooking
      );
      setShowPayment(false);
      return;
    }

    if (!patient?.id) {
      setShowLoginPrompt(true);
      return;
    }

    setPaymentLoading(true);
    setStripePayCtx(null);
    setDemoMockIntent(null);

    try {
      const amountMinorUnits = Math.round(netPayable * 100);
      const intent = await postCreatePaymentIntent({
        amountMinorUnits,
        currency: "INR",
        rail: "upi",
        description: "Consultation fee",
      });

      if (intent.mock) {
        setDemoMockIntent(intent);
        return;
      }

      if (intent.psp === "stripe" && intent.stripeClientSecret && intent.stripePublishableKey) {
        setPaymentLoading(false);
        setStripePayCtx({
          clientSecret: intent.stripeClientSecret,
          publishableKey: intent.stripePublishableKey,
          intentId: intent.id,
        });
        return;
      }

      await loadRazorpayCheckoutScript();
      await openRazorpayCheckout({
        intent,
        onPaid: async (response) => {
          await postConfirmPaymentIntent({
            intentId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          if (urgency === "emergency") setShowEmergency(true);
          setBookingSlot(selectedBooking.slot);
          await bookAppointment(
            selectedBooking.doctor,
            selectedBooking.slot,
            selectedBooking
          );
          setShowPayment(false);
        },
      });
    } catch (err) {
      if (err?.code !== "dismissed") {
        alert(err?.message || "Payment failed. Please try again.");
      }
    } finally {
      setPaymentLoading(false);
    }
  };

  const completeRegisterDemoMockPayment = async () => {
    if (!demoMockIntent?.id || !selectedBooking) return;
    setPaymentLoading(true);
    try {
      await postConfirmPaymentIntent({ intentId: demoMockIntent.id });
      if (urgency === "emergency") setShowEmergency(true);
      setBookingSlot(selectedBooking.slot);
      await bookAppointment(
        selectedBooking.doctor,
        selectedBooking.slot,
        selectedBooking
      );
      setDemoMockIntent(null);
      setShowPayment(false);
    } catch (e) {
      alert(e?.message || "Payment failed");
    } finally {
      setPaymentLoading(false);
    }
  };

  const bookAppointment = async (doctor, slot, meta = null) => {
    setIsBooking(true);

    const symptoms = localStorage.getItem("currentSymptoms") || "";

    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: patient?.id || null,
          patientName: patient?.name || "Anonymous",
          doctorType: safeType,
          doctorName: doctor,
          providerId: meta?.providerId || null,
          slot: isVaccination
            ? `${vaccinationDate} | ${vaccinationSlot}`
            : slot,
          slotId: meta?.slotId || null,
          symptoms,
          urgency,
          appointmentType: isVaccination ? "vaccination" : "consultation",
          vaccines: isVaccination ? vaccinesDue : [],
          hospitalId: selectedHospital || null,
          hospitalName:
            (usingEhr && hospitals.length > 0
              ? hospitals.find((h) => h.id === selectedHospital)?.name
              : LOCAL_FALLBACK_HOSPITALS.find((h) => h.id === selectedHospital)?.name) || null,
        })

      });

      if (!response.ok) {
        throw new Error("Failed to book appointment");
      }

      // Clear temporary data
      localStorage.removeItem("currentSymptoms");
      localStorage.removeItem("currentDoctorType");

      // Show Success Modal
      setShowSuccessModal(true);

      // ✅ clear vaccination temp data AFTER booking
      if (isVaccination) {
        localStorage.removeItem("vaccineType");
        localStorage.removeItem("vaccinesDue");
        localStorage.removeItem("childDOB");
      }

    } catch (error) {
      console.error("Booking failed:", error);
      alert("Failed to book appointment. Please try again.");
      setIsBooking(false);
      setBookingSlot(null);
    }
  };


  const handleRegisterRedirect = () => {
    // Store booking info to resume after registration
    if (selectedBooking) {
      localStorage.setItem("pendingBooking", JSON.stringify({
        doctor: selectedBooking.doctor,
        slot: selectedBooking.slot,
        type: safeType
      }));
    }
    router.push("/patient/register?redirect=booking");
  };

  if (isLoading) {
    return (
      <div className="dashboard-wrapper">
        <div className="dashboard-container">
          <div className="dashboard-card">
            <div className="empty-state">
              <LoaderIcon />
              <p>Loading doctors...</p>
            </div>
          </div>
        </div>
        {/* Verification Code Modal */}
        {showVerification && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 animate-fade-in relative">
              <h3 className="text-xl font-bold text-gray-900 mb-4">{t.enterCode}</h3>
              {/* ... content omitted for brevity, keeping existing structure ... */}
            </div>
          </div>
        )}

        <EmergencyModal
          isOpen={showEmergency}
          onClose={() => setShowEmergency(false)}
          triggerSource="triage"
        />
      </div>
    );
  }

  const VACCINATION_SLOTS = [
    "09:00 AM",
    "10:00 AM",
    "11:00 AM",
    "12:00 PM",
    "04:00 PM",
    "05:00 PM",
  ];


  return (
    <div className="dashboard-wrapper">
      <div className="dashboard-container">
        <div className="dashboard-card">
          {/* Header */}
          <div className="dashboard-header">
            <div>
              <h1>{t.title}</h1>
              <p className="text-sm text-muted">{t.subtitle}</p>
            </div>
            <button onClick={() => router.push("/")} className="btn btn-secondary">
              <ArrowLeftIcon />
              {t.back}
            </button>
          </div>

          {/* 🚦 Urgency Banner */}
          {urgency === "urgent" && (
            <div className="alert alert-warning" style={{ marginBottom: "20px" }}>
              ⚠️ This is an urgent case. Please choose the earliest available slot.
            </div>
          )}

          {urgency === "emergency" && (
            <div className="alert alert-danger" style={{ marginBottom: "20px" }}>
              🚨 {ESCALATION_UI_LINES.notForEmergencyBooking} Visit the nearest emergency department or call your local emergency number.
            </div>
          )}

          {/* 🏥 Hospital Selection */}
          <div className="form-group" style={{ marginBottom: "20px" }}>
            <label>Select Hospital</label>
            <select
              className="form-input"
              value={selectedHospital || ""}
              onChange={(e) => setSelectedHospital(e.target.value)}
            >
              <option value="">Choose a hospital</option>
              {usingEhr && hospitals.length > 0 ? (
                hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))
              ) : (
                LOCAL_FALLBACK_HOSPITALS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {isVaccination && (
            <div className="form-group" style={{ marginBottom: "20px" }}>
              <label>Vaccination Date</label>
              <input
                type="date"
                className="form-input"
                value={vaccinationDate}
                min={new Date().toISOString().split("T")[0]}
                onChange={(e) => setVaccinationDate(e.target.value)}
              />
            </div>
          )}

          {isVaccination && vaccinationDate && (
            <div className="form-group" style={{ marginBottom: "20px" }}>
              <label>Select Time Slot</label>
              <div className="slots-grid">
                {VACCINATION_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    className={`slot-btn ${vaccinationSlot === slot ? "active" : ""
                      }`}
                    onClick={() => setVaccinationSlot(slot)}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>
          )}




          {/* Login Required Modal */}
          {showLoginPrompt && (
            <div className="modal-overlay">
              <div className="modal-card">
                <div className="modal-icon">
                  <LockIcon />
                </div>
                <h3>Registration Required</h3>
                <p className="text-muted">Please register or login to book an appointment with {selectedBooking?.doctor} at {selectedBooking?.slot}</p>
                <div className="modal-actions">
                  <button onClick={() => setShowLoginPrompt(false)} className="btn btn-secondary">
                    Cancel
                  </button>
                  <button onClick={handleRegisterRedirect} className="btn btn-primary">
                    Register / Login
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Symptoms Summary */}
          {/* Symptoms Summary */}
          {currentSymptoms && (
            <SymptomDisplay symptomString={currentSymptoms} />
          )}

          {isVaccination && vaccinesDue.length > 0 && (
            <div className="alert alert-success" style={{ marginBottom: "20px" }}>
              <strong>💉 Vaccines Due:</strong>
              <ul style={{ marginTop: "6px" }}>
                {vaccinesDue.map((v, i) => (
                  <li key={i}>{v.name}</li>
                ))}
              </ul>
            </div>
          )}


          {/* Patient Status */}
          {!patient && !showLoginPrompt && (
            <div className="alert alert-warning" style={{ marginBottom: '20px' }}>
              <strong>Note:</strong> {t.note}
            </div>
          )}
          {/* 🧾 Insurance Check Modal */}
          {showInsurance && (
            <div className="modal-overlay">
              <div className="modal-card insurance-check-modal">
                <h3>Insurance Eligibility Check</h3>

                <div className="form-group">
                  <label style={{ display: "block", marginBottom: "8px", fontSize: "14px", fontWeight: "600" }}>
                    Insurance Provider
                  </label>
                  <InsuranceDropdown
                    onSelect={setProvider}
                    selectedProvider={provider}
                  />
                </div>

                <input
                  className="form-input"
                  placeholder="Policy Number"
                  value={policyNumber}
                  onChange={(e) => setPolicyNumber(e.target.value)}
                />

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={verifyInsurance}
                  disabled={checkingInsurance}
                >
                  {checkingInsurance ? "Checking..." : "Check Insurance"}
                </button>

                {insuranceResult && (
                  <div className="insurance-result">
                    {insuranceResult.eligible ? (
                      <>
                        <p>✅ Insurance Eligible</p>
                        {insuranceResult.coverageCode === "coverage_unconfigured" ||
                        insuranceResult.coverage == null ? (
                          <p className="insurance-footnote">
                            Your plan is active; detailed coverage estimates are not available from the
                            gateway. Proceed using the full consultation fee unless your insurer confirms
                            otherwise.
                          </p>
                        ) : (
                          <div className="insurance-coverage-lines">
                            <p>Coverage: ₹{insuranceResult.coverageAmount}</p>
                            <p>Copay: ₹{insuranceResult.copay}</p>
                          </div>
                        )}

                        <button
                          type="button"
                          className="btn btn-success"
                          onClick={() => {
                            const coverage =
                              insuranceResult.coverageCode === "coverage_unconfigured" ||
                              insuranceResult.coverage == null
                                ? 0
                                : insuranceResult.coverageAmount || 0;
                            const net = Math.max(0, consultationFee - coverage);

                            setInsuranceCoverage(coverage);
                            setNetPayable(net);
                            setDemoMockIntent(null);
                            setStripePayCtx(null);

                            setShowInsurance(false);
                            setShowPayment(true);
                          }}
                        >
                          Proceed to Payment
                        </button>
                      </>
                    ) : (
                      <p>❌ {insuranceResult.reason}</p>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  className="btn btn-warning"
                  onClick={() => {
                    setInsuranceCoverage(0);
                    setNetPayable(consultationFee);
                    setDemoMockIntent(null);
                    setStripePayCtx(null);

                    setShowInsurance(false);
                    setShowPayment(true);
                  }}
                >
                  I don&apos;t have insurance
                </button>
              </div>
            </div>
          )}

          {/* 💳 UPI Payment Modal */}
          {showPayment && (
            <div className="modal-overlay">
              <div className="modal-card">
                <h3>Payment Summary</h3>

                <p>Consultation Fee: ₹{consultationFee}</p>
                <p>Insurance Coverage: -₹{insuranceCoverage}</p>
                <hr />
                <p><strong>Net Payable: ₹{netPayable}</strong></p>

                {netPayable > 0 ? (
                  <>
                    <p className="text-muted" style={{ fontSize: "14px", marginBottom: "12px" }}>
                      {stripePayCtx
                        ? "Complete card or wallet payment below (Stripe)."
                        : demoMockIntent
                          ? "Demo mode: no real card charge. Confirm below to finish booking."
                          : "You will complete payment in a secure checkout. Sign in is required."}
                    </p>
                    {stripePayCtx ? (
                      <>
                        <div
                          ref={stripeMountRef}
                          style={{ marginBottom: "16px", minHeight: "120px" }}
                        />
                        <button
                          className="btn btn-primary"
                          type="button"
                          onClick={completeStripeAndBook}
                          disabled={paymentLoading}
                        >
                          {paymentLoading ? "Processing..." : `Pay ₹${netPayable}`}
                        </button>
                      </>
                    ) : demoMockIntent ? (
                      <button
                        className="btn btn-primary"
                        type="button"
                        onClick={completeRegisterDemoMockPayment}
                        disabled={paymentLoading}
                      >
                        {paymentLoading ? "Processing..." : "Complete demo payment"}
                      </button>
                    ) : (
                      <button
                        className="btn btn-primary"
                        type="button"
                        onClick={processPaymentAndBook}
                        disabled={paymentLoading}
                      >
                        {paymentLoading ? "Processing..." : `Pay ₹${netPayable}`}
                      </button>
                    )}
                    {EHR_SLOTS_POLL_MS_REG > 0 && usingEhr && (
                      <p className="text-muted" style={{ fontSize: "12px", marginTop: "10px" }}>
                        EHR slot lists auto-refresh about every {Math.round(EHR_SLOTS_POLL_MS_REG / 1000)}s after you expand a
                        provider.
                      </p>
                    )}
                  </>
                ) : (
                  <button
                    className="btn btn-success"
                    type="button"
                    onClick={processPaymentAndBook}
                    disabled={paymentLoading}
                  >
                    {paymentLoading ? "Processing..." : "Confirm Appointment (No Payment Required)"}
                  </button>
                )}

                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setStripePayCtx(null);
                    setDemoMockIntent(null);
                    setShowPayment(false);
                  }}
                  style={{ marginTop: "10px" }}
                  disabled={paymentLoading}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}



          {/* ✅ Success Modal */}
          {showSuccessModal && (
            <div className="modal-overlay">
              <div className="modal-card" style={{ textAlign: "center", padding: "32px" }}>
                <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                  <div style={{
                    width: "64px", height: "64px", borderRadius: "50%",
                    background: "#ecfdf5", color: "#10b981",
                    display: "flex", alignItems: "center", justifyContent: "center"
                  }}>
                    <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                </div>
                <h3 style={{ fontSize: "1.5rem", marginBottom: "8px" }}>Appointment Confirmed!</h3>
                <p className="text-muted" style={{ marginBottom: "24px" }}>
                  Your appointment with <strong>{selectedBooking?.doctor || "Doctor"}</strong> at <strong>{bookingSlot}</strong> has been successfully booked.
                </p>

                <div className="alert alert-info" style={{ marginBottom: "24px", textAlign: "left", fontSize: "14px" }}>
                  📧 <strong>Email Sent:</strong> A confirmation email has been sent to your registered email address with all the details.
                </div>

                <button
                  className="btn btn-primary"
                  onClick={() => router.push("/patient/history")}
                  style={{ width: "100%" }}
                >
                  Go to Appointments
                </button>
              </div>
            </div>
          )}

          {/* Doctor List */}
          {doctors.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <InboxIcon />
              </div>
              <p>{t.noDoctors}</p>
            </div>
          ) : (
            <div className="doctor-grid">
              {doctors
                .filter(doc => !selectedHospital || doc.hospitalId === selectedHospital)
                .map((doc, i) => (
                  <div key={i} className="doctor-card">
                    <div className="doctor-header">
                      <div className="doctor-avatar">
                        {doc.name.charAt(0)}
                      </div>
                      <div className="doctor-info">
                        <h3>{doc.name}</h3>
                        <p>{safeType} Specialist</p>
                      </div>
                    </div>

                    <div className="slots-section">
                      <div className="slots-label flex items-center gap-2">
                        <ClockIcon />
                        {t.slots}
                      </div>
                      <div className="slots-grid">
                        {usingEhr ? (
                          <>
                            {!Array.isArray(slotsByProvider[doc.id]) && (
                              <button
                                className="slot-btn"
                                onClick={() => loadSlotsForProvider(doc)}
                                disabled={!!slotsLoadingByProvider[doc.id]}
                              >
                                {slotsLoadingByProvider[doc.id] ? (
                                  <>
                                    <LoaderIcon /> Loading...
                                  </>
                                ) : (
                                  "Load slots"
                                )}
                              </button>
                            )}

                            {Array.isArray(slotsByProvider[doc.id]) &&
                              slotsByProvider[doc.id].slice(0, 8).map((s) => (
                                <button
                                  key={s.id}
                                  onClick={() => handleSlotSelect(doc, s)}
                                  className="slot-btn"
                                  disabled={isBooking}
                                >
                                  {s.label || s.start}
                                </button>
                              ))}
                          </>
                        ) : (
                          <>
                            {Array.isArray(doc.slots) &&
                              doc.slots.map((slot, idx) => (
                                <button
                                  key={idx}
                                  onClick={() => handleSlotSelect(doc.name, slot)}
                                  className="slot-btn"
                                  disabled={isBooking}
                                >
                                  {isBooking && bookingSlot === slot ? <LoaderIcon /> : slot}
                                </button>
                              ))}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Register() {
  return (
    <Suspense fallback={
      <div className="dashboard-wrapper">
        <div className="dashboard-container">
          <div className="dashboard-card">
            <div className="empty-state">
              <LoaderIcon />
              <p>Loading...</p>
            </div>
          </div>
        </div>
      </div>
    }>
      <RegisterContent />
    </Suspense>
  );
}