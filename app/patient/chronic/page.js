"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import PatientSidebar from "@/components/PatientSidebar";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import {
    MenuIcon,
    MonitorIcon,
    ArrowLeftIcon,
    HeartPulseIcon,
    BrainIcon,
    CalendarIcon,
    PillIcon,
    ChevronRightIcon,
} from "@/components/Icons";
import { CHRONIC_CARE_PLANS, profileLabelToChronicPlanKey } from "@/lib/chronicCare";

const cred = { credentials: "include" };

function formatVisitWhen(slot) {
    if (!slot) return "";
    const d = new Date(slot);
    if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
    }
    return String(slot);
}

function vitalDisplayName(type) {
    const map = {
        glucose: "Blood sugar",
        blood_pressure: "Blood pressure",
        heart_rate: "Heart rate",
        weight: "Weight",
    };
    return map[type] || String(type || "").replace(/_/g, " ");
}

function screeningDisplayName(apiType) {
    const t = String(apiType || "").toUpperCase().replace(/-/g, "");
    if (t === "PHQ9" || t.includes("PHQ")) return "Mood & depression check-in";
    if (t === "GAD7" || t.includes("GAD")) return "Stress & anxiety check-in";
    return "Wellness check-in";
}

function specialistPlainLanguage(slug) {
    const map = {
        endocrinologist: "an endocrinologist (often helpful for diabetes)",
        cardiologist: "a heart specialist (cardiologist)",
        pulmonologist: "a lung specialist (pulmonologist)",
    };
    return map[slug] || `a ${slug?.replace(/_/g, " ") || "specialist"}`;
}

export default function ChronicCareDashboard() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [chronicConditions, setChronicConditions] = useState([]);
    const [loadingProfile, setLoadingProfile] = useState(true);
    const [overview, setOverview] = useState(null);
    const [overviewLoading, setOverviewLoading] = useState(true);

    useEffect(() => {
        if (status !== "authenticated" || !patient?.id) {
            setLoadingProfile(false);
            return;
        }
        let cancelled = false;
        fetch(`/api/patients?id=${encodeURIComponent(patient.id)}`, cred)
            .then((res) => res.json())
            .then((data) => {
                if (cancelled || !data || data.error) return;
                const list = data.medicalHistory?.chronicConditions;
                setChronicConditions(Array.isArray(list) ? list : []);
            })
            .catch(() => {
                if (!cancelled) setChronicConditions([]);
            })
            .finally(() => {
                if (!cancelled) setLoadingProfile(false);
            });
        return () => {
            cancelled = true;
        };
    }, [status, patient?.id]);

    useEffect(() => {
        if (status !== "authenticated" || !patient?.id) {
            setOverviewLoading(false);
            return;
        }
        let cancelled = false;
        fetch("/api/patient/chronic-overview", cred)
            .then((res) => res.json())
            .then((data) => {
                if (cancelled || !data || data.error) return;
                setOverview(data);
            })
            .catch(() => {
                if (!cancelled) setOverview(null);
            })
            .finally(() => {
                if (!cancelled) setOverviewLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [status, patient?.id]);

    if (status === "loading") {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <p className="text-slate-600">Loading…</p>
            </div>
        );
    }
    if (status === "unauthenticated" || !patient?.id) {
        router.replace("/patient/register");
        return null;
    }

    const sidebarPatient = {
        id: patient.id,
        name: patient.name || patient.email || "Patient",
        email: patient.email,
        mobile: patient.mobile,
    };

    const planCards = [];
    const seenKeys = new Set();
    for (const label of chronicConditions) {
        const key = profileLabelToChronicPlanKey(label);
        if (!key || seenKeys.has(key)) continue;
        seenKeys.add(key);
        const plan = CHRONIC_CARE_PLANS[key];
        if (!plan) continue;
        planCards.push({ key, label, plan });
    }

    return (
        <div className="flex min-h-screen w-full bg-slate-50 text-slate-900">
            <PatientSidebar
                patient={sidebarPatient}
                activePage="chronic"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            />
            <main className="flex flex-1 flex-col min-h-0 py-6 px-4 sm:px-8">
                <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    className="md:hidden fixed top-4 left-4 z-110 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                    aria-label="Open menu"
                >
                    <MenuIcon />
                </button>
                <div className="max-w-3xl mx-auto w-full pt-12 md:pt-0">
                    <button
                        type="button"
                        onClick={() => router.push("/")}
                        className="group mb-6 inline-flex items-center gap-2 rounded-lg px-1 py-1 text-sm font-medium text-teal-800 transition hover:bg-teal-50"
                    >
                        <ArrowLeftIcon />
                        Back to home
                    </button>
                    <header className="mb-8">
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Ongoing care</h1>
                        <p className="mt-2 max-w-2xl text-slate-600">
                            See what you&apos;ve logged, what&apos;s coming up, and everyday steps that usually go with
                            long-term conditions—always alongside your own clinician&apos;s plan.
                        </p>
                    </header>

                    {overviewLoading && (
                        <div
                            className="mb-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm"
                            aria-hidden="true"
                        >
                            <div className="h-5 w-40 animate-pulse rounded bg-slate-200" />
                            <div className="mt-4 grid gap-4 sm:grid-cols-3">
                                <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
                                <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
                                <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
                            </div>
                        </div>
                    )}

                    {!overviewLoading && overview && (
                        <section className="mb-8 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm ring-1 ring-slate-900/5">
                            <div className="border-b border-slate-100 bg-linear-to-r from-teal-50/80 to-white px-5 py-4 sm:px-6">
                                <h2 className="text-lg font-semibold text-slate-900">At a glance</h2>
                                <p className="mt-0.5 text-sm text-slate-600">Recent activity from your account</p>
                            </div>
                            <div className="p-5 sm:p-6">
                                {(overview.openCareAlerts?.length > 0 || overview.vitals?.alerts?.length > 0) && (
                                    <div className="mb-5 rounded-xl border border-amber-200/90 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                                        <p className="font-semibold text-amber-950/90">Please review</p>
                                        <ul className="mt-2 list-disc space-y-1 pl-4 marker:text-amber-700">
                                            {(overview.openCareAlerts || []).map((a) => (
                                                <li key={a.id}>{a.message}</li>
                                            ))}
                                            {(overview.vitals?.alerts || []).map((a, i) => (
                                                <li key={`v-${i}`}>{a.message}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                                        <div className="mb-3 flex items-center gap-2 text-slate-800">
                                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm ring-1 ring-slate-200/80">
                                                <HeartPulseIcon />
                                            </span>
                                            <h3 className="text-sm font-semibold">Vitals</h3>
                                        </div>
                                        {Object.keys(overview.vitals?.latestByType || {}).length === 0 ? (
                                            <div className="text-sm">
                                                <p className="text-slate-600">No readings yet.</p>
                                                <p className="mt-2 text-slate-500">
                                                    Log blood sugar, pressure, or weight and they&apos;ll appear here.
                                                </p>
                                                <button
                                                    type="button"
                                                    className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-teal-800 hover:underline"
                                                    onClick={() => router.push("/patient/monitor")}
                                                >
                                                    Go to Health Monitor
                                                    <ChevronRightIcon />
                                                </button>
                                            </div>
                                        ) : (
                                            <ul className="space-y-2 text-sm text-slate-700">
                                                {Object.values(overview.vitals.latestByType).map((v) => (
                                                    <li key={v.type} className="flex flex-wrap items-baseline gap-x-2">
                                                        <span className="font-medium text-slate-800">
                                                            {vitalDisplayName(v.type)}
                                                        </span>
                                                        <span>
                                                            {v.value}
                                                            {v.unit ? ` ${v.unit}` : ""}
                                                        </span>
                                                        {v.label ? (
                                                            <span className="text-slate-500">· {v.label}</span>
                                                        ) : null}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                                        <div className="mb-3 flex items-center gap-2 text-slate-800">
                                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm ring-1 ring-slate-200/80">
                                                <BrainIcon />
                                            </span>
                                            <h3 className="text-sm font-semibold">Mood &amp; stress</h3>
                                        </div>
                                        {(overview.mentalHealthRecent || []).length === 0 ? (
                                            <div className="text-sm">
                                                <p className="text-slate-600">No check-ins on file yet.</p>
                                                <p className="mt-2 text-slate-500">
                                                    Short questionnaires help you notice patterns over time—not a
                                                    diagnosis on their own.
                                                </p>
                                                <button
                                                    type="button"
                                                    className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-teal-800 hover:underline"
                                                    onClick={() => router.push("/patient/mental-health")}
                                                >
                                                    Take a check-in
                                                    <ChevronRightIcon />
                                                </button>
                                            </div>
                                        ) : (
                                            <ul className="space-y-2 text-sm text-slate-700">
                                                {overview.mentalHealthRecent.map((m) => (
                                                    <li key={m.id}>
                                                        <span className="font-medium text-slate-800">
                                                            {screeningDisplayName(m.type)}
                                                        </span>
                                                        <span className="text-slate-600">
                                                            {m.level ? ` · ${m.level}` : ""}
                                                            {m.score != null ? (
                                                                <span className="text-slate-500"> (total {m.score})</span>
                                                            ) : null}
                                                        </span>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                </div>
                                {(overview.appointmentsRecent || []).length > 0 && (
                                    <div className="mt-5 border-t border-slate-100 pt-5">
                                        <div className="mb-3 flex items-center gap-2 text-slate-800">
                                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-teal-700 shadow-sm ring-1 ring-slate-200/80">
                                                <CalendarIcon />
                                            </span>
                                            <h3 className="text-sm font-semibold">Visits</h3>
                                        </div>
                                        <ul className="space-y-2 text-sm text-slate-700">
                                            {overview.appointmentsRecent.map((a) => (
                                                <li
                                                    key={a.id}
                                                    className="flex flex-col gap-0.5 rounded-lg bg-slate-50/80 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                                                >
                                                    <span className="font-medium text-slate-800">
                                                        {a.doctorName || "Appointment"}
                                                    </span>
                                                    <span className="text-slate-600">{formatVisitWhen(a.slot)}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    <p className="mb-8 text-slate-600">
                        Tips below match the health topics on your{" "}
                        <button
                            type="button"
                            className="font-medium text-teal-800 underline decoration-teal-300/80 underline-offset-2 hover:decoration-teal-600"
                            onClick={() => router.push("/patient/profile")}
                        >
                            profile
                        </button>
                        . Keeping that list current helps medbot give you relevant suggestions.
                    </p>

                    {loadingProfile ? (
                        <p className="mb-8 text-sm text-slate-500">Loading your profile…</p>
                    ) : chronicConditions.length === 0 ? (
                        <div
                            className="mb-8 rounded-2xl border border-teal-100 bg-teal-50/50 px-5 py-4 text-sm text-slate-800"
                            role="status"
                        >
                            <p className="font-medium text-slate-900">Add your conditions when you&apos;re ready</p>
                            <p className="mt-2 text-slate-700">
                                If you live with something long-term—like diabetes, high blood pressure, or
                                asthma—add it under{" "}
                                <strong className="font-semibold">My profile</strong> so we can show tailored tips
                                here. You can also chat from home for general guidance anytime.
                            </p>
                        </div>
                    ) : planCards.length === 0 ? (
                        <div className="mb-8 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-700 shadow-sm">
                            <p className="font-medium text-slate-900">We&apos;re still building guides for every topic</p>
                            <p className="mt-2">
                                Your profile mentions:{" "}
                                <span className="font-medium text-slate-800">{chronicConditions.join(", ")}</span>.
                                Your clinician&apos;s plan is what counts for treatment. Meanwhile you can track vitals
                                in Health Monitor and use chat for general education—not urgent care.
                            </p>
                        </div>
                    ) : (
                        <ul className="mb-10 space-y-6">
                            {planCards.map(({ key, label, plan }) => (
                                <li
                                    key={key}
                                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-900/5"
                                >
                                    <div className="border-b border-slate-100 bg-slate-50/80 px-6 py-3">
                                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                                            From your profile
                                        </p>
                                        <p className="text-sm font-medium text-slate-700">{label}</p>
                                    </div>
                                    <div className="p-6">
                                        <h2 className="text-lg font-semibold text-slate-900">{plan.title}</h2>
                                        <div className="mt-4 grid gap-5 text-sm sm:grid-cols-3">
                                            <div>
                                                <h3 className="mb-2 font-medium text-slate-800">Typical goals</h3>
                                                <ul className="list-disc space-y-1.5 pl-4 text-slate-600 marker:text-teal-600">
                                                    {plan.goals.map((g, i) => (
                                                        <li key={`g-${i}`}>{g}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                            <div>
                                                <h3 className="mb-2 font-medium text-slate-800">Daily habits</h3>
                                                <ul className="list-disc space-y-1.5 pl-4 text-slate-600 marker:text-teal-600">
                                                    {plan.lifestyle.map((x, i) => (
                                                        <li key={`l-${i}`}>{x}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                            <div>
                                                <h3 className="mb-2 font-medium text-slate-800">What to track</h3>
                                                <ul className="list-disc space-y-1.5 pl-4 text-slate-600 marker:text-teal-600">
                                                    {plan.monitoring.map((m, i) => (
                                                        <li key={`m-${i}`}>{m}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        </div>
                                        <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
                                            If you book visits, you may be referred to{" "}
                                            {specialistPlainLanguage(plan.specialist)}. This page is for learning and
                                            self-tracking only—it does not replace your doctor or emergency services.
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}

                    <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Quick actions</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <button
                            type="button"
                            onClick={() => router.push("/patient/monitor")}
                            className="group flex w-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm ring-slate-900/5 transition hover:border-teal-200 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                        >
                            <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100 transition group-hover:bg-teal-100">
                                <MonitorIcon />
                            </span>
                            <span className="text-lg font-semibold text-slate-900">Health Monitor</span>
                            <span className="mt-1 flex-1 text-sm text-slate-600">
                                Record blood sugar, blood pressure, weight, and see trends over time.
                            </span>
                            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-800">
                                Open monitor
                                <span className="transition group-hover:translate-x-0.5">
                                    <ChevronRightIcon />
                                </span>
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push("/patient/medications")}
                            className="group flex w-full flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm ring-slate-900/5 transition hover:border-teal-200 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                        >
                            <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-100 transition group-hover:bg-teal-100">
                                <PillIcon />
                            </span>
                            <span className="text-lg font-semibold text-slate-900">Medicines</span>
                            <span className="mt-1 flex-1 text-sm text-slate-600">
                                See your list and questions to ask your care team at the next visit.
                            </span>
                            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-800">
                                View medications
                                <span className="transition group-hover:translate-x-0.5">
                                    <ChevronRightIcon />
                                </span>
                            </span>
                        </button>
                    </div>
                </div>
            </main>
        </div>
    );
}
