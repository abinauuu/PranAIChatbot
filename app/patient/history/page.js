"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import PatientSidebar from "@/components/PatientSidebar";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import {
    formatHistoryDate,
    formatHistoryTime,
    formatSlotForDisplay,
} from "@/lib/historyDisplay";

// Icons
const ArrowLeftIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m12 19-7-7 7-7" />
        <path d="M19 12H5" />
    </svg>
);

const MenuIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="4" x2="20" y1="12" y2="12" />
        <line x1="4" x2="20" y1="6" y2="6" />
        <line x1="4" x2="20" y1="18" y2="18" />
    </svg>
);

const TimelineListIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="8" x2="21" y1="6" y2="6" />
        <line x1="8" x2="21" y1="12" y2="12" />
        <line x1="8" x2="21" y1="18" y2="18" />
        <line x1="3" x2="3.01" y1="6" y2="6" />
        <line x1="3" x2="3.01" y1="12" y2="12" />
        <line x1="3" x2="3.01" y1="18" y2="18" />
    </svg>
);

const CalendarIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

const MessageIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
);

const ClockIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
    </svg>
);

const FileIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
    </svg>
);

const LoaderIcon = () => (
    <svg className="icon-md animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
);

const PillIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
        <path d="m8.5 8.5 7 7" />
    </svg>
);

function parseItemDate(raw) {
    const t = raw?.createdAt ?? raw?.created_at;
    if (!t) return null;
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
}

/** Stable string id for timeline rows (API may use id / _id / chatId as string or number). */
function rowId(item) {
    const v = item?.id ?? item?._id ?? item?.chatId;
    return v == null ? null : String(v);
}

/** Parse API error body or fall back to status text */
async function readApiErrorMessage(res) {
    try {
        const j = await res.json();
        if (j && typeof j.error === "string") return j.error;
    } catch {
        /* ignore */
    }
    return `Request failed (${res.status})`;
}

export default function PatientHistory() {
    const router = useRouter();
    const { data: session, status } = useSession();
    const [patient, setPatient] = useState(null);
    const [historyItems, setHistoryItems] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [selectedId, setSelectedId] = useState(null);
    const [filter, setFilter] = useState("all");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [historyNetworkError, setHistoryNetworkError] = useState(null);
    const [historyEndpointErrors, setHistoryEndpointErrors] = useState({
        chats: null,
        appointments: null,
        prescriptions: null,
    });
    const [refreshNonce, setRefreshNonce] = useState(0);
    const [appointmentCancelError, setAppointmentCancelError] = useState(null);
    const [appointmentCancelLoading, setAppointmentCancelLoading] = useState(false);

    useEffect(() => {
        if (status === "loading") return;

        if (status === "unauthenticated") {
            setPatient(null);
            setHistoryItems([]);
            setSelectedId(null);
            setIsLoading(false);
            setHistoryNetworkError(null);
            setHistoryEndpointErrors({ chats: null, appointments: null, prescriptions: null });
            return;
        }

        const uid = session?.user?.id;
        if (!uid) {
            setIsLoading(false);
            setHistoryNetworkError(null);
            setHistoryEndpointErrors({ chats: null, appointments: null, prescriptions: null });
            return;
        }

        const patientData = {
            id: uid,
            name: session.user?.name || session.user?.email || "Patient",
        };
        setPatient(patientData);

        let cancelled = false;

        const fetchData = async () => {
            setIsLoading(true);
            setHistoryNetworkError(null);
            setHistoryEndpointErrors({ chats: null, appointments: null, prescriptions: null });
            try {
                let chats = [];
                let appointments = [];
                let prescriptions = [];
                let errChats = null;
                let errAppointments = null;
                let errPrescriptions = null;

                try {
                    const cred = { credentials: "include" };
                    const [chatsRes, appointmentsRes, prescriptionsRes] = await Promise.all([
                        fetch(`/api/chats?patientId=${patientData.id}`, cred),
                        fetch(`/api/appointments?patientId=${patientData.id}`, cred),
                        fetch(`/api/prescriptions?patientId=${patientData.id}`, cred),
                    ]);
                    if (chatsRes.ok) {
                        const j = await chatsRes.json();
                        chats = Array.isArray(j) ? j : [];
                    } else {
                        errChats = await readApiErrorMessage(chatsRes);
                        if (process.env.NODE_ENV === "development") {
                            console.warn("[history] GET /api/chats failed", chatsRes.status, errChats);
                        }
                    }
                    if (appointmentsRes.ok) {
                        const j = await appointmentsRes.json();
                        appointments = Array.isArray(j) ? j : [];
                    } else {
                        errAppointments = await readApiErrorMessage(appointmentsRes);
                        if (process.env.NODE_ENV === "development") {
                            console.warn("[history] GET /api/appointments failed", appointmentsRes.status, errAppointments);
                        }
                    }
                    if (prescriptionsRes.ok) {
                        const j = await prescriptionsRes.json();
                        prescriptions = Array.isArray(j) ? j : [];
                    } else {
                        errPrescriptions = await readApiErrorMessage(prescriptionsRes);
                        if (process.env.NODE_ENV === "development") {
                            console.warn("[history] GET /api/prescriptions failed", prescriptionsRes.status, errPrescriptions);
                        }
                    }
                    setHistoryEndpointErrors({
                        chats: errChats,
                        appointments: errAppointments,
                        prescriptions: errPrescriptions,
                    });
                } catch (e) {
                    console.warn("History API fetch failed", e);
                    setHistoryNetworkError(
                        e instanceof Error ? e.message : "Network error while loading history."
                    );
                    setHistoryEndpointErrors({ chats: null, appointments: null, prescriptions: null });
                }

                const combined = [
                    ...appointments.map((a) => {
                        const date = parseItemDate(a) || new Date(0);
                        return { ...a, type: "appointment", date };
                    }),
                    ...chats.map((c) => {
                        const date = parseItemDate(c) || new Date(0);
                        return { ...c, type: "consultation", date };
                    }),
                    ...prescriptions.map((p) => {
                        const date = parseItemDate(p) || new Date(0);
                        return { ...p, type: "prescription", date };
                    }),
                ]
                    .filter((row) => row.date.getTime() !== 0)
                    .sort((a, b) => b.date - a.date);

                setHistoryItems(combined);
            } catch (error) {
                console.error("Failed to fetch history:", error);
                setHistoryNetworkError(
                    error instanceof Error ? error.message : "Something went wrong loading history."
                );
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        fetchData();
        return () => {
            cancelled = true;
        };
    }, [status, session?.user?.id, refreshNonce]);

    const filteredItems = useMemo(() => {
        if (filter === "all") return historyItems;
        return historyItems.filter(item => item.type === filter);
    }, [historyItems, filter]);

    useEffect(() => {
        if (status !== "authenticated") return;
        const list =
            filter === "all" ? historyItems : historyItems.filter((item) => item.type === filter);
        if (list.length === 0) {
            setSelectedId(null);
            return;
        }
        setSelectedId((prev) => {
            const prevKey = prev == null ? null : String(prev);
            const match = list.find((item) => rowId(item) === prevKey);
            if (match) return prevKey;
            const f = list[0];
            return rowId(f);
        });
    }, [status, historyItems, filter]);

    const selectedItem = useMemo(() => {
        if (!selectedId) return null;
        const key = String(selectedId);
        return historyItems.find((item) => rowId(item) === key);
    }, [historyItems, selectedId]);

    /** Map saved chat threadId (from medbot) to chats.json row id for “Continue chat” from appointments. */
    const chatThreadIdToChatId = useMemo(() => {
        const m = new Map();
        for (const item of historyItems) {
            if (item.type !== "consultation") continue;
            const tid = item.threadId;
            if (tid == null || String(tid).trim().length < 8) continue;
            const cid = rowId(item);
            if (cid) m.set(String(tid).trim(), cid);
        }
        return m;
    }, [historyItems]);

    const continueChatIdForSelection = useMemo(() => {
        if (!selectedItem) return null;
        if (selectedItem.type === "consultation") {
            return rowId(selectedItem);
        }
        if (selectedItem.type === "appointment") {
            const st = selectedItem.sourceChatThreadId;
            if (st == null || String(st).trim().length < 8) return null;
            return chatThreadIdToChatId.get(String(st).trim()) ?? null;
        }
        return null;
    }, [selectedItem, chatThreadIdToChatId]);

    const handleSelect = (item) => {
        setAppointmentCancelError(null);
        setSelectedId(rowId(item));
        setMobileMenuOpen(false);
    };

    const handleCancelAppointment = async () => {
        if (!selectedItem || selectedItem.type !== "appointment" || !selectedItem.id) return;
        setAppointmentCancelError(null);
        setAppointmentCancelLoading(true);
        try {
            const res = await fetch(`/api/appointments/${selectedItem.id}`, {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "Cancelled" }),
            });
            if (!res.ok) {
                const msg = await readApiErrorMessage(res);
                setAppointmentCancelError(msg);
                return;
            }
            setRefreshNonce((n) => n + 1);
        } catch (e) {
            setAppointmentCancelError(
                e instanceof Error ? e.message : "Could not cancel this appointment."
            );
        } finally {
            setAppointmentCancelLoading(false);
        }
    };

    const isGuest = status === "unauthenticated";

    const anyHistoryError =
        !!historyNetworkError ||
        !!historyEndpointErrors.chats ||
        !!historyEndpointErrors.appointments ||
        !!historyEndpointErrors.prescriptions;
    const allHistoryEndpointsErrored =
        !!historyEndpointErrors.chats &&
        !!historyEndpointErrors.appointments &&
        !!historyEndpointErrors.prescriptions;
    const historyLoadFailed = !!historyNetworkError || allHistoryEndpointsErrored;

    const mainShellClass =
        "flex flex-1 flex-col min-h-0 py-4 sm:py-6 lg:py-8 px-0 transition-all duration-300 w-full min-w-0 max-w-none";

    if (status === "loading" || (status === "authenticated" && isLoading)) {
        return (
            <div className="flex min-h-screen w-full items-stretch bg-slate-50 font-sans text-slate-900">
                <PatientSidebar
                    patient={patient}
                    activePage="history"
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                />
                <main className={mainShellClass}>
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(true)}
                        className="md:hidden fixed top-4 left-4 z-110 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                        aria-label="Open menu"
                    >
                        <MenuIcon />
                    </button>
                    <div className="history-page-inner flex flex-1 flex-col min-h-0 w-full max-w-none px-0 pt-14 md:pt-0">
                        <div className="mx-4 rounded-2xl border border-slate-100 bg-white p-10 shadow-sm sm:mx-6 lg:mx-8">
                            <div className="flex flex-col items-center gap-4">
                                <div className="text-teal-600">
                                    <LoaderIcon />
                                </div>
                                <p className="text-base font-semibold text-slate-800">Loading your timeline</p>
                                <p className="text-sm text-slate-500">Fetching your appointments and chats.</p>
                                <div className="mt-4 h-2 w-full max-w-md animate-pulse rounded-full bg-slate-100" />
                                <div className="h-2 w-full max-w-sm animate-pulse rounded-full bg-slate-100" />
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen w-full items-stretch bg-slate-50 font-sans text-slate-900">
            <PatientSidebar
                patient={patient}
                activePage="history"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            />

            <main className={mainShellClass}>
                <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    className="md:hidden fixed top-4 left-4 z-110 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                    aria-label="Open menu"
                >
                    <MenuIcon />
                </button>

                <div className={`history-timeline-overlay ${mobileMenuOpen ? "open" : ""}`} onClick={() => setMobileMenuOpen(false)} />

                <button
                    type="button"
                    className="history-timeline-fab md:hidden"
                    onClick={() => setMobileMenuOpen(true)}
                    aria-label="Open timeline"
                >
                    <TimelineListIcon />
                </button>

                <div className="history-page-inner flex flex-1 flex-col min-h-0 w-full max-w-none px-0 pt-14 md:pt-0">
                    <header className="history-page-header flex flex-shrink-0 flex-col md:flex-row md:items-start md:justify-between gap-4 mb-4 px-4 sm:px-6 lg:px-8 lg:mb-5">
                        <div>
                            <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                                <button
                                    type="button"
                                    className="cursor-pointer hover:text-teal-600 transition-colors bg-transparent border-0 p-0 font-inherit"
                                    onClick={() => router.push("/")}
                                >
                                    Home
                                </button>
                                <span>/</span>
                                <span>Chat History</span>
                            </div>
                            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Chat History</h1>
                            <p className="text-slate-500 mt-1">Appointments, consultations, and prescriptions in one timeline.</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => router.push("/")}
                            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-white hover:text-slate-900 transition-all flex items-center gap-2 self-start md:self-center shrink-0"
                        >
                            <ArrowLeftIcon /> Back to Home
                        </button>
                    </header>

                    {!isGuest && anyHistoryError && (
                        <div
                            className="mx-4 mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:mx-6 lg:mx-8"
                            role="alert"
                        >
                            {historyNetworkError && (
                                <p className="font-medium text-amber-900">{historyNetworkError}</p>
                            )}
                            {!historyNetworkError && (
                                <p className="font-medium text-amber-900">
                                    Some history data could not be loaded.
                                </p>
                            )}
                            {(historyEndpointErrors.chats ||
                                historyEndpointErrors.appointments ||
                                historyEndpointErrors.prescriptions) && (
                                <ul className="mt-2 list-inside list-disc space-y-1 text-amber-900/90">
                                    {historyEndpointErrors.chats && (
                                        <li>
                                            <span className="font-semibold">Chats:</span>{" "}
                                            {historyEndpointErrors.chats}
                                        </li>
                                    )}
                                    {historyEndpointErrors.appointments && (
                                        <li>
                                            <span className="font-semibold">Appointments:</span>{" "}
                                            {historyEndpointErrors.appointments}
                                        </li>
                                    )}
                                    {historyEndpointErrors.prescriptions && (
                                        <li>
                                            <span className="font-semibold">Prescriptions:</span>{" "}
                                            {historyEndpointErrors.prescriptions}
                                        </li>
                                    )}
                                </ul>
                            )}
                            <button
                                type="button"
                                className="mt-3 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                                onClick={() => setRefreshNonce((n) => n + 1)}
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    <div className="history-layout history-layout-fill w-full max-w-none px-4 sm:px-6 lg:px-8">
                {/* Timeline list column */}
                <div className={`history-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
                    <div className="history-col-header">
                        <h2 className="history-col-title">Timeline</h2>
                        <p className="history-col-subtitle">
                            {isGuest ? "Sign in to load your visits and chats." : "Filter and open an entry to see details."}
                        </p>
                    </div>

                    <div className="sidebar-filters history-filter-grid">
                        <button
                            type="button"
                            className={`history-filter-btn ${filter === 'all' ? 'active' : ''}`}
                            onClick={() => setFilter('all')}
                        >
                            All
                        </button>
                        <button
                            type="button"
                            className={`history-filter-btn ${filter === 'appointment' ? 'active' : ''}`}
                            onClick={() => setFilter('appointment')}
                        >
                            Appointments
                        </button>
                        <button
                            type="button"
                            className={`history-filter-btn ${filter === 'consultation' ? 'active' : ''}`}
                            onClick={() => setFilter('consultation')}
                        >
                            Consultations
                        </button>
                        <button
                            type="button"
                            className={`history-filter-btn ${filter === 'prescription' ? 'active' : ''}`}
                            onClick={() => setFilter('prescription')}
                        >
                            Prescriptions
                        </button>
                    </div>

                    <div className="sidebar-list">
                        {filteredItems.length === 0 ? (
                            <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--neutral-500)' }}>
                                <p style={{ fontSize: '14px', lineHeight: 1.5 }}>
                                    {isGuest
                                        ? 'Sign in to see saved chats and appointments.'
                                        : historyItems.length === 0 && historyLoadFailed
                                          ? 'We could not load your timeline. Use Retry above or try again later.'
                                          : historyItems.length === 0 && anyHistoryError && !historyLoadFailed
                                            ? 'Nothing loaded for the feeds that succeeded. Fix errors above or retry.'
                                          : historyItems.length === 0
                                            ? 'Nothing here yet. Chats and bookings will show up after you use medbot.'
                                            : 'Nothing matches this filter. Try another tab or show all.'}
                                </p>
                            </div>
                        ) : (
                            filteredItems.map((item, i) => {
                                const id = rowId(item);
                                const isActive = id != null && id === selectedId;
                                const listTitle =
                                    item.type === 'appointment'
                                        ? item.doctorName || 'Appointment'
                                        : item.type === 'prescription'
                                          ? item.diagnosis || 'Prescription'
                                          : `${item.doctorType ? `${item.doctorType} consult` : 'Chat consult'}`;
                                return (
                                    <div
                                        key={id ?? `row-${i}`}
                                        className={`sidebar-item ${isActive ? 'active' : ''}`}
                                        onClick={() => handleSelect(item)}
                                    >
                                        <div className="item-header">
                                            <span className="item-title">
                                                {listTitle}
                                            </span>
                                            <span className="item-date">{formatHistoryDate(item.date)}</span>
                                        </div>
                                        <div className="item-subtitle">
                                            {item.type === 'appointment' ? <CalendarIcon /> : item.type === 'prescription' ? <PillIcon /> : <MessageIcon />}
                                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                                                {item.type === 'appointment' ? item.doctorType : item.type === 'prescription' ? item.diagnosis : item.symptoms}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Main Content */}
                <div className="history-main">
                    {isGuest ? (
                        <div className="empty-state" style={{ padding: '48px', maxWidth: 480, margin: '0 auto', textAlign: 'center' }}>
                            <h2 style={{ marginBottom: 12, fontSize: '1.35rem', color: 'var(--primary-800)' }}>Sign in to view your history</h2>
                            <p style={{ color: 'var(--neutral-500)', marginBottom: 24, lineHeight: 1.5 }}>
                                Saved chats and appointments appear here after you log in with your mobile number or Google.
                            </p>
                            <Link
                                href="/patient/register?redirect=/patient/history"
                                className="btn btn-primary"
                                style={{ display: 'inline-block' }}
                            >
                                Login / Register
                            </Link>
                        </div>
                    ) : historyItems.length === 0 && historyLoadFailed ? (
                        <div
                            style={{
                                maxWidth: 520,
                                margin: "0 auto",
                                padding: "48px 32px",
                                textAlign: "center",
                                borderRadius: "20px",
                                background: "white",
                                boxShadow: "0 12px 40px rgba(15, 118, 110, 0.06)",
                                border: "1px solid rgba(185, 28, 28, 0.2)",
                            }}
                        >
                            <h2 style={{ margin: "0 0 12px", fontSize: "1.35rem", color: "var(--primary-800)" }}>
                                Couldn&apos;t load your history
                            </h2>
                            <p style={{ color: "var(--neutral-500)", lineHeight: 1.6, marginBottom: 16 }}>
                                {historyNetworkError ||
                                    "All history requests failed. Check that you are signed in and try again."}
                            </p>
                            <button
                                type="button"
                                className="btn btn-primary"
                                style={{ display: "inline-block" }}
                                onClick={() => setRefreshNonce((n) => n + 1)}
                            >
                                Retry
                            </button>
                        </div>
                    ) : historyItems.length === 0 ? (
                        <div
                            style={{
                                maxWidth: 520,
                                margin: "0 auto",
                                padding: "48px 32px",
                                textAlign: "center",
                                borderRadius: "20px",
                                background: "white",
                                boxShadow: "0 12px 40px rgba(15, 118, 110, 0.06)",
                                border: "1px solid rgba(15, 118, 110, 0.1)",
                            }}
                        >
                            <div
                                style={{
                                    width: 56,
                                    height: 56,
                                    margin: "0 auto 20px",
                                    borderRadius: "16px",
                                    background: "linear-gradient(135deg, var(--primary-50), #e0f2f0)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    color: "var(--primary-600)",
                                }}
                            >
                                <CalendarIcon />
                            </div>
                            <h2 style={{ margin: "0 0 12px", fontSize: "1.35rem", color: "var(--primary-800)" }}>No history yet</h2>
                            <p style={{ color: "var(--neutral-500)", lineHeight: 1.6, marginBottom: 24 }}>
                                {anyHistoryError
                                    ? "Loaded data is empty; other feeds had errors above. Retry or use medbot to create visits and chats."
                                    : "When you book visits or chat with medbot, they will appear here in one place."}
                            </p>
                            <Link href="/" className="btn btn-primary" style={{ display: "inline-block" }}>
                                Start from home
                            </Link>
                        </div>
                    ) : filteredItems.length === 0 ? (
                        <div className="empty-state" style={{ padding: "48px", textAlign: "center", maxWidth: 440, margin: "0 auto" }}>
                            <h2 style={{ marginBottom: 12, fontSize: "1.2rem", color: "var(--primary-800)" }}>Nothing in this category</h2>
                            <p style={{ color: "var(--neutral-500)", marginBottom: 20, lineHeight: 1.5 }}>
                                Try a different filter or show everything on your timeline.
                            </p>
                            <button type="button" className="btn btn-primary" onClick={() => setFilter("all")}>
                                Show all
                            </button>
                        </div>
                    ) : !selectedItem ? (
                        <div className="empty-state" style={{ padding: "48px", textAlign: "center", maxWidth: 420, margin: "0 auto" }}>
                            <p style={{ color: "var(--neutral-600)", fontSize: "15px" }}>Select an entry on the left to see full details.</p>
                        </div>
                    ) : (
                        <div
                            className={`fade-in history-detail-root ${
                                selectedItem.type === "consultation" &&
                                selectedItem.messages &&
                                selectedItem.messages.length > 0
                                    ? "history-detail-root--chat"
                                    : ""
                            }`}
                        >
                            <div className="detail-header">
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                                        <h1 style={{ fontSize: '24px', color: 'var(--primary-800)' }}>
                                            {selectedItem.type === 'appointment' ? 'Appointment Details' : selectedItem.type === 'prescription' ? 'Medical Prescription' : 'Consultation Summary'}
                                        </h1>
                                        {selectedItem.type === 'appointment' && selectedItem.status && (
                                            <span className={`detail-status status-${String(selectedItem.status).toLowerCase()}`}>
                                                {selectedItem.status}
                                            </span>
                                        )}
                                    </div>
                                    <p style={{ fontSize: '14px', color: 'var(--neutral-500)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <ClockIcon />
                                        {formatHistoryDate(selectedItem.date)} at {formatHistoryTime(selectedItem.date)}
                                    </p>
                                </div>
                                {continueChatIdForSelection && (
                                    <div style={{ flexShrink: 0 }}>
                                        <Link
                                            href={`/chat?continueChat=${encodeURIComponent(continueChatIdForSelection)}`}
                                            className="btn btn-primary"
                                            style={{ display: "inline-block", whiteSpace: "nowrap" }}
                                        >
                                            Continue chat
                                        </Link>
                                    </div>
                                )}
                            </div>

                            <div className="detail-section">
                                <h3>Overview</h3>
                                <div className="detail-card">
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
                                        <div>
                                            <p className="form-label">{selectedItem.type === 'appointment' ? 'Doctor' : selectedItem.type === 'prescription' ? 'Prescribing Doctor' : 'Specialist Type'}</p>
                                            <p style={{ fontSize: '16px', fontWeight: '500' }}>
                                                {selectedItem.type === 'appointment' ? selectedItem.doctorName : selectedItem.type === 'prescription' ? selectedItem.doctorName : selectedItem.doctorType}
                                            </p>
                                        </div>
                                        {selectedItem.type === 'appointment' && (
                                            <div>
                                                <p className="form-label">Specialization</p>
                                                <p>{selectedItem.doctorType}</p>
                                            </div>
                                        )}
                                        {selectedItem.type === "appointment" && selectedItem.slot && (
                                            <div>
                                                <p className="form-label">Visit time</p>
                                                <p>{formatSlotForDisplay(selectedItem.slot)}</p>
                                            </div>
                                        )}
                                        {selectedItem.slot && selectedItem.type !== "appointment" && (
                                            <div>
                                                <p className="form-label">Time Slot</p>
                                                <p>{formatSlotForDisplay(selectedItem.slot)}</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Documents Section */}
                            {selectedItem.documents && selectedItem.documents.length > 0 && (
                                <div className="detail-section">
                                    <h3>Attached Documents</h3>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '12px' }}>
                                        {selectedItem.documents.map((doc, idx) => (
                                            <div key={idx} className="detail-card" style={{ padding: '12px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                <div style={{ padding: '8px', background: 'var(--primary-50)', borderRadius: '8px', color: 'var(--primary-600)' }}>
                                                    <FileIcon />
                                                </div>
                                                <div style={{ overflow: 'hidden' }}>
                                                    <p style={{ fontSize: '14px', fontWeight: '500', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {doc.name}
                                                    </p>
                                                    <p style={{ fontSize: '11px', color: 'var(--neutral-500)', textTransform: 'uppercase' }}>
                                                        {doc.type}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="detail-section">
                                <h3>Medical Context</h3>
                                <div className="detail-card">
                                    <p className="form-label">{selectedItem.type === 'prescription' ? 'Diagnosis' : 'Reported Symptoms'}</p>
                                    <p style={{ marginBottom: '16px' }}>{selectedItem.diagnosis || selectedItem.symptoms || 'None recorded'}</p>

                                    {selectedItem.type === 'prescription' && (
                                        <>
                                            <p className="form-label">Medicines / Dosage</p>
                                            <div style={{
                                                padding: '16px',
                                                background: 'var(--bg-tertiary)',
                                                borderRadius: '8px',
                                                border: '1px solid var(--border-light)',
                                                fontFamily: 'monospace',
                                                fontSize: '14px',
                                                whiteSpace: 'pre-wrap',
                                                marginBottom: '16px'
                                            }}>
                                                {selectedItem.medicines}
                                            </div>
                                        </>
                                    )}

                                    {(selectedItem.type === 'consultation' || selectedItem.type === 'prescription') && selectedItem.notes && (
                                        <>
                                            <p className="form-label">Doctor&apos;s Notes</p>
                                            <p style={{ fontStyle: 'italic', color: 'var(--neutral-600)' }}>{selectedItem.notes}</p>
                                        </>
                                    )}

                                    {selectedItem.type === 'consultation' && selectedItem.summary && (
                                        <>
                                            <p className="form-label">AI Analysis / Notes</p>
                                            <p>{selectedItem.summary}</p>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Chat Transcript Section */}
                            {selectedItem.type === 'consultation' && selectedItem.messages && selectedItem.messages.length > 0 && (
                                <div className="detail-section history-chat-section">
                                    <h3>Chat Transcript</h3>
                                    <div
                                        className="chat-messages history-chat-panel"
                                        style={{
                                            background: 'var(--bg-secondary)',
                                            border: '1px solid var(--border-light)',
                                            borderRadius: 'var(--radius-lg)',
                                        }}
                                    >
                                        {selectedItem.messages.map((msg, idx) => (
                                            <div key={idx} className={`chat-bubble-row ${msg.sender === 'user' ? 'align-right' : 'align-left'}`}>
                                                <div className={`chat-bubble ${msg.sender === 'user' ? 'chat-bubble-user' : 'chat-bubble-bot'}`}>
                                                    {msg.text}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {selectedItem.type === 'appointment' && selectedItem.status === 'Booked' && (
                                <div style={{ textAlign: 'right' }}>
                                    {appointmentCancelError && (
                                        <p
                                            className="text-sm text-red-700 mb-2"
                                            role="alert"
                                        >
                                            {appointmentCancelError}
                                        </p>
                                    )}
                                    <button
                                        type="button"
                                        className="btn btn-danger"
                                        disabled={appointmentCancelLoading}
                                        onClick={handleCancelAppointment}
                                    >
                                        {appointmentCancelLoading ? 'Cancelling…' : 'Cancel Appointment'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
