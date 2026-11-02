"use client";

import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import PatientPortalLayout from "@/components/PatientPortalLayout";
import { Star } from "lucide-react";
import PatientAppointmentsCalendar from "@/components/PatientAppointmentsCalendar";
import BookingSlotPicker from "@/components/BookingSlotPicker";
import EmergencyModal from "@/components/EmergencyModal";
import { normalizeBookingUrgency, strictestUrgency } from "@/lib/bookingUrgency";
import { normalizeSpecialtySlug } from "@/lib/specialtySlug";
import { BOOKING_SPECIALTY_OPTIONS } from "@/lib/bookingSpecialtyOptions";
import { LOCAL_FALLBACK_HOSPITALS } from "@/lib/localBookingHospitals";
import {
    loadStripeJs,
    loadRazorpayCheckoutScript,
    postBookingComplete,
    postBookingCheckout,
    openRazorpayCheckout,
} from "@/lib/payments/bookingPaymentClient";
import InsuranceVerificationProgress from "@/components/InsuranceVerificationProgress";

// Icons
const CalendarIcon = () => (
    <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

const ArrowLeftIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
    </svg>
);

const ClockIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
    </svg>
);

const AlertIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
);

const EmergencyIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 19H5c-1 0-2-1-2-2V7c0-1 1-2 2-2h3" />
        <path d="M16 5h3c1 0 2 1 2 2v10c0 1-1 2-2 2h-3" />
        <line x1="12" y1="4" x2="12" y2="20" />
        <line x1="8" y1="12" x2="16" y2="12" />
    </svg>
);

const UserIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
    </svg>
);

const CheckIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

const LoaderIcon = () => (
    <svg className="icon-md animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
);

const InfoCircleIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
);

const STORED_SYMPTOMS_MAX_LEN = 4000;

const CONSULTATION_FEE_MAP = {
    "general-physician": 500,
    cardiologist: 1500,
    dermatologist: 800,
};

/** Client poll interval for EHR slots while a doctor is selected on the book page (0 = off). Set at build time. */
const EHR_SLOTS_POLL_MS = (() => {
    try {
        const n = Number(process.env.NEXT_PUBLIC_EHR_SLOTS_POLL_MS);
        return Number.isFinite(n) && n >= 5000 ? n : 0;
    } catch {
        return 0;
    }
})();

const URGENCY_LEVELS = {
    routine: {
        label: "Routine",
        description: "Non-urgent, schedule within days/weeks",
        color: "#10b981",
        bgColor: "rgba(16, 185, 129, 0.1)",
        icon: ClockIcon
    },
    urgent: {
        label: "Urgent",
        description: "Needs attention within 24-48 hours",
        color: "#f59e0b",
        bgColor: "rgba(245, 158, 11, 0.1)",
        icon: AlertIcon
    },
    emergency: {
        label: "Emergency",
        description: "Immediate medical attention required",
        color: "#ef4444",
        bgColor: "rgba(239, 68, 68, 0.1)",
        icon: EmergencyIcon
    }
};

/** Same string as POST `/api/appointments` body `slot` (directory booking). */
function localDirectorySlotKey(slot) {
    return `${slot.date} | ${slot.time}`.trim();
}

function ehrSlotKey(s) {
    return `${s.start} | ${s.label || s.start}`.trim();
}

/** Local calendar YYYY-MM-DD (avoid `toISOString()` which is UTC and can be “yesterday”). */
function localCalendarYmd(d = new Date()) {
    const x = new Date(d);
    const y = x.getFullYear();
    const mo = String(x.getMonth() + 1).padStart(2, "0");
    const da = String(x.getDate()).padStart(2, "0");
    return `${y}-${mo}-${da}`;
}

/** Add days to a local calendar YYYY-MM-DD. */
function addCalendarDaysYmd(ymd, deltaDays) {
    const [y, mo, da] = String(ymd || "")
        .split("-")
        .map((n) => Number(n));
    if (!y || !mo || !da) return localCalendarYmd();
    const x = new Date(y, mo - 1, da);
    x.setDate(x.getDate() + deltaDays);
    return localCalendarYmd(x);
}

function humanizeDoctorSlug(slug) {
    if (!slug || typeof slug !== "string") return "";
    return slug
        .split("-")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");
}

function specialtyLabelFromBookingSlug(slug) {
    if (!slug || typeof slug !== "string") return "";
    const norm = normalizeSpecialtySlug(slug);
    const o = BOOKING_SPECIALTY_OPTIONS.find((x) => x.slug === norm);
    return o?.label || humanizeDoctorSlug(norm || slug);
}

/** @param {number} consultationFee @param {object|null|undefined} coverage */
function patientPortionFromCoverage(consultationFee, coverage) {
    if (!coverage || coverage.unconfigured) return consultationFee;
    const ep = coverage.estimatedPatientPay;
    if (typeof ep === "number" && Number.isFinite(ep)) {
        return Math.min(Math.max(0, ep), consultationFee);
    }
    return consultationFee;
}

function recommendedLineFromDiagnose(data) {
    const s = data?.specialist;
    if (typeof s === "string" && s.trim()) return s.trim();
    return humanizeDoctorSlug(data?.doctorType) || "General physician";
}

function BookingSectionPlaceholder({ Icon, title, description }) {
    return (
        <div
            className="flex flex-1 w-full flex-col items-center justify-center gap-3 text-center rounded-xl border border-dashed px-5 py-10 min-h-[min(280px,40vh)]"
            style={{
                borderColor: "var(--neutral-300)",
                background: "rgba(241, 245, 249, 0.72)",
            }}
        >
            <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
                style={{ background: "var(--primary-50)", color: "var(--primary-600)" }}
            >
                <Icon />
            </div>
            <p className="text-sm font-semibold m-0" style={{ color: "var(--neutral-800)" }}>
                {title}
            </p>
            <p className="text-sm leading-relaxed max-w-[32ch] m-0" style={{ color: "var(--neutral-600)" }}>
                {description}
            </p>
        </div>
    );
}

/**
 * @param {{ mode: "calendar" | "book"; sidebarActive: "appointments" | "book-appointment" }} props
 */
export default function AppointmentBookingClient({ mode, sidebarActive }) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [loading, setLoading] = useState(true);
    const [step, setStep] = useState(1);
    const [myAppointments, setMyAppointments] = useState([]);
    const [appointmentsLoading, setAppointmentsLoading] = useState(false);

    // Form state
    const [symptoms, setSymptoms] = useState("");
    const [urgency, setUrgency] = useState(null);
    /** Provisional urgency from home chat / workflow; merged with /api/diagnose using strictestUrgency. */
    const handoffUrgencyRef = useRef(null);
    /** Apply `prefDoctorName` from URL once directory/EHR providers are ready. */
    const prefDoctorDeepLinkRef = useRef(false);

    useEffect(() => {
        let cancelled = false;
        try {
            const lsU = localStorage.getItem("urgency");
            if (lsU) {
                handoffUrgencyRef.current = normalizeBookingUrgency(lsU);
            }
        } catch {
            /* ignore */
        }
        let tid = null;
        try {
            tid = localStorage.getItem("bookingChatThreadId");
        } catch {
            /* ignore */
        }
        if (tid && tid.length >= 8) {
            fetch(`/api/chat/workflow-state?threadId=${encodeURIComponent(tid)}`, {
                credentials: "include",
            })
                .then((r) => (r.ok ? r.json() : null))
                .then((j) => {
                    if (cancelled || !j?.data?.suggestedUrgency) return;
                    const w = normalizeBookingUrgency(j.data.suggestedUrgency);
                    handoffUrgencyRef.current = strictestUrgency(handoffUrgencyRef.current, w);
                })
                .catch(() => {});
        }
        return () => {
            cancelled = true;
        };
    }, []);

    const searchSig = searchParams?.toString?.() ?? "";
    const fromCareAgent = searchParams?.get("from") === "care";
    const prefDoctorNameParam = searchParams?.get("prefDoctorName")?.trim() ?? "";

    useEffect(() => {
        if (status !== "authenticated" || !patient?.id) return;
        const spec = searchParams.get("specialty");
        const ref = searchParams.get("referralId");
        if (ref?.trim()) {
            setReferralIdFromLink(ref.trim());
        }
        if (spec?.trim()) {
            const slug = normalizeSpecialtySlug(spec.trim());
            setSelectedDoctorType(slug);
            setRecommendedSpecialtyLine(humanizeDoctorSlug(slug));
        }
    }, [status, patient?.id, searchParams]);

    useEffect(() => {
        try {
            const stored = localStorage.getItem("currentSymptoms");
            const t = typeof stored === "string" ? stored.trim() : "";
            if (t) {
                setSymptoms((prev) =>
                    prev.trim() ? prev : t.slice(0, STORED_SYMPTOMS_MAX_LEN)
                );
            }
        } catch {
            /* ignore */
        }
    }, []);
    const [aiAnalysis, setAiAnalysis] = useState(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [selectedDoctorType, setSelectedDoctorType] = useState(null);
    const [referralIdFromLink, setReferralIdFromLink] = useState(null);
    const [selectedDoctor, setSelectedDoctor] = useState(null);
    const [selectedSlot, setSelectedSlot] = useState(null);
    const [hospitals, setHospitals] = useState([]);
    const [usingEhr, setUsingEhr] = useState(false);
    const [selectedHospital, setSelectedHospital] = useState("");
    const [providers, setProviders] = useState([]);
    const [slots, setSlots] = useState([]);
    const [slotsLoading, setSlotsLoading] = useState(false);
    const [booking, setBooking] = useState(false);
    const [bookingSuccess, setBookingSuccess] = useState(false);
    /** @type {React.MutableRefObject<string>} */
    const bookingSuccessDetailsRef = useRef("");
    const [bookingSuccessPopup, setBookingSuccessPopup] = useState(/** @type {null | { details: string }} */ (null));
    const [bookingError, setBookingError] = useState(null);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    /** choose: pick insurance vs direct | insurance: verify | checkout: pay */
    const [paymentModalPhase, setPaymentModalPhase] = useState("choose");
    const [insuranceMemberId, setInsuranceMemberId] = useState("");
    const [insurancePayerId, setInsurancePayerId] = useState("");
    const [checkoutInsuranceLoading, setCheckoutInsuranceLoading] = useState(false);
    const [insuranceProgressPhase, setInsuranceProgressPhase] = useState("idle");
    const [checkoutEligibility, setCheckoutEligibility] = useState(null);
    const [checkoutCoverage, setCheckoutCoverage] = useState(null);
    const [checkoutCoverageCode, setCheckoutCoverageCode] = useState(null);
    const [priorAuthBlocked, setPriorAuthBlocked] = useState(false);
    const [checkoutError, setCheckoutError] = useState(null);
    const [paymentModalNet, setPaymentModalNet] = useState(0);
    const [paymentLoading, setPaymentLoading] = useState(false);
    const [stripePayCtx, setStripePayCtx] = useState(null);
    const [demoMockIntent, setDemoMockIntent] = useState(null);
    const stripeMountRef = useRef(null);
    const stripeInstanceRef = useRef(null);
    const [showEmergencyModal, setShowEmergencyModal] = useState(false);
    const [occupiedSlots, setOccupiedSlots] = useState([]);
    const [occupiedSlotIds, setOccupiedSlotIds] = useState([]);
    const [slotsOccupancyLoading, setSlotsOccupancyLoading] = useState(false);
    /** First day (inclusive) of the EHR slot query window; end is start + 6 days. */
    const [ehrRangeStart, setEhrRangeStart] = useState(() => localCalendarYmd());
    const [diagnoseError, setDiagnoseError] = useState(null);
    const [recommendedSpecialtyLine, setRecommendedSpecialtyLine] = useState("");
    const [doctorProfileModal, setDoctorProfileModal] = useState(null);

    const handleBookingSpecialtyChange = useCallback(
        (e) => {
            const raw = e.target.value;
            if (!raw) {
                setSelectedDoctorType(null);
                setRecommendedSpecialtyLine("");
                setSelectedDoctor(null);
                setSelectedSlot(null);
                setSlots([]);
                try {
                    const p = new URLSearchParams(searchParams.toString());
                    p.delete("specialty");
                    const qs = p.toString();
                    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
                } catch {
                    /* ignore */
                }
                return;
            }
            const slug = normalizeSpecialtySlug(raw);
            setSelectedDoctorType(slug);
            setRecommendedSpecialtyLine(humanizeDoctorSlug(slug));
            setSelectedDoctor(null);
            setSelectedSlot(null);
            setSlots([]);
            try {
                const p = new URLSearchParams(searchParams.toString());
                p.set("specialty", slug);
                router.replace(`${pathname}?${p}`, { scroll: false });
            } catch {
                /* ignore */
            }
        },
        [pathname, router, searchParams]
    );
    const [directoryDoctors, setDirectoryDoctors] = useState([]);
    const [directoryDoctorsLoading, setDirectoryDoctorsLoading] = useState(false);
    const [directoryDoctorsError, setDirectoryDoctorsError] = useState(null);

    const closeDoctorProfileModal = useCallback(() => setDoctorProfileModal(null), []);

    const consultationFee = useMemo(
        () => CONSULTATION_FEE_MAP[selectedDoctorType] || 500,
        [selectedDoctorType]
    );

    const slotKeyForCheckout = useMemo(() => {
        if (!selectedSlot || !selectedDoctor) return null;
        if (usingEhr) return ehrSlotKey(selectedSlot);
        return localDirectorySlotKey(selectedSlot);
    }, [selectedSlot, selectedDoctor, usingEhr]);

    useEffect(() => {
        if (!doctorProfileModal) return undefined;
        const onKey = (e) => {
            if (e.key === "Escape") closeDoctorProfileModal();
        };
        document.addEventListener("keydown", onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = prev;
        };
    }, [doctorProfileModal, closeDoctorProfileModal]);

    useEffect(() => {
        if (usingEhr || mode !== "book" || !selectedDoctorType) {
            return undefined;
        }
        let cancelled = false;
        (async () => {
            prefDoctorDeepLinkRef.current = false;
            setDirectoryDoctorsLoading(true);
            setDirectoryDoctorsError(null);
            try {
                const res = await fetch(
                    `/api/doctors?type=${encodeURIComponent(selectedDoctorType)}`,
                    { credentials: "include" }
                );
                const data = await res.json();
                if (cancelled) return;
                if (!res.ok) {
                    throw new Error(typeof data.error === "string" ? data.error : "Failed to load doctors");
                }
                const list = Array.isArray(data.doctors) ? data.doctors : [];
                setDirectoryDoctors(list);
                if (!cancelled) {
                    const pref =
                        typeof window !== "undefined"
                            ? new URLSearchParams(window.location.search).get("prefDoctorName")
                            : null;
                    const want = typeof pref === "string" ? pref.trim() : "";
                    if (want && !prefDoctorDeepLinkRef.current) {
                        prefDoctorDeepLinkRef.current = true;
                        const lp = want.toLowerCase();
                        const match = list.find((d) => String(d.name || "").trim().toLowerCase() === lp);
                        if (match) {
                            setSelectedDoctor({ ...match, source: "directory" });
                            setSelectedSlot(null);
                            setSlots([]);
                        }
                    }
                }
            } catch (e) {
                if (!cancelled) {
                    setDirectoryDoctorsError(e instanceof Error ? e.message : "Failed to load doctors");
                    setDirectoryDoctors([]);
                }
            } finally {
                if (!cancelled) setDirectoryDoctorsLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [usingEhr, mode, selectedDoctorType, prefDoctorNameParam]);

    const doctorsForStep3 = useMemo(() => {
        if (usingEhr && hospitals.length > 0) {
            const hosp = hospitals.find((h) => h.id === selectedHospital);
            const hName = hosp?.name || "Hospital";
            return providers.map((p) => ({
                id: p.id,
                name: p.name || "Provider",
                specialty: p.specialty || null,
                specialization: p.specialty || null,
                hospital: hName,
                location: `Main campus · ${hName}. Reception can direct you to the correct OPD / department.`,
                experience: null,
                source: "ehr",
            }));
        }
        return directoryDoctors.map((d) => ({ ...d, source: "directory" }));
    }, [usingEhr, hospitals, selectedHospital, providers, directoryDoctors]);

    const isSameDoctor = (a, b) => {
        if (!a || !b) return false;
        if (a.id != null && b.id != null) return a.id === b.id;
        return a.name === b.name;
    };

    useEffect(() => {
        if (status === "loading") return;
        if (status === "unauthenticated") {
            router.push("/patient/register");
            setLoading(false);
            return;
        }

        const params = new URLSearchParams(window.location.search);
        const specialtyParam = params.get('specialty');
        if (specialtyParam) {
            setSelectedDoctorType(specialtyParam);
            try {
                const u = localStorage.getItem("urgency");
                setUrgency(u ? normalizeBookingUrgency(u) : "routine");
            } catch {
                setUrgency("routine");
            }
        }

        setLoading(false);
    }, [router, status]);

    useEffect(() => {
        if (mode !== "calendar") return;
        const sp = new URLSearchParams(window.location.search).get("specialty");
        if (sp) {
            router.replace(`/patient/appointments/book?specialty=${encodeURIComponent(sp)}`);
        }
    }, [mode, router]);

    useEffect(() => {
        if (status !== "authenticated" || !patient?.id) return;
        let cancelled = false;
        const load = async () => {
            setAppointmentsLoading(true);
            try {
                const res = await fetch("/api/appointments", { credentials: "include" });
                const data = await res.json();
                const appts = Array.isArray(data) ? data : [];
                if (cancelled) return;
                setMyAppointments(appts);
            } catch (e) {
                if (cancelled) return;
                console.error("Failed to load appointments:", e);
                setMyAppointments([]);
            } finally {
                if (cancelled) return;
                setAppointmentsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [status, patient?.id, pathname]);

    useEffect(() => {
        if (mode !== "calendar" || status !== "authenticated" || !patient?.id) return undefined;
        const onVis = () => {
            if (document.visibilityState !== "visible") return;
            fetch("/api/appointments", { credentials: "include" })
                .then((r) => r.json())
                .then((data) => {
                    if (Array.isArray(data)) setMyAppointments(data);
                })
                .catch(() => {});
        };
        document.addEventListener("visibilitychange", onVis);
        return () => document.removeEventListener("visibilitychange", onVis);
    }, [mode, status, patient?.id]);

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
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        let cancelled = false;
        const fetchProviders = async () => {
            if (!usingEhr || !selectedHospital || !selectedDoctorType) {
                setProviders([]);
                return;
            }
            try {
                prefDoctorDeepLinkRef.current = false;
                const res = await fetch(`/api/providers?hospitalId=${encodeURIComponent(selectedHospital)}&specialty=${encodeURIComponent(selectedDoctorType)}`);
                const data = await res.json();
                const ps = Array.isArray(data?.providers) ? data.providers : [];
                if (cancelled) return;
                setProviders(ps);
                const pref =
                    typeof window !== "undefined"
                        ? new URLSearchParams(window.location.search).get("prefDoctorName")
                        : null;
                const want = typeof pref === "string" ? pref.trim() : "";
                if (want && !prefDoctorDeepLinkRef.current) {
                    prefDoctorDeepLinkRef.current = true;
                    const lp = want.toLowerCase();
                    const match = ps.find((p) => String(p.name || "").trim().toLowerCase() === lp);
                    if (match) {
                        const hosp = hospitals.find((h) => h.id === selectedHospital);
                        const hName = hosp?.name || "Hospital";
                        setSelectedDoctor({
                            id: match.id,
                            name: match.name || want,
                            specialty: match.specialty || null,
                            specialization: match.specialty || null,
                            hospital: hName,
                            location: `Main campus · ${hName}. Reception can direct you to the correct OPD / department.`,
                            experience: null,
                            source: "ehr",
                        });
                        setSelectedSlot(null);
                        setSlots([]);
                    }
                }
            } catch (e) {
                if (cancelled) return;
                console.error("Failed to load providers:", e);
                setProviders([]);
            }
        };
        fetchProviders();
        return () => { cancelled = true; };
    }, [usingEhr, selectedHospital, selectedDoctorType, hospitals, prefDoctorNameParam]);

    const occupiedSlotSet = useMemo(
        () => new Set(occupiedSlots.map((s) => String(s).trim())),
        [occupiedSlots]
    );

    const occupiedSlotIdsSet = useMemo(
        () => new Set(occupiedSlotIds.map((s) => String(s).trim()).filter(Boolean)),
        [occupiedSlotIds]
    );

    useEffect(() => {
        if (mode !== "book" || !selectedDoctor?.name || status !== "authenticated") return undefined;
        let cancelled = false;
        setSlotsOccupancyLoading(true);
        (async () => {
            try {
                let url = `/api/appointments?occupancyForDoctorName=${encodeURIComponent(selectedDoctor.name)}`;
                if (usingEhr && selectedDoctor?.id && selectedHospital) {
                    url += `&providerId=${encodeURIComponent(selectedDoctor.id)}&hospitalId=${encodeURIComponent(selectedHospital)}`;
                }
                const res = await fetch(url, { credentials: "include" });
                const data = await res.json();
                if (cancelled) return;
                setOccupiedSlots(Array.isArray(data.occupiedSlots) ? data.occupiedSlots : []);
                setOccupiedSlotIds(Array.isArray(data.occupiedSlotIds) ? data.occupiedSlotIds : []);
            } catch {
                if (!cancelled) {
                    setOccupiedSlots([]);
                    setOccupiedSlotIds([]);
                }
            } finally {
                if (!cancelled) setSlotsOccupancyLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [mode, selectedDoctor?.name, selectedDoctor?.id, selectedHospital, usingEhr, status]);

    useEffect(() => {
        if (mode !== "book") return;
        setBookingError(null);
    }, [mode, selectedDoctor?.id, selectedDoctor?.name]);

    useEffect(() => {
        if (!selectedSlot || !selectedDoctor) return;
        if (!usingEhr && (!selectedSlot.date || !selectedSlot.time)) return;
        const key = usingEhr ? ehrSlotKey(selectedSlot) : localDirectorySlotKey(selectedSlot);
        const idTaken = usingEhr && selectedSlot.id && occupiedSlotIdsSet.has(String(selectedSlot.id));
        if (occupiedSlotSet.has(key) || idTaken) setSelectedSlot(null);
    }, [occupiedSlotSet, occupiedSlotIdsSet, selectedSlot, selectedDoctor, usingEhr]);

    const ehrRangeEnd = useMemo(() => addCalendarDaysYmd(ehrRangeStart, 6), [ehrRangeStart]);

    const loadEhrSlots = useCallback(
        async (opts = {}) => {
            const refresh = Boolean(opts.refresh);
            if (!usingEhr || !selectedHospital || !selectedDoctor?.id) return;
            setSlotsLoading(true);
            try {
                let url = `/api/availability/slots?hospitalId=${encodeURIComponent(selectedHospital)}&providerId=${encodeURIComponent(
                    selectedDoctor.id
                )}&date=${encodeURIComponent(ehrRangeStart)}&endDate=${encodeURIComponent(ehrRangeEnd)}`;
                if (refresh) url += "&refresh=1";
                const res = await fetch(url, { credentials: "include" });
                const data = await res.json();
                setSlots(Array.isArray(data?.slots) ? data.slots : []);
            } catch (e) {
                console.error("Failed to load slots:", e);
                setSlots([]);
            } finally {
                setSlotsLoading(false);
            }
        },
        [usingEhr, selectedHospital, selectedDoctor?.id, ehrRangeStart, ehrRangeEnd]
    );

    useEffect(() => {
        if (!usingEhr) return;
        const t = localCalendarYmd();
        if (ehrRangeStart < t) setEhrRangeStart(t);
    }, [usingEhr, ehrRangeStart]);

    const [ehrPastSlotClock, setEhrPastSlotClock] = useState(0);
    useEffect(() => {
        if (!usingEhr) return undefined;
        const id = setInterval(() => setEhrPastSlotClock((n) => n + 1), 30_000);
        return () => clearInterval(id);
    }, [usingEhr]);

    const ehrSlotsBookable = useMemo(() => {
        if (!usingEhr) return slots;
        const now = Date.now();
        return slots.filter((s) => {
            const t = s.start ? Date.parse(s.start) : NaN;
            return Number.isFinite(t) && t > now;
        });
    }, [usingEhr, slots, ehrPastSlotClock]);

    useEffect(() => {
        if (!usingEhr || !selectedSlot?.id) return;
        const still = ehrSlotsBookable.some((s) => s.id === selectedSlot.id);
        if (!still) setSelectedSlot(null);
    }, [usingEhr, ehrSlotsBookable, selectedSlot]);

    useEffect(() => {
        if (mode !== "book" || !usingEhr || !selectedHospital || !selectedDoctor?.id) return undefined;
        void loadEhrSlots({ refresh: false });
    }, [mode, usingEhr, selectedHospital, selectedDoctor?.id, ehrRangeStart, ehrRangeEnd, loadEhrSlots]);

    useEffect(() => {
        if (mode !== "book" || !usingEhr || !selectedHospital || !selectedDoctor?.id || EHR_SLOTS_POLL_MS <= 0) {
            return undefined;
        }
        const t = setInterval(() => {
            void loadEhrSlots({ refresh: true });
        }, EHR_SLOTS_POLL_MS);
        return () => clearInterval(t);
    }, [mode, usingEhr, selectedHospital, selectedDoctor?.id, loadEhrSlots]);

    // AI-powered symptom analysis
    const analyzeSymptoms = async () => {
        if (!symptoms.trim()) return;

        setAnalyzing(true);
        setDiagnoseError(null);
        try {
            const response = await fetch("/api/diagnose", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    symptoms,
                    language: "en",
                    patientContext: patient ? {
                        chronicConditions: patient.chronicConditions || [],
                        surgeries: patient.surgeries || []
                    } : null
                })
            });

            if (!response.ok) {
                let msg = `Analysis failed (${response.status}).`;
                try {
                    const j = await response.json();
                    if (j && typeof j.error === "string") msg = j.error;
                } catch {
                    /* ignore */
                }
                setDiagnoseError(msg);
                return;
            }

            const data = await response.json();
            const urgencyNorm = normalizeBookingUrgency(data.urgency);
            // Do not let the model downgrade chat / router handoff (emergency > urgent > routine).
            const merged = strictestUrgency(handoffUrgencyRef.current, urgencyNorm);
            handoffUrgencyRef.current = null;
            const recLine = recommendedLineFromDiagnose(data);
            setRecommendedSpecialtyLine(recLine);
            setAiAnalysis(data);
            setUrgency(merged);
            setSelectedDoctorType(data.doctorType);
        } catch (error) {
            console.error("Analysis failed:", error);
            setDiagnoseError(
                error instanceof Error ? error.message : "Network error while analyzing symptoms."
            );
        } finally {
            setAnalyzing(false);
        }
    };

    const directorySlotReady =
        Boolean(selectedSlot?.date && selectedSlot?.time);
    const ehrSlotReady = Boolean(usingEhr && selectedSlot?.id);
    const slotReadyForBooking = usingEhr ? ehrSlotReady : directorySlotReady;

    const careAssistantSlotSummary = useMemo(() => {
        if (!selectedSlot || !selectedDoctor) return "";
        if (usingEhr) {
            const s = String(selectedSlot.label || selectedSlot.start || "").trim();
            return s || "the selected time";
        }
        const d = selectedSlot.date || "";
        const t = selectedSlot.time || "";
        if (!d || !t) return "";
        return `${d} at ${t}`;
    }, [selectedSlot, selectedDoctor, usingEhr]);

    useLayoutEffect(() => {
        const doctor = selectedDoctor?.name?.trim() || "";
        const spec = specialtyLabelFromBookingSlug(selectedDoctorType);
        const slot =
            careAssistantSlotSummary ||
            (selectedSlot?.label ? String(selectedSlot.label).trim() : "") ||
            "";
        const slotPart = slot || "your selected time";
        const parts = [];
        if (doctor) parts.push(doctor);
        if (spec) parts.push(spec);
        parts.push(slotPart);
        bookingSuccessDetailsRef.current = parts.filter(Boolean).join(" · ");
    }, [selectedDoctor, selectedDoctorType, selectedSlot, careAssistantSlotSummary]);

    const careAssistantReadyToConfirm =
        fromCareAgent &&
        mode === "book" &&
        Boolean(selectedDoctor) &&
        Boolean(selectedSlot) &&
        slotReadyForBooking &&
        !slotsOccupancyLoading &&
        !booking &&
        !bookingError;

    const refreshOccupancyAfterConflict = useCallback(async () => {
        if (!selectedDoctor?.name) return;
        try {
            let occUrl = `/api/appointments?occupancyForDoctorName=${encodeURIComponent(selectedDoctor.name)}`;
            if (usingEhr && selectedDoctor?.id && selectedHospital) {
                occUrl += `&providerId=${encodeURIComponent(selectedDoctor.id)}&hospitalId=${encodeURIComponent(selectedHospital)}`;
            }
            const occ = await fetch(occUrl, { credentials: "include" });
            const data = await occ.json();
            setOccupiedSlots(Array.isArray(data.occupiedSlots) ? data.occupiedSlots : []);
            setOccupiedSlotIds(Array.isArray(data.occupiedSlotIds) ? data.occupiedSlotIds : []);
        } catch {
            /* ignore */
        }
    }, [selectedDoctor?.name, selectedDoctor?.id, selectedHospital, usingEhr]);

    const handleBookingCompleteError = useCallback(
        async (response, errCode) => {
            const status = response?.status ?? 0;
            const shouldRefreshEhrSlots =
                usingEhr &&
                (status === 409 ||
                    status === 404 ||
                    errCode === "SLOT_UNAVAILABLE" ||
                    errCode === "SLOT_NOT_FOUND" ||
                    errCode === "SLOT_TIME_MISMATCH" ||
                    errCode === "EHR_BOOKING_CONFLICT");
            if (shouldRefreshEhrSlots) {
                void loadEhrSlots({ refresh: true });
            }
            if (status === 409 || errCode === "LOCAL_SLOT_CONFLICT") {
                await refreshOccupancyAfterConflict();
            }
        },
        [usingEhr, loadEhrSlots, refreshOccupancyAfterConflict]
    );

    const buildAppointmentPayload = useCallback(() => {
        let bookingThreadId = null;
        try {
            const t = localStorage.getItem("bookingChatThreadId");
            if (t && String(t).trim().length >= 8) {
                bookingThreadId = String(t).trim();
            }
        } catch {
            /* ignore */
        }
        const hospitalName =
            (usingEhr && hospitals.length > 0
                ? hospitals.find((h) => h.id === selectedHospital)?.name
                : LOCAL_FALLBACK_HOSPITALS.find((h) => h.id === selectedHospital)?.name) || null;
        return {
            patientId: patient?.id,
            patientName: patient?.name || "Guest",
            doctorType: selectedDoctorType,
            doctorName: selectedDoctor.name,
            hospitalId: usingEhr ? selectedHospital || null : null,
            hospitalName,
            providerId: usingEhr ? selectedDoctor.id : null,
            slotId: usingEhr ? selectedSlot.id : null,
            slot: usingEhr ? ehrSlotKey(selectedSlot) : localDirectorySlotKey(selectedSlot),
            symptoms,
            urgency,
            appointmentType: "consultation",
            ...(referralIdFromLink ? { referralId: referralIdFromLink } : {}),
            ...(bookingThreadId ? { sourceChatThreadId: bookingThreadId } : {}),
        };
    }, [
        patient?.id,
        patient?.name,
        selectedDoctorType,
        selectedDoctor,
        selectedHospital,
        selectedSlot,
        usingEhr,
        hospitals,
        symptoms,
        urgency,
        referralIdFromLink,
    ]);

    const finalizeBookingSuccess = useCallback(() => {
        try {
            localStorage.removeItem("bookingChatThreadId");
        } catch {
            /* ignore */
        }
        const details = bookingSuccessDetailsRef.current.trim() || "your appointment";
        setBookingSuccessPopup({ details });
        setShowPaymentModal(false);
        setDemoMockIntent(null);
        setStripePayCtx(null);
        setBooking(false);
        setBookingSuccess(true);
        setStep(5);
    }, []);

    const resetPaymentModalState = useCallback(() => {
        setPaymentModalPhase("choose");
        setInsuranceMemberId("");
        setInsurancePayerId("");
        setCheckoutInsuranceLoading(false);
        setInsuranceProgressPhase("idle");
        setCheckoutEligibility(null);
        setCheckoutCoverage(null);
        setCheckoutCoverageCode(null);
        setPriorAuthBlocked(false);
        setCheckoutError(null);
    }, []);

    const closePaymentModal = useCallback(() => {
        setShowPaymentModal(false);
        setDemoMockIntent(null);
        setStripePayCtx(null);
        resetPaymentModalState();
    }, [resetPaymentModalState]);

    const runInsuranceVerification = useCallback(
        async (priorAuthAcknowledged) => {
            if (!patient?.id || !slotKeyForCheckout) return;
            setCheckoutError(null);
            setPriorAuthBlocked(false);
            setCheckoutInsuranceLoading(true);
            setInsuranceProgressPhase("eligibility");
            try {
                await new Promise((r) => setTimeout(r, 180));
                setInsuranceProgressPhase("coverage");
                const data = await postBookingCheckout({
                    skipInsurance: false,
                    skipPayment: true,
                    memberId: insuranceMemberId.trim(),
                    payerId: insurancePayerId.trim(),
                    procedureCode: "99213",
                    placeOfService: "11",
                    slot: slotKeyForCheckout,
                    hospitalId: usingEhr ? selectedHospital || undefined : undefined,
                    priorAuthAcknowledged: priorAuthAcknowledged === true,
                });
                setCheckoutEligibility(data.eligibility ?? null);
                setCheckoutCoverage(data.coverage ?? null);
                setCheckoutCoverageCode(data.coverageCode ?? null);
                const net = patientPortionFromCoverage(consultationFee, data.coverage);
                setInsuranceProgressPhase("done");
                if (net <= 0) {
                    setShowPaymentModal(false);
                    resetPaymentModalState();
                    await postBookingComplete({
                        skipPayment: true,
                        appointment: buildAppointmentPayload(),
                    });
                    finalizeBookingSuccess();
                    return;
                }
                setPaymentModalNet(net);
                setPaymentModalPhase("checkout");
            } catch (e) {
                if (e?.status === 428) {
                    setPriorAuthBlocked(true);
                    setInsuranceProgressPhase("idle");
                } else {
                    setCheckoutError(e?.message || "Insurance verification failed");
                    setInsuranceProgressPhase("idle");
                }
            } finally {
                setCheckoutInsuranceLoading(false);
            }
        },
        [
            patient?.id,
            slotKeyForCheckout,
            insuranceMemberId,
            insurancePayerId,
            usingEhr,
            selectedHospital,
            consultationFee,
            buildAppointmentPayload,
            finalizeBookingSuccess,
            resetPaymentModalState,
        ]
    );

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

    const processPaymentStart = useCallback(async () => {
        if (!patient?.id) return;
        setPaymentLoading(true);
        try {
            const amountMinorUnits = Math.round(paymentModalNet * 100);
            const checkoutPayload = {
                skipInsurance: true,
                skipPayment: false,
                amountMinorUnits,
                currency: "INR",
                rail: "upi",
                slot: slotKeyForCheckout || undefined,
                hospitalId: usingEhr ? selectedHospital || undefined : undefined,
            };
            const data = await postBookingCheckout(checkoutPayload);
            const intent = data.paymentIntent;
            if (!intent) {
                throw new Error("Payment could not be started");
            }
            if (intent.mock) {
                setDemoMockIntent(intent);
                return;
            }
            if (intent.psp === "stripe" && intent.stripeClientSecret && intent.stripePublishableKey) {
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
                    await postBookingComplete({
                        skipPayment: false,
                        payment: {
                            intentId: response.razorpay_order_id,
                            razorpayPaymentId: response.razorpay_payment_id,
                            razorpaySignature: response.razorpay_signature,
                        },
                        appointment: buildAppointmentPayload(),
                    });
                },
            });
            finalizeBookingSuccess();
        } catch (err) {
            if (err?.code !== "dismissed") {
                const st = err?.status;
                const code = err?.code;
                if (st || code) {
                    await handleBookingCompleteError({ status: st || 500 }, code);
                }
                alert(err?.message || "Payment failed.");
            }
        } finally {
            setPaymentLoading(false);
        }
    }, [
        patient?.id,
        paymentModalNet,
        buildAppointmentPayload,
        finalizeBookingSuccess,
        handleBookingCompleteError,
        slotKeyForCheckout,
        usingEhr,
        selectedHospital,
    ]);

    const completeDemoMockPayment = useCallback(async () => {
        if (!demoMockIntent?.id) return;
        setPaymentLoading(true);
        try {
            await postBookingComplete({
                skipPayment: false,
                payment: { intentId: demoMockIntent.id },
                appointment: buildAppointmentPayload(),
            });
            finalizeBookingSuccess();
        } catch (e) {
            const st = e?.status;
            const code = e?.code;
            if (st || code) {
                await handleBookingCompleteError({ status: st || 500 }, code);
            }
            alert(e?.message || "Booking failed");
        } finally {
            setPaymentLoading(false);
        }
    }, [demoMockIntent, buildAppointmentPayload, finalizeBookingSuccess, handleBookingCompleteError]);

    const completeStripePayment = useCallback(async () => {
        const ctx = stripeInstanceRef.current;
        if (!ctx?.stripe || !ctx.elements || !stripePayCtx) return;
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
            await postBookingComplete({
                skipPayment: false,
                payment: { intentId: stripePayCtx.intentId, psp: "stripe" },
                appointment: buildAppointmentPayload(),
            });
            finalizeBookingSuccess();
        } catch (e) {
            const st = e?.status;
            const code = e?.code;
            if (st || code) {
                await handleBookingCompleteError({ status: st || 500 }, code);
            }
            if (e?.message) alert(e.message);
            else alert("Payment failed");
        } finally {
            setPaymentLoading(false);
        }
    }, [stripePayCtx, buildAppointmentPayload, finalizeBookingSuccess, handleBookingCompleteError]);

    // Book appointment (payment when fee > 0; otherwise skip payment)
    const bookAppointment = async () => {
        if (!selectedDoctor || !selectedSlot) return;
        if (normalizeBookingUrgency(urgency) === "emergency") {
            setBookingError(
                "Emergency visits cannot be booked online. Please use emergency services or change urgency if this is not an emergency."
            );
            return;
        }

        setBookingError(null);

        if (usingEhr && selectedHospital && selectedDoctor?.id && selectedSlot?.id) {
            try {
                let verifyUrl = `/api/availability/slots?hospitalId=${encodeURIComponent(
                    selectedHospital
                )}&providerId=${encodeURIComponent(selectedDoctor.id)}&date=${encodeURIComponent(
                    ehrRangeStart
                )}&endDate=${encodeURIComponent(ehrRangeEnd)}&refresh=1`;
                const vres = await fetch(verifyUrl, { credentials: "include" });
                const vdata = await vres.json().catch(() => ({}));
                const stillFree = Array.isArray(vdata?.slots) && vdata.slots.some((s) => s.id === selectedSlot.id);
                if (!stillFree) {
                    setBookingError("That time slot is no longer available. Please choose another time.");
                    setSelectedSlot(null);
                    await loadEhrSlots({ refresh: false });
                    return;
                }
            } catch {
                setBookingError("Could not confirm slot availability. Check your connection and try again.");
                return;
            }
        }

        const fee = consultationFee;
        if (fee <= 0) {
            setBooking(true);
            try {
                await postBookingComplete({
                    skipPayment: true,
                    appointment: buildAppointmentPayload(),
                });
                finalizeBookingSuccess();
            } catch (error) {
                console.error("Booking failed:", error);
                const st = error?.status;
                const code = error?.code;
                if (st || code) {
                    await handleBookingCompleteError({ status: st || 500 }, code);
                }
                setBookingError(error instanceof Error ? error.message : "Network error.");
                setBooking(false);
            }
            return;
        }

        resetPaymentModalState();
        setPaymentModalNet(fee);
        setDemoMockIntent(null);
        setStripePayCtx(null);
        setShowPaymentModal(true);
    };

    const handleEmergencyUrgencyAction = () => {
        if (urgency === "emergency") {
            setShowEmergencyModal(true);
        }
    };

    const handleEmergencyModalClose = () => {
        setShowEmergencyModal(false);
    };

    if (loading) {
        return (
            <PatientPortalLayout
                patient={patient}
                activePage={sidebarActive}
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            >
                <div className="appointments-content-area pt-14 md:pt-6">
                    <div className="empty-state">
                        <LoaderIcon />
                        <p>Loading...</p>
                    </div>
                </div>
            </PatientPortalLayout>
        );
    }

    return (
        <PatientPortalLayout
            patient={patient}
            activePage={sidebarActive}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
        >
            {/* Main Content */}
            <main className="appointments-content-area pt-14 md:pt-6">
                <EmergencyModal
                    isOpen={showEmergencyModal}
                    onClose={handleEmergencyModalClose}
                    triggerSource="triage"
                />
                {bookingSuccessPopup ? (
                    <div
                        className="modal-overlay"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="booking-success-popup-title"
                        onClick={() => setBookingSuccessPopup(null)}
                    >
                        <div
                            className="modal-card"
                            style={{ maxWidth: 440 }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <p
                                id="booking-success-popup-title"
                                className="text-muted"
                                style={{ fontSize: 16, marginTop: 0, marginBottom: 20, lineHeight: 1.55 }}
                            >
                                Booking successful for{" "}
                                <strong style={{ color: "var(--neutral-800)" }}>{bookingSuccessPopup.details}</strong>.
                            </p>
                            <div style={{ display: "flex", justifyContent: "flex-end" }}>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => setBookingSuccessPopup(null)}
                                >
                                    OK
                                </button>
                            </div>
                        </div>
                    </div>
                ) : null}
                <div
                    className={`appointments-container${mode === "calendar" || (mode === "book" && step !== 5) ? " appointments-container--wide" : ""}`}
                >
                    {/* Header */}
                    <div className="appointments-header">
                        <button onClick={() => router.push("/")} className="appointments-back-btn">
                            <ArrowLeftIcon />
                            <span>Back</span>
                        </button>
                        <h1>{mode === "calendar" ? "Appointments" : "Book Appointment"}</h1>
                        <div style={{ width: "80px" }}></div>
                    </div>

                    {fromCareAgent && mode === "book" && (
                        <div
                            className="text-sm mb-4 px-3 py-3 rounded-lg space-y-2"
                            style={{
                                color: "var(--neutral-700)",
                                background: "rgba(13, 148, 136, 0.08)",
                                border: "1px solid rgba(13, 148, 136, 0.2)",
                            }}
                        >
                            <p className="m-0">
                                You&apos;re booking from the <strong>care assistant</strong>. Pick your doctor, date,
                                and time below; we check the public schedule and what is already held in this app.
                            </p>
                            {careAssistantReadyToConfirm && careAssistantSlotSummary ? (
                                <p className="m-0 leading-relaxed">
                                    <strong>Ready to confirm:</strong> {selectedDoctor.name} — {careAssistantSlotSummary}.
                                    This slot is not marked booked here. Tap{" "}
                                    <strong>{consultationFee > 0 ? "Continue to payment" : "Confirm booking"}</strong>{" "}
                                    when you are sure; we verify availability again when you submit.
                                </p>
                            ) : null}
                        </div>
                    )}

                    {mode === "calendar" && (
                        <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
                            <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => router.push("/patient/appointments/book")}
                            >
                                Book new appointment
                            </button>
                        </div>
                    )}

                    {mode === "calendar" && (
                        <>
                            {appointmentsLoading ? (
                                <div className="appointments-card">
                                    <div className="empty-state">
                                        <LoaderIcon />
                                        <p>Loading appointments...</p>
                                    </div>
                                </div>
                            ) : (
                                <PatientAppointmentsCalendar appointments={myAppointments} />
                            )}
                        </>
                    )}

                    {mode === "book" && (
                    <>
                    {step !== 5 && (
                        <div className="flex flex-col gap-6">
                            <div className="appointments-card" id="booking-symptoms">
                                <h2 className="appointments-card-title">
                                    <CalendarIcon />
                                    Describe your symptoms
                                </h2>
                                <p className="appointments-card-subtitle">
                                    Tell us what you&apos;re experiencing so we can recommend the right doctor and appointment urgency.
                                </p>

                                <textarea
                                    className="appointments-textarea"
                                    placeholder="E.g., I've been having headaches for the past 3 days, along with mild fever..."
                                    value={symptoms}
                                    onChange={(e) => setSymptoms(e.target.value)}
                                    rows={5}
                                />

                                {diagnoseError && (
                                    <p
                                        className="text-sm text-red-700 mb-3 px-1"
                                        role="alert"
                                    >
                                        {diagnoseError}
                                    </p>
                                )}

                                <button
                                    className="btn btn-primary appointments-btn"
                                    onClick={analyzeSymptoms}
                                    disabled={!symptoms.trim() || analyzing}
                                >
                                    {analyzing ? (
                                        <>
                                            <LoaderIcon />
                                            Analyzing...
                                        </>
                                    ) : (
                                        "Analyze symptoms"
                                    )}
                                </button>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch min-h-0">
                                <div className="flex flex-col gap-6 min-h-0 lg:min-h-[min(72vh,760px)]">
                                    <div className="appointments-card flex-[2] flex flex-col min-h-0 overflow-hidden" id="booking-urgency">
                                        <h2 className="appointments-card-title shrink-0">
                                            <AlertIcon />
                                            Urgency
                                        </h2>

                                        {(!fromCareAgent || diagnoseError || aiAnalysis) && (
                                            <div className="ai-analysis-box flex-1 min-h-0 overflow-y-auto">
                                                {diagnoseError && (
                                                    <p className="text-sm text-red-700 mb-2" role="alert">
                                                        {diagnoseError}
                                                    </p>
                                                )}
                                                {aiAnalysis?.summary ? (
                                                    <p className="ai-analysis-summary">{aiAnalysis.summary}</p>
                                                ) : (
                                                    !fromCareAgent && (
                                                        <p className="ai-analysis-summary" style={{ color: "var(--neutral-600)" }}>
                                                            Run <strong>Analyze symptoms</strong> above for a tailored summary, or choose how urgent this feels for you.
                                                        </p>
                                                    )
                                                )}
                                                {(!fromCareAgent || aiAnalysis) && (
                                                    <p className="ai-analysis-specialist">
                                                        Recommended specialty
                                                        <span className="ai-recommended-specialty-value">
                                                            {recommendedSpecialtyLine ||
                                                                (aiAnalysis ? recommendedLineFromDiagnose(aiAnalysis) : selectedDoctorType ? humanizeDoctorSlug(selectedDoctorType) : "— run analysis or use a specialty link")}
                                                        </span>
                                                        {(() => {
                                                            const uk = String(aiAnalysis?.urgency || "").toLowerCase();
                                                            const lvl = URGENCY_LEVELS[uk];
                                                            return lvl ? (
                                                                <span
                                                                    style={{
                                                                        display: "block",
                                                                        marginTop: 8,
                                                                        fontWeight: 400,
                                                                        color: "var(--neutral-600)",
                                                                        fontSize: 13,
                                                                    }}
                                                                >
                                                                    Suggested timing: {lvl.label} — {lvl.description}
                                                                </span>
                                                            ) : null;
                                                        })()}
                                                    </p>
                                                )}
                                            </div>
                                        )}

                                        <div className={`urgency-options shrink-0 ${fromCareAgent ? "mt-0" : "mt-2"}`}>
                                            {Object.entries(URGENCY_LEVELS).map(([key, level]) => {
                                                const IconComponent = level.icon;
                                                const rec = String(aiAnalysis?.urgency || "").toLowerCase();
                                                const isAiRecommended = aiAnalysis && key === rec;
                                                return (
                                                    <button
                                                        key={key}
                                                        className={`urgency-option ${urgency === key ? "selected" : ""} ${isAiRecommended ? "ai-recommended" : ""}`}
                                                        style={{
                                                            "--urgency-color": level.color,
                                                            "--urgency-bg": level.bgColor
                                                        }}
                                                        onClick={() => setUrgency(key)}
                                                    >
                                                        <div className="urgency-icon">
                                                            <IconComponent />
                                                        </div>
                                                        <div className="urgency-content">
                                                            <span className="urgency-label">
                                                                {level.label}
                                                                {isAiRecommended && (
                                                                    <span className="ai-recommended-badge inline-flex items-center gap-1">
                                                                        <Star className="w-3.5 h-3.5 inline shrink-0" aria-hidden />
                                                                        AI Recommended
                                                                    </span>
                                                                )}
                                                            </span>
                                                            <span className="urgency-desc">{level.description}</span>
                                                        </div>
                                                        {urgency === key && (
                                                            <div className="urgency-check">
                                                                <CheckIcon />
                                                            </div>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {urgency === "emergency" && (
                                            <div className="emergency-warning shrink-0 mt-3">
                                                <EmergencyIcon />
                                                <div>
                                                    <strong>For life-threatening emergencies</strong>
                                                    <p>Please call 112 (National Emergency) or 102 (Ambulance) or visit the nearest emergency room immediately.</p>
                                                    <p style={{ marginTop: 8 }}>
                                                        Emergency-level visits cannot be booked in this app. Change urgency below only if your situation is{" "}
                                                        <strong>not</strong> an emergency.
                                                    </p>
                                                </div>
                                            </div>
                                        )}

                                        {urgency === "emergency" && (
                                            <div className="appointments-actions shrink-0 mt-3">
                                                <button
                                                    type="button"
                                                    className="btn btn-primary"
                                                    onClick={handleEmergencyUrgencyAction}
                                                >
                                                    Emergency instructions
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    <div className="appointments-card flex-[3] flex flex-col min-h-0 overflow-hidden" id="booking-doctor">
                                <h2 className="appointments-card-title shrink-0">
                                    <UserIcon />
                                    Select doctor
                                </h2>
                                <p className="appointments-card-subtitle shrink-0" style={{ marginTop: -4, marginBottom: 12 }}>
                                    Pick a specialty below to load providers. You can also use <strong>Analyze symptoms</strong> or a booking link to set the specialty automatically.
                                </p>

                                <div className="form-group shrink-0" style={{ marginBottom: 14 }}>
                                    <label htmlFor="booking-specialty-select">Specialty</label>
                                    <select
                                        id="booking-specialty-select"
                                        className="form-input"
                                        value={selectedDoctorType || ""}
                                        onChange={handleBookingSpecialtyChange}
                                    >
                                        <option value="">Select specialty…</option>
                                        {BOOKING_SPECIALTY_OPTIONS.map((o) => (
                                            <option key={o.slug} value={o.slug}>
                                                {o.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                                    {!selectedDoctorType ? (
                                        <BookingSectionPlaceholder
                                            Icon={UserIcon}
                                            title="Choose a specialty"
                                            description="Use the dropdown above, or run Analyze symptoms / open a link with ?specialty=… — doctors appear here as soon as a specialty is set."
                                        />
                                    ) : (
                                        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                                        <div className="doctor-type-badge shrink-0" style={{ marginBottom: "16px" }}>
                                            Recommended:{" "}
                                            <span className="capitalize">
                                                {aiAnalysis?.specialist || selectedDoctorType?.replace("-", " ")}
                                            </span>
                                        </div>

                                        <p className="text-sm mb-3 shrink-0" style={{ color: "var(--neutral-600)" }}>
                                            Urgency:{" "}
                                            <strong style={{ color: "var(--neutral-800)" }}>
                                                {URGENCY_LEVELS[urgency || "routine"]?.label || "— choose above"}
                                            </strong>
                                        </p>

                                        <div className="doctors-list flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain pr-1 -mr-1">
                                            {usingEhr && hospitals.length > 0 && (
                                                <div className="form-group" style={{ marginBottom: "12px" }}>
                                                    <label>Select Hospital</label>
                                                    <select
                                                        className="form-input"
                                                        value={selectedHospital}
                                                        onChange={(e) => {
                                                            setSelectedHospital(e.target.value);
                                                            setSelectedDoctor(null);
                                                            setSelectedSlot(null);
                                                            setSlots([]);
                                                        }}
                                                    >
                                                        <option value="">Choose a hospital</option>
                                                        {hospitals.map((h) => (
                                                            <option key={h.id} value={h.id}>{h.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}

                                            {!usingEhr && directoryDoctorsLoading && (
                                                <div className="empty-state" style={{ padding: "24px 12px" }}>
                                                    <LoaderIcon />
                                                    <p style={{ marginTop: 12 }}>Loading doctors…</p>
                                                </div>
                                            )}
                                            {!usingEhr && directoryDoctorsError && (
                                                <p className="text-sm text-red-700 mb-3 px-1" role="alert">
                                                    {directoryDoctorsError}
                                                </p>
                                            )}
                                            {!usingEhr &&
                                                !directoryDoctorsLoading &&
                                                !directoryDoctorsError &&
                                                doctorsForStep3.length === 0 && (
                                                    <p className="text-sm mb-3" style={{ color: "var(--neutral-600)" }}>
                                                        No doctors are listed for this specialty in our directory yet. Run analysis again with a
                                                        different description, choose <strong>General physician</strong> if available, or contact
                                                        support if you need help finding care.
                                                    </p>
                                                )}

                                            {doctorsForStep3.map((doctor, idx) => (
                                                <div
                                                    key={doctor.id || `${doctor.name}-${idx}`}
                                                    className={`doctor-option ${isSameDoctor(selectedDoctor, doctor) ? "selected" : ""}`}
                                                >
                                                    <button
                                                        type="button"
                                                        className="doctor-option-main"
                                                        onClick={() => {
                                                            setSelectedDoctor(doctor);
                                                            setSelectedSlot(null);
                                                            setSlots([]);
                                                        }}
                                                    >
                                                        <div className="doctor-avatar">
                                                            {doctor.name.charAt(0)}
                                                        </div>
                                                        <div className="doctor-info">
                                                            <span className="doctor-name">{doctor.name}</span>
                                                            {(doctor.hospital || doctor.specialization || doctor.specialty) && (
                                                                <span
                                                                    style={{
                                                                        display: "block",
                                                                        marginTop: 4,
                                                                        fontSize: 13,
                                                                        color: "var(--neutral-600)",
                                                                        lineHeight: 1.35,
                                                                    }}
                                                                >
                                                                    {[doctor.hospital, doctor.specialization || doctor.specialty]
                                                                        .filter(Boolean)
                                                                        .join(" · ")}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="doctor-option-info-btn"
                                                        aria-label={`View details for ${doctor.name}`}
                                                        onClick={(e) => {
                                                            e.preventDefault();
                                                            setDoctorProfileModal(doctor);
                                                        }}
                                                    >
                                                        <InfoCircleIcon />
                                                    </button>
                                                    {isSameDoctor(selectedDoctor, doctor) && (
                                                        <div className="doctor-check">
                                                            <CheckIcon />
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>

                                        {urgency === "emergency" && (
                                            <p className="text-sm text-red-700 mb-3 px-1 shrink-0" role="alert">
                                                Emergency care cannot be booked here. Adjust urgency above if this is not an emergency, or seek emergency services.
                                            </p>
                                        )}
                                        </div>
                                    )}
                                </div>
                                </div>
                                </div>

                                <div className="appointments-card h-full min-h-0 flex flex-col overflow-hidden" id="booking-time">
                                <h2 className="appointments-card-title">
                                    <ClockIcon />
                                    Time & confirm
                                </h2>
                                <p className="appointments-card-subtitle" style={{ marginTop: -4, marginBottom: 12 }}>
                                    After you pick a doctor from the list on the left (stacked below urgency on wide screens), choose a time and confirm.
                                </p>

                                <div className="flex-1 flex flex-col min-h-0">
                                    {!selectedDoctor ? (
                                        <BookingSectionPlaceholder
                                            Icon={ClockIcon}
                                            title="Choose a doctor first"
                                            description="On wide screens this column runs the full height next to urgency and doctor selection. Pick a provider, then choose a slot and confirm below."
                                        />
                                    ) : (
                                        <>
                                        <div
                                            className="urgency-badge"
                                            style={{
                                                background: URGENCY_LEVELS[urgency]?.bgColor,
                                                color: URGENCY_LEVELS[urgency]?.color,
                                                marginBottom: "16px",
                                            }}
                                        >
                                            {URGENCY_LEVELS[urgency]?.label || "Routine"} appointment
                                        </div>

                                        {slotsOccupancyLoading && (
                                            <p style={{ fontSize: 13, color: "var(--neutral-600)", marginBottom: 12 }}>
                                                Checking which slots are already booked…
                                            </p>
                                        )}

                                        {bookingError && (
                                            <div
                                                role="alert"
                                                style={{
                                                    marginBottom: 16,
                                                    padding: "12px 14px",
                                                    borderRadius: 10,
                                                    background: "rgba(239, 68, 68, 0.1)",
                                                    color: "#b91c1c",
                                                    fontSize: 14,
                                                }}
                                            >
                                                {bookingError}
                                            </div>
                                        )}

                                        {usingEhr ? (
                                            <div className="flex-1 min-h-0 overflow-y-auto max-h-[min(520px,56vh)] pr-1 -mr-1">
                                                <p style={{ fontSize: 13, color: "var(--neutral-600)", marginBottom: 12, lineHeight: 1.45 }}>
                                                    Times come live from the hospital schedule. Slots already held in this app for this
                                                    provider are marked booked; the hospital may remove others at any time—use refresh if
                                                    booking fails.
                                                </p>
                                                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 14 }}>
                                                    <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
                                                        <span style={{ color: "var(--neutral-600)" }}>Week of (7 days)</span>
                                                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                                                            <button
                                                                type="button"
                                                                className="btn btn-secondary"
                                                                disabled={slotsLoading}
                                                                onClick={() => {
                                                                    const t = localCalendarYmd();
                                                                    const next = addCalendarDaysYmd(ehrRangeStart, -7);
                                                                    setEhrRangeStart(next < t ? t : next);
                                                                }}
                                                            >
                                                                Previous week
                                                            </button>
                                                            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                                                <span style={{ color: "var(--neutral-600)" }}>Start</span>
                                                                <input
                                                                    type="date"
                                                                    value={ehrRangeStart}
                                                                    min={localCalendarYmd()}
                                                                    onChange={(e) => {
                                                                        const v = e.target.value;
                                                                        const t = localCalendarYmd();
                                                                        setEhrRangeStart(!v || v < t ? t : v);
                                                                    }}
                                                                    disabled={slotsLoading}
                                                                    style={{
                                                                        padding: "8px 10px",
                                                                        borderRadius: 8,
                                                                        border: "1px solid var(--neutral-300)",
                                                                        fontSize: 14,
                                                                    }}
                                                                />
                                                            </label>
                                                            <button
                                                                type="button"
                                                                className="btn btn-secondary"
                                                                disabled={slotsLoading}
                                                                onClick={() => setEhrRangeStart((prev) => addCalendarDaysYmd(prev, 7))}
                                                            >
                                                                Next week
                                                            </button>
                                                        </div>
                                                        <span style={{ color: "var(--neutral-500)", fontSize: 12 }}>
                                                            Through {ehrRangeEnd} (inclusive)
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary"
                                                        style={{ alignSelf: "flex-end" }}
                                                        onClick={() => void loadEhrSlots({ refresh: true })}
                                                        disabled={slotsLoading}
                                                    >
                                                        {slotsLoading ? "Refreshing…" : "Refresh from hospital"}
                                                    </button>
                                                </div>
                                                {EHR_SLOTS_POLL_MS > 0 && (
                                                    <p style={{ fontSize: 12, color: "var(--neutral-500)", marginBottom: 10 }}>
                                                        Auto-refresh every {Math.round(EHR_SLOTS_POLL_MS / 1000)}s while this page is open.
                                                    </p>
                                                )}
                                                <div className="time-slots-grid">
                                                    {ehrSlotsBookable.length === 0 && !slotsLoading && (
                                                        <p style={{ fontSize: 14, color: "var(--neutral-600)" }}>No open slots for this week.</p>
                                                    )}
                                                    {ehrSlotsBookable.slice(0, 120).map((s) => {
                                                        const keyTaken = occupiedSlotSet.has(ehrSlotKey(s));
                                                        const idTaken = occupiedSlotIdsSet.has(String(s.id));
                                                        const taken = keyTaken || idTaken;
                                                        return (
                                                            <button
                                                                key={s.id}
                                                                type="button"
                                                                disabled={taken}
                                                                title={taken ? "Already booked in this app" : undefined}
                                                                className={`time-slot ${taken ? "time-slot--booked" : ""} ${selectedSlot?.id === s.id && !taken ? "selected" : ""}`}
                                                                onClick={() => {
                                                                    if (!taken) setSelectedSlot(s);
                                                                }}
                                                            >
                                                                {s.label || s.start}
                                                                {taken ? " · Booked" : ""}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex-1 min-h-0 overflow-y-auto pr-1 -mr-1">
                                                <BookingSlotPicker
                                                    urgency={urgency || "routine"}
                                                    occupiedSlotSet={occupiedSlotSet}
                                                    selectedSlot={selectedSlot}
                                                    onChangeSlot={(next) => setSelectedSlot(next)}
                                                />
                                            </div>
                                        )}

                                        <div className="appointments-actions mt-auto pt-4 shrink-0">
                                            {consultationFee > 0 && (
                                                <p
                                                    style={{
                                                        fontSize: 13,
                                                        color: "var(--neutral-600)",
                                                        marginBottom: 12,
                                                        lineHeight: 1.45,
                                                    }}
                                                >
                                                    Estimated consultation fee: <strong>₹{consultationFee}</strong>. Payment is
                                                    required before your appointment is confirmed.
                                                </p>
                                            )}
                                            <button
                                                className="btn btn-primary"
                                                onClick={bookAppointment}
                                                disabled={
                                                    !urgency ||
                                                    !slotReadyForBooking ||
                                                    booking ||
                                                    slotsOccupancyLoading ||
                                                    showPaymentModal ||
                                                    normalizeBookingUrgency(urgency) === "emergency"
                                                }
                                            >
                                                {booking ? (
                                                    <>
                                                        <LoaderIcon />
                                                        Booking...
                                                    </>
                                                ) : consultationFee > 0 ? (
                                                    "Continue to payment"
                                                ) : (
                                                    "Confirm booking"
                                                )}
                                            </button>
                                        </div>
                                        </>
                                    )}
                                </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Success */}
                    {step === 5 && bookingSuccess && (
                        <div className="appointments-card appointments-success">
                            <div className="success-icon">
                                <CheckIcon />
                            </div>
                            <h2>Appointment Booked!</h2>
                            <p>Your {URGENCY_LEVELS[urgency]?.label.toLowerCase()} appointment has been confirmed.</p>

                            <div className="booking-summary">
                                <div className="summary-item">
                                    <span className="summary-label">Doctor</span>
                                    <span className="summary-value">{selectedDoctor?.name}</span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">Hospital</span>
                                    <span className="summary-value">{selectedDoctor?.hospital}</span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">Time</span>
                                    <span className="summary-value">{selectedSlot?.label}</span>
                                </div>
                                <div className="summary-item">
                                    <span className="summary-label">Urgency</span>
                                    <span className="summary-value" style={{ color: URGENCY_LEVELS[urgency]?.color }}>
                                        {URGENCY_LEVELS[urgency]?.label}
                                    </span>
                                </div>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
                                <button
                                    type="button"
                                    className="btn btn-primary appointments-btn appointments-btn--calendar-prominent"
                                    onClick={() => router.push("/patient/appointments")}
                                >
                                    View appointments calendar
                                </button>
                                <button
                                    className="btn btn-secondary appointments-btn"
                                    onClick={() => router.push("/")}
                                >
                                    Back to home
                                </button>
                            </div>
                        </div>
                    )}
                    </>
                    )}
                </div>

                {showPaymentModal && (
                    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="portal-payment-title">
                        <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
                            <h3 id="portal-payment-title" style={{ marginTop: 0 }}>
                                {paymentModalPhase === "choose"
                                    ? "Insurance or direct payment"
                                    : paymentModalPhase === "insurance"
                                      ? "Verify insurance"
                                      : "Payment summary"}
                            </h3>

                            {paymentModalPhase === "choose" && (
                                <>
                                    <p className="text-muted" style={{ fontSize: 14, marginBottom: 14, lineHeight: 1.5 }}>
                                        Would you like to check if your insurance covers this visit? We&apos;ll show an
                                        estimate of what your plan pays and what you pay today.
                                    </p>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                        <button
                                            type="button"
                                            className="btn btn-primary"
                                            onClick={() => {
                                                setPaymentModalPhase("checkout");
                                                setPaymentModalNet(consultationFee);
                                                setCheckoutCoverage(null);
                                                setCheckoutEligibility(null);
                                                setCheckoutCoverageCode(null);
                                            }}
                                        >
                                            Pay directly (₹{consultationFee})
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            onClick={() => {
                                                setPaymentModalPhase("insurance");
                                                setInsuranceProgressPhase("idle");
                                            }}
                                        >
                                            Use insurance
                                        </button>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
                                        <button type="button" className="btn btn-secondary" onClick={closePaymentModal}>
                                            Cancel
                                        </button>
                                    </div>
                                </>
                            )}

                            {paymentModalPhase === "insurance" && (
                                <>
                                    <label className="block text-sm mb-1" style={{ color: "var(--neutral-700)" }}>
                                        Member ID
                                    </label>
                                    <input
                                        className="appointments-textarea mb-3"
                                        style={{ minHeight: 42 }}
                                        value={insuranceMemberId}
                                        onChange={(e) => setInsuranceMemberId(e.target.value)}
                                        placeholder="Member / subscriber ID"
                                        disabled={checkoutInsuranceLoading}
                                    />
                                    <label className="block text-sm mb-1" style={{ color: "var(--neutral-700)" }}>
                                        Payer ID (optional)
                                    </label>
                                    <input
                                        className="appointments-textarea mb-3"
                                        style={{ minHeight: 42 }}
                                        value={insurancePayerId}
                                        onChange={(e) => setInsurancePayerId(e.target.value)}
                                        placeholder="Insurance plan or payer identifier"
                                        disabled={checkoutInsuranceLoading}
                                    />
                                    {(checkoutInsuranceLoading || insuranceProgressPhase !== "idle") && (
                                        <InsuranceVerificationProgress
                                            phase={
                                                insuranceProgressPhase === "eligibility"
                                                    ? "eligibility"
                                                    : insuranceProgressPhase === "coverage"
                                                      ? "coverage"
                                                      : insuranceProgressPhase === "done"
                                                        ? "done"
                                                        : "idle"
                                            }
                                        />
                                    )}
                                    {priorAuthBlocked && (
                                        <p
                                            role="alert"
                                            className="text-sm mb-3"
                                            style={{ color: "#b45309", background: "rgba(245, 158, 11, 0.12)", padding: 10, borderRadius: 8 }}
                                        >
                                            Your plan may require prior authorization for this service. Confirm with your
                                            insurer, or acknowledge to continue at your own risk.
                                        </p>
                                    )}
                                    {checkoutError && (
                                        <p className="text-sm text-red-700 mb-3" role="alert">
                                            {checkoutError}
                                        </p>
                                    )}
                                    {checkoutCoverageCode === "coverage_unconfigured" && checkoutCoverage == null && !checkoutError && (
                                        <p className="text-sm mb-3" style={{ color: "var(--neutral-600)" }}>
                                            Coverage estimates are not configured for live payers yet. You can still pay the
                                            full consultation fee.
                                        </p>
                                    )}
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            disabled={checkoutInsuranceLoading}
                                            onClick={() => {
                                                setPaymentModalPhase("choose");
                                                setPriorAuthBlocked(false);
                                                setCheckoutError(null);
                                                setInsuranceProgressPhase("idle");
                                            }}
                                        >
                                            Back
                                        </button>
                                        {priorAuthBlocked ? (
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                disabled={checkoutInsuranceLoading || !insuranceMemberId.trim()}
                                                onClick={() => void runInsuranceVerification(true)}
                                            >
                                                Acknowledge &amp; verify
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                disabled={checkoutInsuranceLoading || !insuranceMemberId.trim()}
                                                onClick={() => void runInsuranceVerification(false)}
                                            >
                                                {checkoutInsuranceLoading ? "Verifying…" : "Verify coverage"}
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}

                            {paymentModalPhase === "checkout" && (
                                <>
                                    <div
                                        style={{
                                            borderRadius: 12,
                                            border: "1px solid rgba(15, 23, 42, 0.08)",
                                            padding: "12px 14px",
                                            marginBottom: 14,
                                            background: "rgba(241, 245, 249, 0.65)",
                                        }}
                                    >
                                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                                            <span style={{ color: "var(--neutral-600)", fontSize: 14 }}>Consultation fee</span>
                                            <strong>₹{consultationFee}</strong>
                                        </div>
                                        {checkoutCoverage && typeof checkoutCoverage.estimatedPlanPay === "number" && (
                                            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                                                <span style={{ color: "var(--neutral-600)", fontSize: 14 }}>Est. plan pays</span>
                                                <span>₹{checkoutCoverage.estimatedPlanPay}</span>
                                            </div>
                                        )}
                                        <div
                                            style={{
                                                display: "flex",
                                                justifyContent: "space-between",
                                                borderTop: "1px solid rgba(15,23,42,0.08)",
                                                paddingTop: 8,
                                                marginTop: 4,
                                            }}
                                        >
                                            <span style={{ fontWeight: 600 }}>You pay now</span>
                                            <strong style={{ color: "var(--primary-700, #0f766e)" }}>₹{paymentModalNet}</strong>
                                        </div>
                                    </div>
                                    {checkoutEligibility?.status && (
                                        <p className="text-muted" style={{ fontSize: 13, marginBottom: 10 }}>
                                            Eligibility: <strong>{String(checkoutEligibility.status)}</strong>
                                        </p>
                                    )}
                                    {demoMockIntent && (
                                        <p
                                            style={{
                                                fontSize: 14,
                                                marginBottom: 12,
                                                padding: "10px 12px",
                                                borderRadius: 8,
                                                background: "rgba(59, 130, 246, 0.1)",
                                                color: "var(--neutral-800)",
                                            }}
                                        >
                                            Demo mode: no real card charge. Confirm below to finish your booking.
                                        </p>
                                    )}
                                    {!demoMockIntent && !stripePayCtx && paymentModalPhase === "checkout" && (
                                        <p className="text-muted" style={{ fontSize: 14, marginBottom: 12 }}>
                                            Complete checkout below (UPI, card, or wallet). In demo mode you&apos;ll confirm
                                            without a real charge.
                                        </p>
                                    )}
                                    {stripePayCtx ? (
                                        <>
                                            <div ref={stripeMountRef} style={{ marginBottom: 16, minHeight: 120 }} />
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>
                                                <button
                                                    type="button"
                                                    className="btn btn-secondary"
                                                    disabled={paymentLoading}
                                                    onClick={closePaymentModal}
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-primary"
                                                    onClick={completeStripePayment}
                                                    disabled={paymentLoading}
                                                >
                                                    {paymentLoading ? "Processing…" : `Pay ₹${paymentModalNet}`}
                                                </button>
                                            </div>
                                        </>
                                    ) : demoMockIntent ? (
                                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>
                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                disabled={paymentLoading}
                                                onClick={closePaymentModal}
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                onClick={completeDemoMockPayment}
                                                disabled={paymentLoading}
                                            >
                                                {paymentLoading ? "Processing…" : "Complete demo payment"}
                                            </button>
                                        </div>
                                    ) : (
                                        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>
                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                disabled={paymentLoading}
                                                onClick={closePaymentModal}
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-primary"
                                                onClick={processPaymentStart}
                                                disabled={paymentLoading || !patient?.id}
                                            >
                                                {paymentLoading ? "Processing…" : `Pay ₹${paymentModalNet}`}
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                )}

                {doctorProfileModal && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="doctor-profile-title"
                        style={{
                            position: "fixed",
                            inset: 0,
                            zIndex: 200,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 20,
                            background: "rgba(15, 23, 42, 0.45)",
                            backdropFilter: "blur(4px)",
                        }}
                        onClick={closeDoctorProfileModal}
                    >
                        <div
                            style={{
                                width: "100%",
                                maxWidth: "min(92vw, 520px)",
                                maxHeight: "min(88vh, 720px)",
                                overflowY: "auto",
                                borderRadius: 24,
                                background: "var(--bg-primary, #fff)",
                                border: "1px solid rgba(15, 118, 110, 0.2)",
                                boxShadow: "0 28px 72px rgba(15, 23, 42, 0.24)",
                                padding: "26px 26px 20px",
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                                <h2
                                    id="doctor-profile-title"
                                    style={{
                                        margin: 0,
                                        fontSize: "1.3rem",
                                        fontWeight: 800,
                                        color: "var(--primary-900)",
                                        lineHeight: 1.3,
                                    }}
                                >
                                    {doctorProfileModal.name}
                                </h2>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    style={{ flexShrink: 0, padding: "8px 12px" }}
                                    onClick={closeDoctorProfileModal}
                                    aria-label="Close doctor details"
                                >
                                    ✕
                                </button>
                            </div>
                            <dl
                                style={{
                                    margin: "20px 0 0",
                                    display: "grid",
                                    gridTemplateColumns: "minmax(108px, 32%) 1fr",
                                    gap: "12px 14px",
                                    fontSize: 15,
                                    alignItems: "start",
                                }}
                            >
                                {(doctorProfileModal.specialization || doctorProfileModal.specialty) && (
                                    <>
                                        <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Specialty</dt>
                                        <dd style={{ margin: 0, color: "var(--neutral-800)" }}>
                                            {doctorProfileModal.specialization || doctorProfileModal.specialty}
                                        </dd>
                                    </>
                                )}
                                {doctorProfileModal.hospital && (
                                    <>
                                        <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Hospital</dt>
                                        <dd style={{ margin: 0, color: "var(--neutral-800)" }}>{doctorProfileModal.hospital}</dd>
                                    </>
                                )}
                                {doctorProfileModal.location && (
                                    <>
                                        <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Location</dt>
                                        <dd style={{ margin: 0, color: "var(--neutral-800)", lineHeight: 1.5 }}>
                                            {doctorProfileModal.location}
                                            <div style={{ marginTop: 8 }}>
                                                <a
                                                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                                        [doctorProfileModal.hospital, doctorProfileModal.location]
                                                            .filter(Boolean)
                                                            .join(", ")
                                                    )}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn btn-secondary"
                                                    style={{
                                                        display: "inline-flex",
                                                        alignItems: "center",
                                                        gap: 6,
                                                        padding: "8px 12px",
                                                        fontSize: 13,
                                                        fontWeight: 600,
                                                        textDecoration: "none",
                                                    }}
                                                >
                                                    Open in Maps
                                                </a>
                                            </div>
                                        </dd>
                                    </>
                                )}
                                {doctorProfileModal.experience && (
                                    <>
                                        <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Experience</dt>
                                        <dd style={{ margin: 0, color: "var(--neutral-800)" }}>{doctorProfileModal.experience}</dd>
                                    </>
                                )}
                            </dl>
                            <div style={{ marginTop: 22, display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>
                                <button type="button" className="btn btn-secondary" onClick={closeDoctorProfileModal}>
                                    Close
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => {
                                        setSelectedDoctor(doctorProfileModal);
                                        setSelectedSlot(null);
                                        setSlots([]);
                                        closeDoctorProfileModal();
                                    }}
                                >
                                    Select this doctor
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </PatientPortalLayout>
    );
}
