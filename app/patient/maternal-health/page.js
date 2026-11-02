"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
    BabyIcon, HeartPulseIcon, ActivityIcon, PlusIcon, AlertCircleIcon, CheckCircleIcon
} from "@/components/Icons";
import PatientPortalLayout from "@/components/PatientPortalLayout";
import EmergencyModal from "@/components/EmergencyModal";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { scorePostpartumTriage } from "@/lib/pathways/postpartumTriage";

const cred = { credentials: "include" };

export default function MaternalHealthPage() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [plan, setPlan] = useState(null);
    const [loading, setLoading] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [showEmergency, setShowEmergency] = useState(false);
    const [emergencySource, setEmergencySource] = useState("manual"); // 'manual' or 'triage'

    // Symptom Triage State
    const [selectedSymptoms, setSelectedSymptoms] = useState([]);
    const [triageResult, setTriageResult] = useState(null);
    const [structAnswers, setStructAnswers] = useState({
        heavyBleeding: false,
        fever: false,
        severeHeadache: false,
        breathless: false,
    });
    const [structResult, setStructResult] = useState(null);

    const RED_FLAGS = [
        "Heavy vaginal bleeding (soaking a pad in < 1 hour)",
        "Severe headache with vision changes",
        "Chest pain or difficulty breathing",
        "Fever > 100.4°F (38°C)",
        "Thoughts of harming yourself or baby",
        "Swelling in one leg (painful, red, warm)"
    ];

    const YELLOW_FLAGS = [
        "Worsening pain",
        "Bad smelling discharge",
        "Sadness lasting > 2 weeks",
        "Difficulty breastfeeding"
    ];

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
        fetchPlan(patient.id);
    }, [router, status, patient?.id]);

    const fetchPlan = async (patientId) => {
        try {
            const res = await fetch(`/api/maternal-care?patientId=${patientId}`, cred);
            if (res.ok) {
                const data = await res.json();
                setPlan(data);
            }
        } catch (error) {
            console.error("Failed to fetch plan:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSymptomToggle = (symptom) => {
        if (selectedSymptoms.includes(symptom)) {
            setSelectedSymptoms(selectedSymptoms.filter(s => s !== symptom));
        } else {
            setSelectedSymptoms([...selectedSymptoms, symptom]);
        }
        setTriageResult(null); // Reset result on change
    };

    const runTriage = () => {
        const hasRedFlag = selectedSymptoms.some(s => RED_FLAGS.includes(s));

        if (hasRedFlag) {
            setEmergencySource("triage");
            setShowEmergency(true);
            setTriageResult({ level: 'critical', message: "Emergency Symptoms Detected. Seek help immediately." });
            logAlert(selectedSymptoms.filter(s => RED_FLAGS.includes(s)));
        } else if (selectedSymptoms.length > 0) {
            setTriageResult({ level: 'warning', message: "Please contact your provider within 24 hours." });
        } else {
            setTriageResult({ level: 'normal', message: "No concerning symptoms selected." });
        }
    };

    const logAlert = async (symptoms) => {
        try {
            await fetch("/api/maternal-care", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId: patient.id,
                    type: "alert",
                    data: { symptoms, type: "Red Flag Triage" }
                })
            });
        } catch (e) { console.error("Failed to log alert", e); }
    };

    if (loading) {
        return (
            <PatientPortalLayout
                patient={patient}
                activePage="maternal-health"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            >
                <main className="main-content flex flex-1 items-center justify-center p-8 text-gray-500">
                    Loading…
                </main>
            </PatientPortalLayout>
        );
    }

    if (!plan) {
        return (
            <PatientPortalLayout
                patient={patient}
                activePage="maternal-health"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            >
                <main className="main-content p-8 text-center pt-14 md:pt-8">
                    <h2 className="text-xl font-bold">No Maternal Care Plan Found</h2>
                </main>
            </PatientPortalLayout>
        );
    }

    return (
        <PatientPortalLayout
            patient={patient}
            activePage="maternal-health"
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
        >
            <main className="main-content p-6 pt-14 md:pt-6">

                {/* Header */}
                <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
                                <BabyIcon />
                            </div>
                            <h1 className="text-2xl font-bold text-gray-900">Maternal Health</h1>
                        </div>
                        <p className="text-gray-500">
                            Postpartum Care • {plan.status} • Baby {plan.babyName}
                        </p>
                    </div>
                    <button
                        onClick={() => { setEmergencySource("manual"); setShowEmergency(true); }}
                        className="bg-red-50 text-red-600 px-4 py-2 rounded-xl font-bold border border-red-100 hover:bg-red-100 transition-colors flex items-center gap-2"
                    >
                        <AlertCircleIcon className="w-5 h-5" /> Emergency Help
                    </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                    {/* Triage Section (Critical Feature) */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                                <HeartPulseIcon className="w-5 h-5 text-pink-500" />
                                Symptom Check
                            </h3>
                            <p className="text-sm text-gray-600 mb-4">Select any symptoms you are experiencing right now:</p>

                            <div className="space-y-3 mb-6">
                                <p className="text-xs font-bold text-red-500 uppercase tracking-wide">Critical Signs (Red Flags)</p>
                                {RED_FLAGS.map((s) => (
                                    <label key={s} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${selectedSymptoms.includes(s) ? 'bg-red-50 border-red-200' : 'hover:bg-gray-50 border-gray-100'}`}>
                                        <input
                                            type="checkbox"
                                            checked={selectedSymptoms.includes(s)}
                                            onChange={() => handleSymptomToggle(s)}
                                            className="w-5 h-5 text-red-600 rounded focus:ring-red-500"
                                        />
                                        <span className={`font-medium ${selectedSymptoms.includes(s) ? 'text-red-700' : 'text-gray-700'}`}>{s}</span>
                                    </label>
                                ))}
                            </div>

                            <div className="space-y-3 mb-6">
                                <p className="text-xs font-bold text-amber-500 uppercase tracking-wide">Warning Signs (Yellow Flags)</p>
                                {YELLOW_FLAGS.map((s) => (
                                    <label key={s} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${selectedSymptoms.includes(s) ? 'bg-amber-50 border-amber-200' : 'hover:bg-gray-50 border-gray-100'}`}>
                                        <input
                                            type="checkbox"
                                            checked={selectedSymptoms.includes(s)}
                                            onChange={() => handleSymptomToggle(s)}
                                            className="w-5 h-5 text-amber-600 rounded focus:ring-amber-500"
                                        />
                                        <span className={`font-medium ${selectedSymptoms.includes(s) ? 'text-amber-800' : 'text-gray-700'}`}>{s}</span>
                                    </label>
                                ))}
                            </div>

                            <button
                                onClick={runTriage}
                                className="w-full py-4 bg-gray-900 hover:bg-gray-800 text-white font-bold rounded-xl transition-all shadow-lg shadow-gray-200"
                            >
                                Check Symptoms
                            </button>

                            {/* Result Display */}
                            {triageResult && (
                                <div className={`mt-6 p-4 rounded-xl border-l-4 ${triageResult.level === 'critical' ? 'bg-red-50 border-red-500 text-red-800' :
                                        triageResult.level === 'warning' ? 'bg-amber-50 border-amber-500 text-amber-800' :
                                            'bg-green-50 border-green-500 text-green-800'
                                    } animate-in fade-in slide-in-from-top-2`}>
                                    <div className="flex items-start gap-3">
                                        <AlertCircleIcon className="w-6 h-6 shrink-0" />
                                        <div>
                                            <p className="font-bold text-lg">{triageResult.message}</p>
                                            {triageResult.level === 'normal' && <p className="text-sm mt-1">Continue to monitor your recovery. Call your doctor if anything changes.</p>}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <h3 className="text-lg font-bold text-gray-800 mb-2">Structured postpartum check</h3>
                            <p className="text-sm text-gray-600 mb-4">
                                Short yes/no screen — complements the checklist above. Not a substitute for emergency care.
                            </p>
                            {[
                                ["heavyBleeding", "Heavy bleeding or clots"],
                                ["fever", "Fever or chills"],
                                ["severeHeadache", "Severe headache or vision changes"],
                                ["breathless", "Chest pain or trouble breathing"],
                            ].map(([key, label]) => (
                                <label key={key} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4"
                                        checked={!!structAnswers[key]}
                                        onChange={(e) =>
                                            setStructAnswers((prev) => ({ ...prev, [key]: e.target.checked }))
                                        }
                                    />
                                    <span className="text-sm text-gray-800">{label}</span>
                                </label>
                            ))}
                            <button
                                type="button"
                                className="mt-4 w-full py-3 rounded-xl bg-pink-600 text-white font-semibold hover:bg-pink-700"
                                onClick={() => {
                                    const out = scorePostpartumTriage(structAnswers);
                                    setStructResult(out);
                                    if (out.level === "emergency") {
                                        setEmergencySource("triage");
                                        setShowEmergency(true);
                                    }
                                }}
                            >
                                Evaluate structured responses
                            </button>
                            {structResult && (
                                <div
                                    className={`mt-4 p-3 rounded-xl text-sm ${
                                        structResult.level === "emergency"
                                            ? "bg-red-50 text-red-900 border border-red-100"
                                            : structResult.level === "urgent"
                                              ? "bg-amber-50 text-amber-900 border border-amber-100"
                                              : "bg-green-50 text-green-900 border border-green-100"
                                    }`}
                                >
                                    <strong className="capitalize">{structResult.level}</strong> (score {structResult.score}
                                    ):{" "}
                                    {structResult.level === "emergency"
                                        ? "Seek emergency care now."
                                        : structResult.level === "urgent"
                                          ? "Contact your clinician today."
                                          : "Continue routine monitoring."}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Sidebar / Info */}
                    <div className="space-y-6">
                        <div className="bg-purple-50 rounded-2xl border border-purple-100 p-6">
                            <h3 className="text-lg font-bold text-purple-900 mb-2">Recovery Tips</h3>
                            <ul className="space-y-3 text-sm text-purple-800">
                                <li className="flex gap-2">
                                    <CheckCircleIcon className="w-5 h-5 shrink-0" />
                                    <span>Rest when baby sleeps.</span>
                                </li>
                                <li className="flex gap-2">
                                    <CheckCircleIcon className="w-5 h-5 shrink-0" />
                                    <span>Stay hydrated (especially if breastfeeding).</span>
                                </li>
                                <li className="flex gap-2">
                                    <CheckCircleIcon className="w-5 h-5 shrink-0" />
                                    <span>Don&apos;t lift anything heavier than your baby.</span>
                                </li>
                            </ul>
                        </div>

                        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                            <h3 className="text-lg font-bold text-gray-800 mb-4">Mental Health</h3>
                            <p className="text-sm text-gray-600 mb-4">
                                It&apos;s normal to feel emotional (&quot;Baby Blues&quot;) for 2 weeks. If you feel sad, anxious, or overwhelmed for longer, please tell us.
                            </p>
                            <div className="p-3 bg-blue-50 rounded-xl text-blue-800 text-sm font-medium text-center">
                                EPDS Score: {plan.epdsScore} (Normal)
                            </div>
                        </div>

                    </div>
                </div>

            </main>

            <EmergencyModal
                isOpen={showEmergency}
                onClose={() => setShowEmergency(false)}
                triggerSource={emergencySource}
            />

        </PatientPortalLayout>
    );
}
