"use client";

import { useState, useEffect, useMemo } from "react";
import PatientSidebar from "@/components/PatientSidebar";
import { MenuIcon } from "@/components/Icons";
import { useRouter } from "next/navigation";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { resolveRecoveryPlanKey } from "@/lib/recoveryPlanResolve";
import { normalizeRecoveryVideos } from "@/lib/recoveryVideoUrl";
import defaultExerciseVideos from "@/data/recovery/defaultExerciseVideos.json";

function dedupeEmbedVideos(items) {
    const seen = new Set();
    return items.filter((v) => {
        if (seen.has(v.embedSrc)) return false;
        seen.add(v.embedSrc);
        return true;
    });
}

const cred = { credentials: "include" };

// Simple icon components
const CheckCircleIcon = () => (
    <svg className="w-6 h-6 text-teal-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

const AlertIcon = () => (
    <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
);

export default function RecoveryPage() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [activePlan, setActivePlan] = useState(null);
    const [currentDay, setCurrentDay] = useState(1);
    const [plans, setPlans] = useState({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (status === "loading") return;
        if (status === "unauthenticated") {
            router.push("/patient/register");
            setLoading(false);
            return;
        }
        if (!patient?.id) {
            setLoading(false);
            return;
        }

        const pid = patient.id;
        Promise.all([
            fetch("/api/recovery-plans", cred).then((res) => res.json()),
            fetch(`/api/patients?id=${encodeURIComponent(pid)}`, cred).then((res) => res.json()),
        ])
            .then(([plansData, patientData]) => {
                if (plansData?.error) {
                    setPlans({});
                    setActivePlan(null);
                    setLoading(false);
                    return;
                }
                setPlans(plansData || {});
                const surgeries = patientData?.medicalHistory?.surgeries;
                const key = resolveRecoveryPlanKey(surgeries, plansData);
                setActivePlan(key && plansData[key] ? plansData[key] : null);
                setLoading(false);
            })
            .catch((err) => {
                console.error("Failed to load plans", err);
                setLoading(false);
            });
    }, [router, status, patient?.id]);

    const currentTasks = useMemo(() => {
        if (!activePlan?.timeline?.length) return null;
        const entry = activePlan.timeline.slice().reverse().find((t) => t.day <= currentDay);
        return entry || activePlan.timeline[0];
    }, [activePlan, currentDay]);

    const exerciseVideos = useMemo(() => {
        const fromPlan = activePlan ? normalizeRecoveryVideos(activePlan.videos) : [];
        const fromDay = normalizeRecoveryVideos(currentTasks?.videos);
        const defaults = normalizeRecoveryVideos(defaultExerciseVideos);
        return dedupeEmbedVideos([...fromPlan, ...fromDay, ...defaults]);
    }, [activePlan, currentTasks]);

    const progressPercent = useMemo(() => {
        if (!activePlan?.duration_days) return 0;
        return Math.min(100, Math.max(0, (currentDay / activePlan.duration_days) * 100));
    }, [activePlan, currentDay]);

    const showInitialSpinner =
        status === "loading" || (status === "authenticated" && patient?.id && loading);

    if (showInitialSpinner) {
        return (
            <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900">
                <PatientSidebar
                    patient={patient}
                    activePage="recovery"
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                />
                <main className="relative flex flex-1 min-w-0 items-center justify-center p-8 pt-16 md:pt-8 transition-all duration-300">
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(true)}
                        className="md:hidden fixed top-4 left-4 z-50 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                        aria-label="Open menu"
                    >
                        <MenuIcon />
                    </button>
                    <div className="flex flex-col items-center gap-4">
                        <div className="h-12 w-12 animate-spin rounded-full border-4 border-teal-500 border-t-transparent" />
                        <p className="font-medium text-slate-500">Loading your recovery plan...</p>
                    </div>
                </main>
            </div>
        );
    }

    if (!activePlan) return (
        <div className="flex bg-slate-50 min-h-screen font-sans text-slate-900">
            <PatientSidebar patient={patient} activePage="recovery" sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
            <main className="flex-1 min-w-0 transition-all duration-300">
                {/* Mobile Header for No Plan State */}
                <div className="md:hidden p-4 flex items-center gap-4">
                    <button onClick={() => setSidebarOpen(true)} className="p-2 bg-white rounded-lg shadow-sm border border-slate-200">
                        <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
                    </button>
                    <span className="font-bold text-slate-800">medbot</span>
                </div>

                <div className="flex-1 p-8 flex items-center justify-center h-[80vh]">
                    <div className="text-center max-w-md">
                        <div className="bg-teal-100 p-4 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4 text-teal-600">
                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
                        </div>
                        <h2 className="text-xl font-bold text-slate-800 mb-2">No Active Recovery Plan</h2>
                        <p className="text-slate-500 mb-6">It looks like you don&apos;t have a post-surgical recovery plan assigned yet.</p>
                        <button onClick={() => router.push("/patient/surgery")} className="bg-teal-600 text-white px-6 py-2 rounded-xl font-semibold hover:bg-teal-700 transition-colors">
                            View surgery profile
                        </button>
                        <p className="text-sm text-slate-500 mt-4">
                            Recovery templates match procedures recorded in your profile (for example knee replacement or appendectomy). If nothing appears, ask your care team to update your surgical history.
                        </p>
                        {process.env.NODE_ENV === "development" && plans["total_knee_replacement"] && (
                            <div className="mt-8 pt-8 border-t border-slate-200">
                                <p className="text-xs text-slate-400 mb-2 uppercase font-bold tracking-wider">Developer only</p>
                                <button
                                    type="button"
                                    onClick={() => setActivePlan(plans["total_knee_replacement"])}
                                    className="text-xs text-teal-600 underline"
                                >
                                    Load demo plan (knee replacement)
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );

    return (
        <div className="flex bg-slate-50 min-h-screen font-sans text-slate-900">
            <PatientSidebar patient={patient} activePage="recovery" sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

            <main className="flex-1 min-w-0 p-8 lg:p-12 transition-all duration-300">
                {/* Mobile Menu Button */}
                <button
                    onClick={() => setSidebarOpen(true)}
                    className="md:hidden fixed top-4 left-4 z-50 p-2 bg-teal-600 text-white rounded-lg shadow-lg shadow-teal-600/20"
                >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
                </button>
                <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Recovery Journey</h1>
                        <p className="text-slate-500 mt-1 flex items-center gap-2">
                            <span className="font-semibold text-teal-600">{activePlan.title}</span>
                            <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
                            <span>Day {currentDay} of {activePlan.duration_days}</span>
                        </p>
                    </div>
                    <div className="hidden md:block">
                        <div className="bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-3">
                            <div className="relative w-10 h-10">
                                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                                    <path className="text-slate-100" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="4" />
                                    <path className="text-teal-500 transition-all duration-1000 ease-out" strokeDasharray={`${progressPercent}, 100`} d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="4" />
                                </svg>
                                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-slate-700">{Math.round(progressPercent)}%</span>
                            </div>
                            <div className="text-sm">
                                <p className="font-bold text-slate-700">On Track</p>
                                <p className="text-slate-400 text-xs">Keep it up!</p>
                            </div>
                        </div>
                    </div>
                </header>

                <div
                    role="note"
                    className="mb-8 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950"
                >
                    <strong className="font-semibold">Important:</strong> This timeline is general education only and does
                    not replace instructions from your surgeon or hospital. Confirm exercises, medications, and follow-up
                    dates with your care team. In an emergency, seek immediate in-person care.
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                    {/* LEFT COLUMN: Tasks & Warnings */}
                    <div className="lg:col-span-2 space-y-6">

                        {/* Daily Tasks Card */}
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="bg-gradient-to-r from-teal-50 to-white p-6 border-b border-slate-100">
                                <div className="flex items-center justify-between mb-1">
                                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                        <span className="bg-teal-600 text-white px-3 py-1 rounded-lg text-sm font-bold shadow-sm shadow-teal-200">Day {currentTasks?.day}</span>
                                        <span className="text-slate-700">{currentTasks?.title}</span>
                                    </h2>
                                </div>
                                <p className="text-slate-500 text-sm pl-1">Complete today&apos;s tasks to stay on track.</p>
                            </div>

                            <div className="p-2">
                                {currentTasks?.tasks.map((task, idx) => (
                                    <label key={idx} className="group flex items-start gap-4 p-4 rounded-xl hover:bg-slate-50 transition-all cursor-pointer m-2 border border-transparent hover:border-slate-200">
                                        <div className="relative flex items-center justify-center w-6 h-6 mt-0.5">
                                            <input type="checkbox" className="peer w-5 h-5 appearance-none border-2 border-slate-300 rounded icon-lg checked:bg-teal-500 checked:border-teal-500 transition-all cursor-pointer" />
                                            <svg className="absolute w-3.5 h-3.5 text-white pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
                                        </div>
                                        <div className="flex-1">
                                            <p className="font-medium text-slate-700 group-hover:text-teal-900 transition-colors">{task}</p>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        </div>

                        {exerciseVideos.length > 0 && (
                            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                                <div className="p-6 border-b border-slate-100">
                                    <h3 className="text-lg font-bold text-slate-800">Exercise videos</h3>
                                    <p className="text-slate-500 text-sm mt-1">
                                        Use only after your surgeon or therapist approves. Your hospital can supply
                                        patient-specific links (optional env overrides on the server for deployments).
                                    </p>
                                </div>
                                <div className="p-4 space-y-6">
                                    {exerciseVideos.map((v) => (
                                        <div key={v.embedSrc}>
                                            <p className="text-sm font-semibold text-slate-700 mb-2">{v.title}</p>
                                            <div className="relative w-full overflow-hidden rounded-xl bg-slate-900 aspect-video">
                                                <iframe
                                                    title={v.title}
                                                    src={v.embedSrc}
                                                    loading="lazy"
                                                    className="absolute inset-0 h-full w-full border-0"
                                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                                    allowFullScreen
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Red Warning Card */}
                        <div className="bg-white rounded-2xl shadow-sm border border-red-100 overflow-hidden relative">
                            <div className="absolute top-0 left-0 w-1.5 h-full bg-red-500"></div>
                            <div className="p-6">
                                <h3 className="text-red-700 font-bold flex items-center gap-2 mb-3 text-lg">
                                    <AlertIcon /> Warning Signs
                                </h3>
                                <p className="text-slate-600 text-sm mb-4">
                                    Please monitor yourself for these symptoms. If any occur, contact your doctor immediately.
                                </p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {activePlan.instructions.warning_signs.map((sign, idx) => (
                                        <div key={idx} className="flex items-center gap-2 text-red-600 bg-red-50 px-3 py-2 rounded-lg text-sm font-medium">
                                            <span className="w-1.5 h-1.5 bg-red-400 rounded-full"></span>
                                            {sign}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT COLUMN: Chat & Progress */}
                    <div className="space-y-6">
                        {/* Mobile Progress (Visible only on small screens) */}
                        <div className="md:hidden bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                            <h3 className="font-semibold text-slate-800 mb-4">Recovery Progress</h3>
                            <div className="w-full bg-slate-100 rounded-full h-2.5 mb-2 overflow-hidden">
                                <div
                                    className="bg-teal-500 h-2.5 rounded-full transition-all duration-1000"
                                    style={{ width: `${progressPercent}%` }}
                                ></div>
                            </div>
                            <div className="flex justify-between text-xs text-slate-400 font-medium">
                                <span>Day 1</span>
                                <span>{Math.round(progressPercent)}% Complete</span>
                                <span>Day {activePlan.duration_days}</span>
                            </div>
                        </div>

                        {/* Chat / Action Card */}
                        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden group">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-teal-50 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-110"></div>

                            <div className="relative z-10">
                                <div className="w-12 h-12 bg-teal-100 rounded-xl flex items-center justify-center text-teal-600 mb-4 shadow-sm">
                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" /></svg>
                                </div>
                                <h3 className="font-bold text-lg text-slate-800 mb-2">Dr. AI Assistant</h3>
                                <p className="text-slate-500 text-sm mb-6 leading-relaxed">
                                    I have your full <strong>{activePlan.title}</strong> plan. Ask me about safe movements, pain management, or diet.
                                </p>
                                <button
                                    onClick={() => router.push("/")}
                                    className="w-full bg-slate-900 text-white font-semibold py-3 rounded-xl hover:bg-slate-800 transition-all shadow-lg shadow-slate-200 active:scale-[0.98] flex items-center justify-center gap-2 group-hover:shadow-xl"
                                >
                                    <span>Start Chat</span>
                                    <svg className="w-4 h-4 text-slate-400 group-hover:text-white transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" /></svg>
                                </button>
                            </div>
                        </div>

                        {/* Demo Controls (Subtle) */}
                        <div className="p-6 border border-slate-200 rounded-2xl bg-white opacity-60 hover:opacity-100 transition-opacity">
                            <p className="text-[10px] text-slate-400 mb-3 uppercase font-bold tracking-widest text-center">Simulate Timeline</p>
                            <div className="flex gap-2 justify-center">
                                <button
                                    onClick={() => setCurrentDay(Math.max(1, currentDay - 1))}
                                    className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                                    title="Previous Day"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
                                </button>
                                <div className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono font-bold text-slate-600 min-w-[80px] text-center">
                                    Day {currentDay}
                                </div>
                                <button
                                    onClick={() => setCurrentDay(Math.min(activePlan.duration_days, currentDay + 1))}
                                    className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 transition-colors"
                                    title="Next Day"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
