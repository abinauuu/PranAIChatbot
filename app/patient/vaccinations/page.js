"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { SyringeIcon } from "@/components/Icons";
import PatientPortalLayout from "@/components/PatientPortalLayout";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { LOCAL_FALLBACK_HOSPITALS } from "@/lib/localBookingHospitals";
import { STANDARD_SCHEDULE } from "@/lib/pediatricVaccinationSchedule";

const cred = { credentials: "include" };

const STANDARD_STAGE_ORDER = [
    "Birth",
    "1-2 months",
    "2 months",
    "4 months",
    "6 months",
    "6 months+",
    "6-18 months",
    "12-15 months",
    "12-23 months",
    "Annual",
];

function sortStages(keys) {
    return [...keys].sort(
        (a, b) => STANDARD_STAGE_ORDER.indexOf(a) - STANDARD_STAGE_ORDER.indexOf(b)
    );
}

const VACCINATION_DOC_KEYWORDS =
    /vaccin|immuniz|immunis|shot\s*card|injection|mmr|dtap|tdap|ipv|opv|hib|hep\s*b|bcg|rotav|varicella|pcv|mening|flu\s*v|covid|certificate/i;

function isVaccinationRelatedDocument(doc) {
    const name = String(doc?.fileName || "");
    return VACCINATION_DOC_KEYWORDS.test(name);
}

/** When API data is missing, still show the full standard plan as bookable rows. */
function planRowsFromStandardSchedule() {
    return STANDARD_SCHEDULE.map((row, i) => ({
        id: `standard-plan-${row.age}-${row.name}-${row.dose}-${i}`,
        vaccineName: row.name,
        doseNumber: row.dose,
        scheduledAge: row.age,
        status: "Pending",
        administeredDate: null,
    }));
}

function statusPriority(status) {
    if (status === "Overdue") return 0;
    if (status === "Due") return 1;
    if (status === "Pending") return 2;
    return 3;
}

function pickNextVaccineForBooking(rows, getVaccineAppointment) {
    const open = rows.filter((v) => v.status !== "Completed");
    if (open.length === 0) return null;
    const sorted = [...open].sort(
        (a, b) => statusPriority(a.status) - statusPriority(b.status)
    );
    const withoutAppt = sorted.find((v) => !getVaccineAppointment(v));
    return withoutAppt ?? sorted[0];
}

/** Local calendar YYYY-MM-DD (avoid UTC shift from toISOString()). */
function toLocalYmd(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

export default function VaccinationsPage() {
    const router = useRouter();
    const { data: session, status: sessionStatus } = useSession();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [vaccinations, setVaccinations] = useState([]);
    const [patientDocuments, setPatientDocuments] = useState([]);
    const [documentsLoading, setDocumentsLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [vaccineAppointments, setVaccineAppointments] = useState([]);
    const [ehrHospitals, setEhrHospitals] = useState([]);
    const [usingEhr, setUsingEhr] = useState(false);
    const [providers, setProviders] = useState([]);
    const [slots, setSlots] = useState([]);
    const [selectedProvider, setSelectedProvider] = useState(null);
    const [selectedEhrSlot, setSelectedEhrSlot] = useState(null);
    const [slotsLoading, setSlotsLoading] = useState(false);
    const [selectedChildId, setSelectedChildId] = useState(null);

    const profileChildren = useMemo(() => {
        const ch = session?.user?.preferences?.pediatric?.children;
        if (!Array.isArray(ch)) return [];
        return ch.filter((c) => c?.id);
    }, [session?.user?.preferences?.pediatric?.children]);

    const vaccinationChildQueryKey = useMemo(() => {
        if (profileChildren.length > 1) {
            const id =
                selectedChildId != null && String(selectedChildId).trim() !== ""
                    ? String(selectedChildId)
                    : String(profileChildren[0].id);
            return id;
        }
        return "";
    }, [profileChildren, selectedChildId]);

    const loadVaccinationPageData = useCallback(async (patientId, childQueryKey) => {
        setLoading(true);
        setDocumentsLoading(true);
        const docsPromise = fetch(
            `/api/patient-documents?patientId=${encodeURIComponent(patientId)}&limit=80`,
            cred
        );

        const vacQs =
            childQueryKey !== ""
                ? `?patientId=${encodeURIComponent(patientId)}&childId=${encodeURIComponent(childQueryKey)}`
                : `?patientId=${encodeURIComponent(patientId)}`;

        try {
            const [vacRes, apptRes] = await Promise.all([
                fetch(`/api/vaccinations${vacQs}`, cred),
                fetch(
                    `/api/appointments?patientId=${encodeURIComponent(patientId)}&appointmentType=vaccination&limit=100`,
                    cred
                ),
            ]);

            const [vacData, apptData] = await Promise.all([
                vacRes.ok ? vacRes.json() : Promise.resolve(null),
                apptRes.ok ? apptRes.json() : Promise.resolve(null),
            ]);

            if (vacRes.ok) {
                setVaccinations(Array.isArray(vacData) ? vacData : []);
            } else {
                setVaccinations([]);
            }

            if (apptRes.ok) {
                setVaccineAppointments(Array.isArray(apptData) ? apptData : []);
            } else {
                setVaccineAppointments([]);
            }
        } catch (error) {
            console.error("Failed to load vaccination page data:", error);
            setVaccinations([]);
            setVaccineAppointments([]);
        } finally {
            setLoading(false);
        }

        try {
            const docsRes = await docsPromise;
            if (docsRes.ok) {
                const data = await docsRes.json();
                setPatientDocuments(Array.isArray(data) ? data : []);
            } else {
                setPatientDocuments([]);
            }
        } catch {
            setPatientDocuments([]);
        } finally {
            setDocumentsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (status === "loading" || sessionStatus === "loading") return;
        if (status === "unauthenticated") {
            router.push("/patient/register");
            setLoading(false);
            return;
        }
        if (!patient?.id) {
            setLoading(false);
            return;
        }
        loadVaccinationPageData(patient.id, vaccinationChildQueryKey);
    }, [router, status, sessionStatus, patient?.id, vaccinationChildQueryKey, loadVaccinationPageData]);

    useEffect(() => {
        let cancelled = false;
        const loadHospitals = async () => {
            try {
                const res = await fetch("/api/hospitals");
                const data = await res.json();
                const hs = Array.isArray(data?.hospitals) ? data.hospitals : [];
                if (cancelled) return;
                setEhrHospitals(hs);
                setUsingEhr(hs.length > 0);
            } catch {
                if (cancelled) return;
                setEhrHospitals([]);
                setUsingEhr(false);
            }
        };
        loadHospitals();
        return () => { cancelled = true; };
    }, []);

    const fetchVaccineAppointments = async (patientId) => {
        try {
            const res = await fetch(
                `/api/appointments?patientId=${encodeURIComponent(patientId)}&appointmentType=vaccination&limit=100`,
                cred
            );
            if (res.ok) {
                const data = await res.json();
                setVaccineAppointments(Array.isArray(data) ? data : []);
            }
        } catch (error) {
            console.error("Failed to fetch vaccine appointments:", error);
        }
    };

    // Booking Modal State
    const [showBookingModal, setShowBookingModal] = useState(false);
    const [selectedVaccine, setSelectedVaccine] = useState(null);
    const [bookingDate, setBookingDate] = useState("");
    const [bookingTime, setBookingTime] = useState("09:00");
    const [selectedHospital, setSelectedHospital] = useState(null);
    const [isBooking, setIsBooking] = useState(false);
    const [bookingError, setBookingError] = useState("");
    const [bookingSuccess, setBookingSuccess] = useState(false);
    const [isViewMode, setIsViewMode] = useState(false);
    const [existingAppointment, setExistingAppointment] = useState(null);

    // Generate next 7 available dates
    const getAvailableDates = () => {
        const dates = [];
        for (let i = 1; i <= 7; i++) {
            const date = new Date();
            date.setDate(date.getDate() + i);
            dates.push({
                value: toLocalYmd(date),
                label: date.toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" })
            });
        }
        return dates;
    };

    const handleOpenBooking = (vaccine) => {
        // Check if there's already an appointment for this vaccine
        const existingAppt = vaccineAppointments.find(a =>
            a.vaccines?.some(v => v.name === vaccine.vaccineName && v.dose === vaccine.doseNumber)
        );

        setSelectedVaccine(vaccine);
        setSelectedHospital(null);
        setBookingDate("");
        setBookingTime("09:00");
        setSelectedProvider(null);
        setProviders([]);
        setSlots([]);
        setSelectedEhrSlot(null);
        setBookingSuccess(false);
        setBookingError("");

        if (existingAppt) {
            setIsViewMode(true);
            setExistingAppointment(existingAppt);
        } else {
            setIsViewMode(false);
            setExistingAppointment(null);
        }

        setShowBookingModal(true);
    };

    const handleBookVaccine = async () => {
        if (!selectedVaccine || !bookingDate || !selectedHospital) return;
        if (usingEhr && (!selectedProvider || !selectedEhrSlot)) return;
        if (!usingEhr && !bookingTime) return;
        setBookingError("");
        setIsBooking(true);

        try {
            const slot = usingEhr
                ? `${selectedEhrSlot.start} | ${selectedEhrSlot.label || selectedEhrSlot.start}`
                : `${bookingDate} | ${bookingTime}`;
            const res = await fetch("/api/appointments", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId: patient.id,
                    patientName: patient.name,
                    doctorType: "Pediatrician",
                    doctorName: usingEhr ? (selectedProvider?.name || "Provider") : "Vaccination Clinic",
                    hospitalId: selectedHospital.id,
                    hospitalName: selectedHospital.name || null,
                    providerId: usingEhr ? selectedProvider?.id : null,
                    slotId: usingEhr ? selectedEhrSlot?.id : null,
                    slot,
                    appointmentType: "vaccination",
                    vaccines: [{ name: selectedVaccine.vaccineName, dose: selectedVaccine.doseNumber }],
                    urgency: selectedVaccine.status === "Overdue" ? "urgent" : "routine",
                }),
            });

            if (res.ok) {
                setBookingSuccess(true);
                fetchVaccineAppointments(patient.id); // Refresh appointments
                setTimeout(() => {
                    setShowBookingModal(false);
                    setSelectedVaccine(null);
                }, 2000);
            } else {
                let message = "Could not book this appointment. Please try again.";
                let errPayload = null;
                try {
                    errPayload = await res.json();
                    if (typeof errPayload?.error === "string" && errPayload.error.trim()) {
                        message = errPayload.error.trim();
                    }
                } catch {
                    /* ignore */
                }
                setBookingError(message);
                if (usingEhr && selectedHospital?.id && selectedProvider?.id && bookingDate) {
                    const code = typeof errPayload?.code === "string" ? errPayload.code : null;
                    const hard = res.status === 409 || res.status === 404;
                    const soft =
                        code === "SLOT_UNAVAILABLE" ||
                        code === "SLOT_NOT_FOUND" ||
                        code === "SLOT_TIME_MISMATCH" ||
                        code === "EHR_BOOKING_CONFLICT";
                    if (hard || soft) {
                        try {
                            const sr = await fetch(
                                `/api/availability/slots?hospitalId=${encodeURIComponent(selectedHospital.id)}&providerId=${encodeURIComponent(selectedProvider.id)}&date=${encodeURIComponent(bookingDate)}&refresh=1`
                            );
                            const data = await sr.json();
                            setSlots(Array.isArray(data?.slots) ? data.slots : []);
                        } catch {
                            /* ignore */
                        }
                        setSelectedEhrSlot(null);
                    }
                }
            }
        } catch (error) {
            console.error("Failed to book vaccine:", error);
            setBookingError("Something went wrong. Check your connection and try again.");
        } finally {
            setIsBooking(false);
        }
    };

    useEffect(() => {
        let cancelled = false;
        const fetchProviders = async () => {
            if (!usingEhr || !selectedHospital?.id) {
                setProviders([]);
                return;
            }
            try {
                const res = await fetch(`/api/providers?hospitalId=${encodeURIComponent(selectedHospital.id)}&specialty=${encodeURIComponent('pediatrician')}`);
                const data = await res.json();
                const ps = Array.isArray(data?.providers) ? data.providers : [];
                if (cancelled) return;
                setProviders(ps.map((p) => ({ id: p.id, name: p.name || "Provider" })));
            } catch {
                if (cancelled) return;
                setProviders([]);
            }
        };
        fetchProviders();
        return () => { cancelled = true; };
    }, [usingEhr, selectedHospital?.id]);

    useEffect(() => {
        let cancelled = false;
        const fetchSlots = async () => {
            if (!usingEhr || !selectedHospital?.id || !selectedProvider?.id || !bookingDate) {
                setSlots([]);
                return;
            }
            setSlotsLoading(true);
            try {
                const res = await fetch(`/api/availability/slots?hospitalId=${encodeURIComponent(selectedHospital.id)}&providerId=${encodeURIComponent(selectedProvider.id)}&date=${encodeURIComponent(bookingDate)}`);
                const data = await res.json();
                const ss = Array.isArray(data?.slots) ? data.slots : [];
                if (cancelled) return;
                setSlots(ss);
            } catch {
                if (cancelled) return;
                setSlots([]);
            } finally {
                if (!cancelled) setSlotsLoading(false);
            }
        };
        fetchSlots();
        return () => { cancelled = true; };
    }, [usingEhr, selectedHospital?.id, selectedProvider?.id, bookingDate]);

    // Helper to check if vaccine has an appointment
    const getVaccineAppointment = (vaccine) => {
        return vaccineAppointments.find(a =>
            a.vaccines?.some(v => v.name === vaccine.vaccineName && v.dose === vaccine.doseNumber)
        );
    };

    const displayVaccinations = useMemo(() => {
        if (vaccinations.length > 0) return vaccinations;
        return planRowsFromStandardSchedule();
    }, [vaccinations]);

    const vaccinationsReceived = useMemo(
        () => vaccinations.filter((v) => v.status === "Completed"),
        [vaccinations]
    );

    const usingReferencePlanOnly = !loading && vaccinations.length === 0;

    // Group by Stage/Age (saved records from API, or full standard plan as fallback)
    const groupedVaccines = displayVaccinations.reduce((acc, v) => {
        if (!acc[v.scheduledAge]) {
            acc[v.scheduledAge] = [];
        }
        acc[v.scheduledAge].push(v);
        return acc;
    }, {});

    const sortedStages = sortStages(Object.keys(groupedVaccines));

    const vaccinationDocs = patientDocuments.filter(isVaccinationRelatedDocument);

    const nextBookableVaccine = useMemo(
        () => pickNextVaccineForBooking(displayVaccinations, getVaccineAppointment),
        [displayVaccinations, vaccineAppointments]
    );

    const handleBookVaccinationAppointment = () => {
        if (nextBookableVaccine) handleOpenBooking(nextBookableVaccine);
    };

    const getStatusColorClass = (status) => {
        if (status === "Completed") return "bg-green-100 text-green-700 border-green-200";
        if (status === "Overdue") return "bg-red-100 text-red-700 border-red-200";
        if (status === "Due") return "bg-amber-100 text-amber-700 border-amber-200";
        return "bg-gray-100 text-gray-600 border-gray-200";
    };

    const getStatusIcon = (status) => {
        if (status === "Completed") return (
            <svg className="w-5 h-5 text-green-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
            </svg>
        );
        if (status === "Due") return (
            <svg className="w-5 h-5 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
            </svg>
        );
        if (status === "Overdue") return (
            <svg className="w-5 h-5 text-red-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
        );
        return <div className="w-4 h-4 rounded-full border-2 border-gray-300"></div>;
    };

    return (
        <PatientPortalLayout
            patient={patient}
            activePage="vaccinations"
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
        >
            <main className="main-content pt-14 md:pt-0">
                {/* Header */}
                <header className="px-4 sm:px-8 py-6 bg-white border-b border-gray-100 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-10">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2 bg-teal-50 text-teal-600 rounded-lg shrink-0">
                            <SyringeIcon />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-gray-800">Vaccination Schedule</h1>
                            <p className="text-xs text-gray-500 font-medium">TRACK YOUR CHILD&apos;S IMMUNIZATION HISTORY</p>
                            {profileChildren.length > 1 ? (
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <label
                                        className="text-xs font-medium text-gray-600"
                                        htmlFor="vax-child-select"
                                    >
                                        Child
                                    </label>
                                    <select
                                        id="vax-child-select"
                                        className="text-sm border border-gray-200 rounded-lg px-2 py-1.5 bg-white text-gray-800"
                                        value={
                                            selectedChildId != null && String(selectedChildId).trim() !== ""
                                                ? String(selectedChildId)
                                                : String(profileChildren[0].id)
                                        }
                                        onChange={(e) => setSelectedChildId(e.target.value)}
                                    >
                                        {profileChildren.map((c) => (
                                            <option key={c.id} value={String(c.id)}>
                                                {c.name?.trim() ? c.name : "Child"}
                                                {c.dateOfBirth
                                                    ? ` (${String(c.dateOfBirth).slice(0, 10)})`
                                                    : ""}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            ) : null}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleBookVaccinationAppointment}
                            disabled={!nextBookableVaccine}
                            title={
                                nextBookableVaccine
                                    ? `Next: ${nextBookableVaccine.vaccineName} (${nextBookableVaccine.doseNumber})`
                                    : "All doses in this plan are complete"
                            }
                            className="flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-lg font-medium hover:bg-teal-700 disabled:opacity-50 disabled:pointer-events-none transition-colors text-sm"
                        >
                            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="m18 2 4 4" />
                                <path d="m17 7 3-3" />
                                <path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5" />
                                <path d="m9 11 4 4" />
                            </svg>
                            Book vaccination appointment
                        </button>
                        <button
                            type="button"
                            title="Opens medical records in a new tab"
                            onClick={() => {
                                window.open("/patient/records?tab=documents", "_blank", "noopener,noreferrer");
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-800 rounded-lg font-medium hover:bg-gray-50 transition-colors text-sm"
                        >
                            <svg className="w-4 h-4 text-teal-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                <polyline points="14 2 14 8 20 8" />
                                <line x1="16" y1="13" x2="8" y2="13" />
                                <line x1="16" y1="17" x2="8" y2="17" />
                            </svg>
                            Vaccination records
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push("/patient/appointments")}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors text-sm"
                        >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                            View Appointments
                            {vaccineAppointments.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 bg-white/20 rounded text-xs">
                                    {vaccineAppointments.length}
                                </span>
                            )}
                        </button>
                    </div>
                </header>

                <div className="flex-1 overflow-y-auto p-8">
                    <div className="max-w-4xl mx-auto">
                        {!documentsLoading && vaccinationDocs.length > 0 && (
                            <div className="mb-8 rounded-xl border border-teal-100 bg-teal-50/40 p-4 md:p-5">
                                <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                                    <div>
                                        <h2 className="text-sm font-bold text-teal-900">Immunization documents</h2>
                                        <p className="text-xs text-teal-800/80 mt-0.5">
                                            Files from your uploads that look like vaccination records (by filename).
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => router.push("/patient/records?tab=documents")}
                                        className="text-xs font-semibold text-teal-700 hover:text-teal-900 hover:underline"
                                    >
                                        Open all documents
                                    </button>
                                </div>
                                <ul className="space-y-2">
                                    {vaccinationDocs.map((doc) => (
                                        <li key={doc.id}>
                                            <a
                                                href={`/api/patient-documents/${doc.id}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-2 text-sm font-medium text-gray-800 hover:text-teal-700 underline-offset-2 hover:underline"
                                            >
                                                <svg className="w-4 h-4 shrink-0 text-teal-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                    <polyline points="14 2 14 8 20 8" />
                                                </svg>
                                                <span className="truncate">{doc.fileName || "Document"}</span>
                                                {doc.createdAt && (
                                                    <span className="text-xs font-normal text-gray-500 shrink-0">
                                                        {new Date(doc.createdAt).toLocaleDateString()}
                                                    </span>
                                                )}
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {!documentsLoading && patientDocuments.length > 0 && vaccinationDocs.length === 0 && (
                            <div className="mb-8 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                                <p className="font-medium text-slate-800">Uploaded documents</p>
                                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                    You have {patientDocuments.length} file{patientDocuments.length === 1 ? "" : "s"} on file, but none matched vaccination-related filenames. Open{" "}
                                    <button
                                        type="button"
                                        onClick={() => router.push("/patient/records?tab=documents")}
                                        className="font-semibold text-teal-700 hover:underline"
                                    >
                                        Medical records → Documents
                                    </button>{" "}
                                    to view or upload a card or certificate.
                                </p>
                            </div>
                        )}

                        {/* Vaccinations received + booking plan */}
                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                                <div className="animate-spin mb-4">
                                    <svg className="w-8 h-8 text-teal-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                </div>
                                <p>Loading vaccination records...</p>
                            </div>
                        ) : (
                            <>
                                <section className="mb-8 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 md:p-5" aria-labelledby="vaccinations-received-heading">
                                    <h2 id="vaccinations-received-heading" className="text-sm font-bold text-emerald-900">
                                        Vaccinations received
                                    </h2>
                                    <p className="text-xs text-emerald-800/85 mt-0.5">
                                        Doses your care team has marked complete on your chart.
                                    </p>
                                    {vaccinationsReceived.length === 0 ? (
                                        <p className="text-sm text-slate-600 mt-3">
                                            None recorded yet. After a visit, completed doses appear here with the date given.
                                        </p>
                                    ) : (
                                        <>
                                            <p className="text-xs font-semibold text-emerald-900 mt-3">
                                                {vaccinationsReceived.length} dose{vaccinationsReceived.length === 1 ? "" : "s"} received
                                            </p>
                                            <ul className="mt-2 space-y-2 max-h-48 overflow-y-auto pr-1">
                                                {vaccinationsReceived.map((v) => (
                                                    <li
                                                        key={v.id}
                                                        className="flex flex-wrap items-baseline justify-between gap-2 text-sm border border-emerald-100/80 bg-white/80 rounded-lg px-3 py-2"
                                                    >
                                                        <span className="font-semibold text-slate-800">
                                                            {v.vaccineName}{" "}
                                                            <span className="text-xs font-normal text-slate-500">({v.doseNumber})</span>
                                                        </span>
                                                        <span className="text-xs text-emerald-700 font-medium">
                                                            {v.administeredDate
                                                                ? new Date(v.administeredDate).toLocaleDateString()
                                                                : "Completed"}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </>
                                    )}
                                </section>

                                {usingReferencePlanOnly && (
                                    <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                                        <p className="font-medium">Could not load your saved schedule</p>
                                        <p className="text-xs mt-1 leading-relaxed text-amber-900/90">
                                            You can still book using the full pediatric reference plan below (same doses as the CDC-style schedule). Try again to sync personal due dates from your profile.
                                        </p>
                                        {patient?.id ? (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setLoading(true);
                                                    loadVaccinationPageData(
                                                        patient.id,
                                                        vaccinationChildQueryKey
                                                    );
                                                }}
                                                className="mt-2 text-xs font-semibold text-amber-900 underline hover:no-underline"
                                            >
                                                Retry loading saved records
                                            </button>
                                        ) : null}
                                    </div>
                                )}

                                <div className="mb-6">
                                    <h2 className="text-lg font-bold text-gray-800">Your booking plan</h2>
                                    <p className="text-sm text-gray-500 mt-0.5">
                                        Tap a dose below to book that shot, or use{" "}
                                        <span className="font-medium text-gray-600">Book vaccination appointment</span>{" "}
                                        at the top for the next recommended dose.
                                    </p>
                                </div>

                                <div className="space-y-8 relative">
                                    <div className="absolute left-[19px] top-4 bottom-0 w-0.5 bg-gray-100 -z-10"></div>

                                    {sortedStages.map((stage) => (
                                        <div key={stage} className="relative pl-10 animate-fadeIn">
                                            <div className="absolute left-0 top-0 w-10 h-10 flex items-center justify-center bg-white rounded-full border border-gray-100 shadow-sm z-10">
                                                <div className="w-3 h-3 bg-teal-500 rounded-full"></div>
                                            </div>

                                            <div className="mb-2">
                                                <span className="inline-block px-3 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-bold uppercase tracking-wide border border-teal-100">
                                                    {stage}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                                                {groupedVaccines[stage].map((vac) => (
                                                    <div
                                                        key={vac.id}
                                                        role={vac.status !== "Completed" ? "button" : undefined}
                                                        tabIndex={vac.status !== "Completed" ? 0 : undefined}
                                                        onClick={() => vac.status !== "Completed" && handleOpenBooking(vac)}
                                                        onKeyDown={(e) => {
                                                            if (vac.status === "Completed") return;
                                                            if (e.key === "Enter" || e.key === " ") {
                                                                e.preventDefault();
                                                                handleOpenBooking(vac);
                                                            }
                                                        }}
                                                        className={`group bg-white p-4 rounded-xl border transition-all duration-200 hover:shadow-md ${vac.status === "Completed"
                                                            ? "border-green-100 bg-green-50/10"
                                                            : "border-gray-100 hover:border-teal-200 cursor-pointer hover:bg-teal-50/30"
                                                            }`}
                                                    >
                                                        <div className="flex items-start justify-between">
                                                            <div>
                                                                <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                                                    {vac.vaccineName}
                                                                    <span className="text-[10px] font-normal text-gray-400 border border-gray-100 rounded px-1.5 py-0.5 bg-gray-50">
                                                                        {vac.doseNumber}
                                                                    </span>
                                                                </h3>
                                                                {vac.administeredDate && (
                                                                    <p className="text-xs text-green-600 mt-1 font-medium">
                                                                        Administered: {new Date(vac.administeredDate).toLocaleDateString()}
                                                                    </p>
                                                                )}
                                                            </div>
                                                            <div
                                                                className={`flex items-center justify-center w-8 h-8 rounded-full ${vac.status === "Completed" ? "bg-green-100" : "bg-gray-50 group-hover:bg-teal-50"
                                                                    }`}
                                                            >
                                                                {getStatusIcon(vac.status)}
                                                            </div>
                                                        </div>
                                                        <div className="mt-3 flex items-center gap-2 flex-wrap">
                                                            {(() => {
                                                                const appt = getVaccineAppointment(vac);
                                                                if (appt) {
                                                                    return (
                                                                        <span className="text-[10px] px-2 py-0.5 rounded border bg-blue-100 text-blue-700 border-blue-200">
                                                                            SCHEDULED
                                                                        </span>
                                                                    );
                                                                }
                                                                return (
                                                                    <span className={`text-[10px] px-2 py-0.5 rounded border ${getStatusColorClass(vac.status)}`}>
                                                                        {vac.status === "Pending" ? "UPCOMING" : vac.status.toUpperCase()}
                                                                    </span>
                                                                );
                                                            })()}
                                                            {vac.status !== "Completed" && (
                                                                <span className="text-[10px] text-gray-400 ml-auto">
                                                                    {getVaccineAppointment(vac) ? "Tap to view / reschedule" : "Tap to book"}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </main>

            {/* Booking Modal */}
            {showBookingModal && selectedVaccine && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[min(90dvh,720px)] overflow-y-auto p-6 animate-in zoom-in-95 my-auto">
                        {bookingSuccess ? (
                            <div className="text-center py-8">
                                <div className="w-16 h-16 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
                                    <svg className="w-8 h-8 text-green-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                </div>
                                <h3 className="text-xl font-bold text-gray-800">Appointment Booked!</h3>
                                <p className="text-gray-500 mt-2">Your vaccination appointment has been scheduled.</p>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center justify-between mb-6">
                                    <h3 className="text-lg font-bold text-gray-800">Book Vaccination</h3>
                                    <button
                                        type="button"
                                        onClick={() => setShowBookingModal(false)}
                                        className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
                                    >
                                        <svg className="w-4 h-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <line x1="18" y1="6" x2="6" y2="18" />
                                            <line x1="6" y1="6" x2="18" y2="18" />
                                        </svg>
                                    </button>
                                </div>

                                <div className="bg-teal-50 border border-teal-100 rounded-xl p-4 mb-6">
                                    <p className="text-sm font-semibold text-teal-800">{selectedVaccine.vaccineName}</p>
                                    <p className="text-xs text-teal-600">{selectedVaccine.doseNumber} • Scheduled: {selectedVaccine.scheduledAge}</p>
                                </div>

                                {isViewMode && existingAppointment ? (
                                    /* View Existing Appointment */
                                    <div className="space-y-4">
                                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                                            <p className="text-xs font-semibold text-blue-600 uppercase mb-2">Scheduled Appointment</p>
                                            <div className="space-y-2">
                                                <div className="flex justify-between">
                                                    <span className="text-sm text-gray-600">Date & Time:</span>
                                                    <span className="text-sm font-semibold text-gray-800">{existingAppointment.slot}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-sm text-gray-600">Hospital:</span>
                                                    <span className="text-sm font-semibold text-gray-800">{existingAppointment.hospitalName || "Vaccination Clinic"}</span>
                                                </div>
                                                <div className="flex justify-between">
                                                    <span className="text-sm text-gray-600">Status:</span>
                                                    <span className="text-sm font-semibold text-green-600">{existingAppointment.status}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex gap-3">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setIsViewMode(false);
                                                    setExistingAppointment(null);
                                                }}
                                                className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-bold py-3 rounded-xl transition-colors"
                                            >
                                                Reschedule
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowBookingModal(false)}
                                                className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold py-3 rounded-xl transition-colors"
                                            >
                                                Close
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    /* New Booking Form */
                                    <div className="space-y-5">
                                        {/* Hospital Selection */}
                                        <div>
                                            <label className="text-sm font-semibold text-gray-700 mb-2 block">Select Hospital</label>
                                            <div className="grid grid-cols-1 gap-2">
                                                {(usingEhr ? ehrHospitals : LOCAL_FALLBACK_HOSPITALS).map((hospital) => (
                                                    <button
                                                        type="button"
                                                        key={hospital.id}
                                                        onClick={() => setSelectedHospital(hospital)}
                                                        className={`p-3 rounded-xl border-2 text-left transition-all ${selectedHospital?.id === hospital.id
                                                            ? "border-teal-500 bg-teal-50"
                                                            : "border-gray-200 hover:border-teal-300"
                                                            }`}
                                                    >
                                                        <p className="font-semibold text-gray-800">{hospital.name}</p>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {usingEhr && (
                                            <div>
                                                <label className="text-sm font-semibold text-gray-700 mb-2 block">Select Provider</label>
                                                <div className="grid grid-cols-1 gap-2">
                                                    {providers.map((p) => (
                                                        <button
                                                            type="button"
                                                            key={p.id}
                                                            onClick={() => { setSelectedProvider(p); setSelectedEhrSlot(null); }}
                                                            className={`p-3 rounded-xl border-2 text-left transition-all ${selectedProvider?.id === p.id
                                                                ? "border-teal-500 bg-teal-50"
                                                                : "border-gray-200 hover:border-teal-300"
                                                                }`}
                                                        >
                                                            <p className="font-semibold text-gray-800">{p.name}</p>
                                                        </button>
                                                    ))}
                                                    {providers.length === 0 && (
                                                        <div className="text-sm text-gray-500">No providers found.</div>
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {/* Date Selection */}
                                        <div>
                                            <label className="text-sm font-semibold text-gray-700 mb-2 block">Available Dates</label>
                                            <div className="grid grid-cols-2 gap-2">
                                                {getAvailableDates().map((date) => (
                                                    <button
                                                        type="button"
                                                        key={date.value}
                                                        onClick={() => setBookingDate(date.value)}
                                                        className={`p-2.5 rounded-xl border-2 text-center transition-all ${bookingDate === date.value
                                                            ? "border-teal-500 bg-teal-600 text-white"
                                                            : "border-gray-200 hover:bg-gray-50 text-gray-700"
                                                            }`}
                                                    >
                                                        <p className="text-sm font-medium">{date.label}</p>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Time Selection */}
                                        {!usingEhr ? (
                                            <div>
                                                <label className="text-sm font-semibold text-gray-700 mb-2 block">Time Slot</label>
                                                <div className="grid grid-cols-3 gap-2">
                                                    {["09:00", "10:00", "11:00", "14:00", "15:00", "16:00"].map((time) => (
                                                        <button
                                                            type="button"
                                                            key={time}
                                                            onClick={() => setBookingTime(time)}
                                                            className={`p-2 rounded-lg border-2 text-center transition-all ${bookingTime === time
                                                                ? "border-teal-500 bg-teal-50 text-teal-700"
                                                                : "border-gray-200 hover:bg-gray-50 text-gray-700"
                                                                }`}
                                                        >
                                                            {parseInt(time) > 12 ? `${parseInt(time) - 12}:00 PM` : `${parseInt(time)}:00 AM`}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        ) : (
                                            <div>
                                                <label className="text-sm font-semibold text-gray-700 mb-2 block">Available Slots</label>
                                                {slotsLoading ? (
                                                    <div className="text-sm text-gray-500">Loading slots...</div>
                                                ) : (
                                                    <div className="grid grid-cols-1 gap-2">
                                                        {slots.slice(0, 12).map((s) => (
                                                            <button
                                                                type="button"
                                                                key={s.id}
                                                                onClick={() => setSelectedEhrSlot(s)}
                                                                className={`p-3 rounded-xl border-2 text-left transition-all ${selectedEhrSlot?.id === s.id
                                                                    ? "border-teal-500 bg-teal-50"
                                                                    : "border-gray-200 hover:border-teal-300"
                                                                    }`}
                                                            >
                                                                <p className="font-semibold text-gray-800">{s.label || s.start}</p>
                                                            </button>
                                                        ))}
                                                        {slots.length === 0 && (
                                                            <div className="text-sm text-gray-500">No slots found for this date.</div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {bookingError ? (
                                            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2" role="alert">
                                                {bookingError}
                                            </p>
                                        ) : null}

                                        <button
                                            type="button"
                                            onClick={handleBookVaccine}
                                            disabled={isBooking || !bookingDate || !selectedHospital || (usingEhr && (!selectedProvider || !selectedEhrSlot))}
                                            className="w-full bg-teal-600 hover:bg-teal-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
                                        >
                                            {isBooking ? (
                                                <>
                                                    <svg className="w-5 h-5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                                                    </svg>
                                                    Booking...
                                                </>
                                            ) : (
                                                "Confirm Booking"
                                            )}
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}
        </PatientPortalLayout>
    );
}
