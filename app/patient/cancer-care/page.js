"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
    RibbonIcon, StethoscopeIcon, ActivityIcon, CalendarIcon, FileTextIcon, UserIcon, PlusIcon,
} from "@/components/Icons";
import PatientPortalLayout from "@/components/PatientPortalLayout";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";

const cred = { credentials: "include" };

function phaseStatusStyle(status) {
    if (status === "completed") return "bg-emerald-100 text-emerald-800 border-emerald-200";
    if (status === "in_progress") return "bg-sky-100 text-sky-900 border-sky-200";
    return "bg-slate-100 text-slate-700 border-slate-200";
}

export default function CancerCarePage() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [carePlan, setCarePlan] = useState(null);
    const [loading, setLoading] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [showSymptomModal, setShowSymptomModal] = useState(false);

    // Symptom Form State
    const [symptomType, setSymptomType] = useState("");
    const [severity, setSeverity] = useState("Mild");
    const [notes, setNotes] = useState("");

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
        fetchCarePlan(patient.id);
    }, [router, status, patient?.id]);

    const fetchCarePlan = async (patientId) => {
        try {
            const res = await fetch(`/api/cancer-care?patientId=${patientId}`, cred);
            if (res.ok) {
                const data = await res.json();
                setCarePlan(data);
            }
        } catch (error) {
            console.error("Failed to fetch care plan:", error);
        } finally {
            setLoading(false);
        }
    };

    const acknowledgePhase = async (phaseId) => {
        if (!patient?.id || !phaseId) return;
        try {
            const res = await fetch("/api/cancer-care", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId: patient.id,
                    type: "phase_ack",
                    data: { phaseId },
                }),
            });
            if (res.ok) {
                const updated = await res.json();
                setCarePlan(updated);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleLogSymptom = async () => {
        if (!symptomType) return;

        try {
            const res = await fetch("/api/cancer-care", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId: patient.id,
                    type: "symptom",
                    data: { type: symptomType, severity, notes }
                })
            });

            if (res.ok) {
                const updatedPlan = await res.json();
                setCarePlan(updatedPlan);
                setShowSymptomModal(false);
                setSymptomType("");
                setSeverity("Mild");
                setNotes("");
            }
        } catch (error) {
            console.error("Failed to log symptom", error);
        }
    };

    if (loading) {
        return (
            <PatientPortalLayout
                patient={patient}
                activePage="cancer-care"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            >
                <main className="main-content flex flex-1 items-center justify-center bg-gray-50 p-6">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-500" aria-hidden />
                </main>
            </PatientPortalLayout>
        );
    }

    if (!carePlan) {
        return (
            <PatientPortalLayout
                patient={patient}
                activePage="cancer-care"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            >
                <main className="main-content flex flex-1 items-center justify-center p-6 pt-14 md:pt-6">
                    <div className="text-center p-8 bg-white rounded-2xl shadow-sm border border-gray-100 max-w-md w-full">
                        <RibbonIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                        <h2 className="text-xl font-bold text-gray-800 mb-2">No care plan on file</h2>
                        <p className="text-gray-500">There is no active cancer treatment coordination plan for your account yet. Your oncology team can add one when appropriate.</p>
                    </div>
                </main>
            </PatientPortalLayout>
        );
    }

    const sortedAppointments = [...(carePlan.nextAppointments || [])].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    const phases = carePlan.treatmentPhases || [];

    return (
        <PatientPortalLayout
            patient={patient}
            activePage="cancer-care"
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
        >
            <main className="main-content p-6 pt-14 md:pt-6">
                {/* Header */}
                <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
                            <span className="cursor-pointer hover:text-teal-600 transition-colors" onClick={() => router.push("/")}>Home</span>
                            <span>/</span>
                            <span>Cancer care coordination</span>
                        </div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-pink-50 text-pink-600 rounded-lg">
                                <RibbonIcon />
                            </div>
                            <h1 className="text-2xl font-bold text-gray-900">Treatment coordination</h1>
                        </div>
                        <p className="text-gray-500">Multidisciplinary plan, upcoming visits, and how your team stays aligned</p>
                    </div>
                    <div className="bg-white px-4 py-2 rounded-xl border border-gray-100 shadow-sm flex items-center gap-3">
                        <div className="text-right">
                            <p className="text-xs text-gray-400 font-medium uppercase">Current Status</p>
                            <p className="text-sm font-bold text-green-600">{carePlan.status}</p>
                        </div>
                        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Left Column: Diagnosis & Treatment */}
                    <div className="lg:col-span-2 space-y-6">

                        {/* Diagnosis Card */}
                        <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
                            <div className="relative z-10">
                                <h2 className="text-lg font-semibold opacity-90 mb-1">Diagnosis</h2>
                                <h3 className="text-3xl font-bold mb-4">{carePlan.diagnosis}</h3>
                                <div className="flex flex-wrap gap-4 text-sm">
                                    <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-lg">
                                        <span className="opacity-70 mr-2">Stage:</span>
                                        <span className="font-bold">{carePlan.stage}</span>
                                    </div>
                                    <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-lg">
                                        <span className="opacity-70 mr-2">Date:</span>
                                        <span className="font-bold">{new Date(carePlan.diagnosisDate).toLocaleDateString()}</span>
                                    </div>
                                    <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-lg">
                                        <span className="opacity-70 mr-2">Oncologist:</span>
                                        <span className="font-bold">{carePlan.oncologist}</span>
                                    </div>
                                </div>
                            </div>
                            {/* Decorative background circles */}
                            <div className="absolute top-0 right-0 -mt-10 -mr-10 w-40 h-40 bg-white/10 rounded-full blur-2xl"></div>
                            <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-40 h-40 bg-black/10 rounded-full blur-2xl"></div>
                        </div>

                        {carePlan.coordinationSummary && (
                            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/50 to-white p-6 shadow-sm">
                                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
                                    <CalendarIcon className="w-5 h-5 text-indigo-600" />
                                    How your care is coordinated
                                </h3>
                                <p className="text-sm text-gray-600 leading-relaxed">{carePlan.coordinationSummary}</p>
                            </div>
                        )}

                        {phases.length > 0 && (
                            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                                <h3 className="text-lg font-bold text-gray-800 mb-6 flex items-center gap-2">
                                    <ActivityIcon className="w-5 h-5 text-violet-600" />
                                    Treatment sequence
                                </h3>
                                <ol className="relative border-l-2 border-violet-100 ml-3 space-y-6 pl-8">
                                    {phases.map((phase) => (
                                        <li key={phase.id || phase.label} className="relative">
                                            <span className="absolute -left-[25px] top-1.5 flex h-3 w-3 rounded-full bg-violet-500 ring-4 ring-white" />
                                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                                                <div>
                                                    <p className="font-bold text-gray-900">{phase.label}</p>
                                                    <p className="text-sm text-gray-600 mt-1">{phase.detail}</p>
                                                </div>
                                                <div className="flex flex-col items-end gap-2 shrink-0">
                                                    <span className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${phaseStatusStyle(phase.status)}`}>
                                                        {phase.status === "in_progress"
                                                            ? "In progress"
                                                            : phase.status === "completed"
                                                              ? "Completed"
                                                              : "Planned"}
                                                    </span>
                                                    {phase.patientMarkedComplete ? (
                                                        <span className="text-[10px] font-bold text-emerald-600 uppercase">
                                                            You marked reviewed
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={() => acknowledgePhase(phase.id)}
                                                            className="text-[10px] font-bold uppercase text-violet-600 hover:text-violet-800 border border-violet-200 rounded-lg px-2 py-1"
                                                        >
                                                            Mark step reviewed
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        )}

                        {/* Treatment Cycles */}
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <ActivityIcon className="w-5 h-5 text-teal-500" />
                                Treatment Progress ({carePlan.treatmentType})
                            </h3>

                            <div className="mb-6">
                                <div className="flex justify-between text-sm mb-2">
                                    <span className="text-gray-600">Cycle {carePlan.cycles.current} of {carePlan.cycles.total}</span>
                                    <span className="text-teal-600 font-bold">{Math.round((carePlan.cycles.completed / carePlan.cycles.total) * 100)}% Complete</span>
                                </div>
                                <div className="w-full bg-gray-100 rounded-full h-3">
                                    <div
                                        className="bg-teal-500 h-3 rounded-full transition-all duration-1000"
                                        style={{ width: `${(carePlan.cycles.completed / carePlan.cycles.total) * 100}%` }}
                                    ></div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="p-4 bg-blue-50 rounded-xl border border-blue-100">
                                    <p className="text-xs text-blue-600 font-bold uppercase mb-1">Next Cycle Starts</p>
                                    <p className="text-lg font-bold text-gray-800">{new Date(carePlan.cycles.nextDate).toLocaleDateString()}</p>
                                    <p className="text-sm text-gray-500 mt-1">{carePlan.cycles.frequency}</p>
                                </div>
                                <div className="p-4 bg-purple-50 rounded-xl border border-purple-100">
                                    <p className="text-xs text-purple-600 font-bold uppercase mb-1">Treatment Type</p>
                                    <p className="text-lg font-bold text-gray-800">{carePlan.treatmentType}</p>
                                    <p className="text-sm text-gray-500 mt-1">Status: {carePlan.status}</p>
                                </div>
                            </div>
                        </div>

                        {sortedAppointments.length > 0 && (
                            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                                <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                    <CalendarIcon className="w-5 h-5 text-teal-600" />
                                    Upcoming coordinated visits
                                </h3>
                                <p className="text-sm text-gray-500 mb-4">
                                    Scheduled touchpoints across infusion, radiation, and labs—your team uses these to stay in sync.
                                </p>
                                <ul className="space-y-3">
                                    {sortedAppointments.map((appt, idx) => (
                                        <li
                                            key={`${appt.date}-${appt.type}-${idx}`}
                                            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50/80 p-4"
                                        >
                                            <div>
                                                <p className="font-bold text-gray-900">{appt.type}</p>
                                                <p className="text-sm text-gray-600">{appt.location}</p>
                                            </div>
                                            <time className="text-sm font-semibold text-teal-700 shrink-0" dateTime={appt.date}>
                                                {new Date(appt.date).toLocaleDateString(undefined, {
                                                    weekday: "short",
                                                    month: "short",
                                                    day: "numeric",
                                                    year: "numeric",
                                                })}
                                            </time>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {/* Symptom Tracker */}
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                    <StethoscopeIcon className="w-5 h-5 text-red-500" />
                                    Symptom Log
                                </h3>
                                <button
                                    onClick={() => setShowSymptomModal(true)}
                                    className="text-sm bg-gray-900 text-white px-3 py-1.5 rounded-lg hover:bg-gray-800 transition-colors flex items-center gap-1"
                                >
                                    <PlusIcon className="w-4 h-4" /> Log Symptom
                                </button>
                            </div>

                            <div className="space-y-3">
                                {carePlan.symptoms && carePlan.symptoms.length > 0 ? (
                                    carePlan.symptoms.map((symptom, idx) => (
                                        <div key={symptom.id || idx} className="flex items-start gap-4 p-3 hover:bg-gray-50 rounded-xl transition-colors border border-transparent hover:border-gray-100">
                                            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${symptom.severity === 'High' ? 'bg-red-100 text-red-600' :
                                                    symptom.severity === 'Moderate' ? 'bg-amber-100 text-amber-600' :
                                                        'bg-green-100 text-green-600'
                                                }`}>
                                                <ActivityIcon className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1">
                                                <div className="flex justify-between items-start">
                                                    <h4 className="font-bold text-gray-800">{symptom.type}</h4>
                                                    <span className="text-xs text-gray-400">{new Date(symptom.date).toLocaleDateString()}</span>
                                                </div>
                                                <p className="text-sm text-gray-600 mt-0.5">Severity: <span className="font-medium">{symptom.severity}</span></p>
                                                {symptom.notes && <p className="text-xs text-gray-500 mt-1 italic">&quot;{symptom.notes}&quot;</p>}
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-center text-gray-400 py-4">No symptoms logged yet.</p>
                                )}
                            </div>
                        </div>

                    </div>

                    {/* Right Column: Sidebar info */}
                    <div className="space-y-6">

                        {/* Care Team */}
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <UserIcon className="w-5 h-5 text-blue-500" />
                                Care Team
                            </h3>
                            <div className="space-y-4">
                                {(carePlan.careTeam || []).map((member, idx) => (
                                    <div key={idx} className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-gray-500 font-bold">
                                            {member.name.charAt(0)}
                                        </div>
                                        <div>
                                            <p className="font-bold text-sm text-gray-800">{member.name}</p>
                                            <p className="text-xs text-gray-500">{member.role}</p>
                                        </div>
                                        <a href={`tel:${member.contact}`} className="ml-auto text-blue-600 hover:text-blue-700 p-2 bg-blue-50 rounded-lg">
                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                                            </svg>
                                        </a>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Documents */}
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <FileTextIcon className="w-5 h-5 text-orange-500" />
                                Important Documents
                            </h3>
                            <div className="space-y-3">
                                {(carePlan.documents || []).map((doc, idx) => (
                                    <div key={idx} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer group">
                                        <div className="p-2 bg-white rounded-lg shadow-sm group-hover:scale-105 transition-transform">
                                            <FileTextIcon className="w-4 h-4 text-gray-400" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-gray-700 truncate">{doc.name}</p>
                                            <p className="text-xs text-gray-400">{new Date(doc.date).toLocaleDateString()}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                    </div>
                </div>

            </main>

            {/* Symptom Modal */}
            {showSymptomModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-xl max-w-md w-full max-h-[min(90dvh,720px)] overflow-y-auto p-6 animate-in zoom-in-95 my-auto">
                        <h3 className="text-xl font-bold text-gray-900 mb-4">Log New Symptom</h3>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Symptom Type</label>
                                <select
                                    value={symptomType}
                                    onChange={(e) => setSymptomType(e.target.value)}
                                    className="w-full p-2.5 rounded-xl border border-gray-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none"
                                >
                                    <option value="">Select Symptom...</option>
                                    <option value="Nausea">Nausea</option>
                                    <option value="Fatigue">Fatigue</option>
                                    <option value="Pain">Pain</option>
                                    <option value="Fever">Fever</option>
                                    <option value="Appetite Loss">Appetite Loss</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
                                <div className="flex gap-2">
                                    {['Mild', 'Moderate', 'High', 'Severe'].map((s) => (
                                        <button
                                            key={s}
                                            onClick={() => setSeverity(s)}
                                            className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors border ${severity === s
                                                    ? 'bg-teal-50 border-teal-500 text-teal-700'
                                                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                                                }`}
                                        >
                                            {s}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                                <textarea
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    rows={3}
                                    placeholder="Any details? e.g. Took medication..."
                                    className="w-full p-3 rounded-xl border border-gray-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none text-sm"
                                ></textarea>
                            </div>

                            <div className="flex gap-3 mt-6">
                                <button
                                    onClick={() => setShowSymptomModal(false)}
                                    className="flex-1 py-2.5 rounded-xl font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleLogSymptom}
                                    disabled={!symptomType}
                                    className="flex-1 py-2.5 rounded-xl font-semibold bg-teal-600 text-white hover:bg-teal-700 shadow-lg shadow-teal-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Save Log
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </PatientPortalLayout>
    );
}
