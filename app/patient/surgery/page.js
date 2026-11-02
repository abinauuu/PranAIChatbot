"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

// --- Icons ---
import {
    HospitalIcon, MenuIcon, ActivityIcon, CalendarIcon,
    FileTextIcon, AlertCircleIcon, CheckCircleIcon,
    ClockIcon, ChevronRightIcon, PrinterIcon, ShieldIcon,
    StethoscopeIcon, InfoIcon
} from "@/components/Icons";
import PatientSidebar from "@/components/PatientSidebar";
import EmergencyModal from "@/components/EmergencyModal";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { ESCALATION_UI_LINES } from "@/lib/escalation/playbooks";

const STANDARD_PREOP_STEPS = [
    {
        id: "id_insurance",
        title: "ID, insurance, and paperwork",
        description: "Bring a photo ID, insurance card, and any forms your surgeon’s office sent. Arrive at the time you were given—not only the procedure time.",
    },
    {
        id: "driver_escort",
        title: "Driver or escort",
        description: "You will need a trusted adult to take you home after anesthesia or sedation. Plan ahead; rideshare alone may not be accepted.",
    },
    {
        id: "fasting_meds",
        title: "Fasting and medications",
        description: "Follow the exact NPO (nothing by mouth) instructions from your team. Do not stop or change prescription medicines unless your doctor told you to.",
    },
    {
        id: "hygiene_attire",
        title: "Hygiene, jewelry, and nails",
        description: "Shower if instructed, remove jewelry and contacts when asked, and avoid lotions or perfumes if your facility requested it.",
    },
    {
        id: "what_to_bring",
        title: "What to bring (and leave home)",
        description: "Comfortable loose clothing, a case for dentures or glasses if applicable, and only essential valuables. Leave large bags at home when possible.",
    },
    {
        id: "questions",
        title: "Questions and consent",
        description: "Write down questions for your nurse or anesthesiologist. You should understand the plan and have a chance to sign consent before sedation.",
    },
];

function matchesSurgeryInstruction(inst, activeSurgeryId) {
    if (inst.surgeryId == null || inst.surgeryId === undefined || inst.surgeryId === "") return true;
    if (activeSurgeryId == null) return false;
    return inst.surgeryId === activeSurgeryId;
}

function isPreOpDoctorInstruction(inst) {
    if (inst.type === "pre-op") return true;
    const c = inst.content || "";
    return /\b(pre-op|preoperative|before (your |the )?(procedure|surgery)|fasting|npo|nothing to eat)\b/i.test(c);
}

export default function PatientSurgeryPage() {
    const router = useRouter();
    const { data: session, status: sessionStatus } = useSession();
    const [activeTab, setActiveTab] = useState("surgeries"); // 'surgeries' | 'preop' | 'postop'
    const [loading, setLoading] = useState(true);
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [patient, setPatient] = useState(null);
    const [instructions, setInstructions] = useState([]);
    const [followups, setFollowups] = useState([]);
    const [complications, setComplications] = useState([]);
    const [activeSurgeryId, setActiveSurgeryId] = useState(null);

    // Complication reporting state
    const [showComplicationModal, setShowComplicationModal] = useState(false);
    const [complicationDescription, setComplicationDescription] = useState("");
    const [complicationPain, setComplicationPain] = useState("");
    const [complicationFever, setComplicationFever] = useState("");
    const [submittingComplication, setSubmittingComplication] = useState(false);
    const [showEmergencyModal, setShowEmergencyModal] = useState(false);
    const [standardPreopDone, setStandardPreopDone] = useState(() => new Set());

    useEffect(() => {
        if (!patient?.id) return;
        try {
            const raw = sessionStorage.getItem(`preopStandard_${patient.id}`);
            if (raw) {
                const ids = JSON.parse(raw);
                if (Array.isArray(ids)) setStandardPreopDone(new Set(ids));
            }
        } catch {
            /* ignore */
        }
    }, [patient?.id]);

    const toggleStandardPreop = (stepId) => {
        if (!patient?.id) return;
        setStandardPreopDone((prev) => {
            const next = new Set(prev);
            if (next.has(stepId)) next.delete(stepId);
            else next.add(stepId);
            try {
                sessionStorage.setItem(`preopStandard_${patient.id}`, JSON.stringify([...next]));
            } catch {
                /* ignore */
            }
            return next;
        });
    };

    useEffect(() => {
        if (sessionStatus === "loading") return;
        const pid = session?.user?.id;
        if (!pid) {
            router.push("/patient/register");
            return;
        }

        let cancelled = false;
        setLoading(true);

        const cred = { credentials: "include" };
        const asList = (data) => (Array.isArray(data) ? data : []);

        const finishPatientGate = () => {
            if (!cancelled) setLoading(false);
        };

        const patientReq = fetch(`/api/patients?id=${pid}`, cred)
            .then((res) => res.json())
            .then((patientData) => {
                if (cancelled || !patientData || patientData.error) return;
                setPatient(patientData);
                if (patientData.medicalHistory?.surgeries?.length > 0) {
                    const s0 = patientData.medicalHistory.surgeries[0];
                    setActiveSurgeryId(typeof s0 === "object" && s0?.id != null ? s0.id : null);
                }
            })
            .catch((e) => console.error("Failed to fetch patient:", e))
            .finally(finishPatientGate);

        const instReq = fetch(`/api/instructions?patientId=${pid}`, cred)
            .then((res) => res.json())
            .then((d) => {
                if (!cancelled) setInstructions(asList(d));
            })
            .catch((e) => console.error("Failed to fetch instructions:", e));

        const followReq = fetch(`/api/followups?patientId=${pid}`, cred)
            .then((res) => res.json())
            .then((d) => {
                if (!cancelled) setFollowups(asList(d));
            })
            .catch((e) => console.error("Failed to fetch followups:", e));

        const compReq = fetch(`/api/complications?patientId=${pid}`, cred)
            .then((res) => res.json())
            .then((d) => {
                if (!cancelled) setComplications(asList(d));
            })
            .catch((e) => console.error("Failed to fetch complications:", e));

        void Promise.all([patientReq, instReq, followReq, compReq]);

        return () => {
            cancelled = true;
        };
    }, [router, sessionStatus, session?.user?.id]);

    const toggleTask = async (task) => {
        const newStatus = task.status === 'completed' ? 'pending' : 'completed';
        setFollowups(prev => prev.map(f => f.id === task.id ? { ...f, status: newStatus } : f));

        try {
            await fetch('/api/followups', {
                method: 'PATCH',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: task.id, status: newStatus })
            });
        } catch (e) {
            console.error("Error updating task", e);
        }
    };

    const toggleInstruction = async (inst) => {
        const newStatus = !inst.acknowledged;
        setInstructions(prev => prev.map(i => i.id === inst.id ? { ...i, acknowledged: newStatus, acknowledgedAt: newStatus ? new Date() : null } : i));

        try {
            await fetch('/api/instructions', {
                method: 'PATCH',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: inst.id, acknowledged: newStatus })
            });
        } catch (e) {
            console.error("Error updating instruction", e);
        }
    };

    const handleComplicationSubmit = async (e) => {
        e.preventDefault();
        if (!complicationDescription.trim()) return;

        setSubmittingComplication(true);
        try {
            const res = await fetch('/api/complications', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    patientId: patient?.id || session?.user?.id,
                    surgeryId: activeSurgeryId,
                    description: complicationDescription,
                    painLevel: complicationPain === "" ? undefined : complicationPain,
                    feverC: complicationFever === "" ? undefined : complicationFever,
                })
            });

            if (res.ok) {
                const newComp = await res.json();
                setComplications(prev => [...prev, newComp]);
                setComplicationDescription("");
                setComplicationPain("");
                setComplicationFever("");
                setShowComplicationModal(false);
                if (newComp.escalate) setShowEmergencyModal(true);
            }
        } catch (error) {
            console.error("Error reporting complication:", error);
        } finally {
            setSubmittingComplication(false);
        }
    };

    if (sessionStatus === "loading") {
        return (
            <div className="flex bg-slate-50 min-h-screen items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600" aria-hidden />
            </div>
        );
    }

    const sidebarPatient =
        patient ||
        (session?.user?.id
            ? {
                  id: session.user.id,
                  name: session.user.name || session.user.email || "Patient",
              }
            : null);

    const preOpDoctorInstructions = instructions.filter(
        (i) => matchesSurgeryInstruction(i, activeSurgeryId) && isPreOpDoctorInstruction(i)
    );
    const postOpDoctorInstructions = instructions.filter(
        (i) => matchesSurgeryInstruction(i, activeSurgeryId) && !isPreOpDoctorInstruction(i)
    );

    return (
        <div className="flex min-h-screen bg-slate-50 font-sans text-slate-900">
            <PatientSidebar
                patient={sidebarPatient}
                activePage="surgery"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            />

            <main className="flex min-h-screen min-w-0 flex-1 flex-col px-3 py-4 transition-all duration-300 sm:px-4 sm:py-5 lg:px-6 lg:py-6">
                {/* Mobile Menu Button */}
                <button
                    onClick={() => setSidebarOpen(true)}
                    className="md:hidden fixed top-4 left-4 z-50 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                >
                    <MenuIcon />
                </button>

                <div className="flex w-full max-w-none flex-1 flex-col">
                    {loading ? (
                        <div
                            className="flex flex-1 flex-col items-center justify-center gap-4 py-16"
                            aria-busy="true"
                            aria-label="Loading surgery centre"
                        >
                            <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-teal-600" />
                            <p className="text-sm text-slate-500">Loading your profile…</p>
                        </div>
                    ) : (
                        <>
                    {/* Header */}
                    <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                        <div>
                            <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                                <span className="cursor-pointer hover:text-teal-600 transition-colors" onClick={() => router.push('/')}>Home</span>
                                <span>/</span>
                                <span>Surgery Centre</span>
                            </div>
                            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Surgery Centre</h1>
                            <p className="text-slate-500 mt-1">Manage your surgical history and recovery journey.</p>
                        </div>
                    </header>

                    {/* Surgery Selector Tabs */}
                    {patient?.medicalHistory?.surgeries?.length > 0 && (
                        <div className="mb-8 flex flex-wrap gap-3">
                            {patient.medicalHistory.surgeries.map(surg => (
                                <button
                                    key={surg.id}
                                    onClick={() => setActiveSurgeryId(surg.id)}
                                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${activeSurgeryId === surg.id ? 'bg-teal-600 text-white shadow-md shadow-teal-500/20' : 'bg-white text-slate-600 border border-slate-200 hover:border-teal-300'}`}
                                >
                                    <HospitalIcon />
                                    {surg.name}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Main Navigation Tabs */}
                    <div className="flex min-h-[min(70vh,640px)] w-full flex-1 flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm lg:min-h-[600px]">
                        <div className="border-b border-slate-100 px-4 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8">
                            <div className="flex gap-8 overflow-x-auto no-scrollbar">
                                <button
                                    className={`pb-5 px-3 font-bold text-sm transition-all relative whitespace-nowrap flex items-center gap-3 ${activeTab === 'surgeries' ? 'text-teal-600' : 'text-slate-500 hover:text-slate-700'}`}
                                    onClick={() => setActiveTab('surgeries')}
                                >
                                    <ActivityIcon /> Procedural History
                                    {activeTab === 'surgeries' && <span className="absolute bottom-0 left-0 w-full h-1 bg-teal-600 rounded-t-full"></span>}
                                </button>
                                <button
                                    className={`pb-5 px-3 font-bold text-sm transition-all relative whitespace-nowrap flex items-center gap-3 ${activeTab === 'preop' ? 'text-teal-600' : 'text-slate-500 hover:text-slate-700'}`}
                                    onClick={() => setActiveTab('preop')}
                                >
                                    <FileTextIcon /> Pre-Op Guide
                                    {activeTab === 'preop' && <span className="absolute bottom-0 left-0 w-full h-1 bg-teal-600 rounded-t-full"></span>}
                                </button>
                                <button
                                    className={`pb-5 px-3 font-bold text-sm transition-all relative whitespace-nowrap flex items-center gap-3 ${activeTab === 'postop' ? 'text-teal-600' : 'text-slate-500 hover:text-slate-700'}`}
                                    onClick={() => setActiveTab('postop')}
                                >
                                    <ClockIcon /> Post-Op Recovery
                                    {activeTab === 'postop' && <span className="absolute bottom-0 left-0 w-full h-1 bg-teal-600 rounded-t-full"></span>}
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 bg-slate-50/50 p-4 sm:p-6 lg:p-8 xl:p-10">

                            {/* 1. MY SURGERIES (Enhanced History) */}
                            {activeTab === 'surgeries' && (
                                <div className="flex h-full w-full flex-col">
                                    <h3 className="text-xl font-bold text-slate-800 mb-8 flex items-center gap-3">
                                        <HospitalIcon /> Surgical Profile
                                    </h3>

                                    <div className="space-y-10 flex-1">
                                        {patient?.medicalHistory?.surgeries && patient.medicalHistory.surgeries.length > 0 ? (
                                            patient.medicalHistory.surgeries.map((surg, i) => (
                                                <div key={i} className="bg-white p-10 rounded-3xl shadow-sm border border-slate-100 hover:shadow-md transition-all flex flex-col md:flex-row gap-10 items-start">
                                                    <div className="w-20 h-20 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                                                        <HospitalIcon size={32} />
                                                    </div>
                                                    <div className="flex-1">
                                                        <div className="flex justify-between items-start mb-3">
                                                            <div>
                                                                <h4 className="text-xl font-bold text-slate-800">{typeof surg === 'string' ? surg : surg.name}</h4>
                                                                <p className="text-teal-600 font-medium text-sm mt-1">{typeof surg !== 'string' ? surg.type : 'Surgical Procedure'}</p>
                                                            </div>
                                                            <span className="px-4 py-1.5 bg-slate-100 text-slate-600 rounded-full text-[10px] font-bold uppercase tracking-wide">
                                                                Completed
                                                            </span>
                                                        </div>
                                                        <p className="text-slate-500 leading-relaxed mt-5 text-sm">
                                                            Procedure performed successfully. Comprehensive integration with post-operative care plan active.
                                                            Monitor recovery stats via the Dashboard.
                                                        </p>

                                                        <div className="mt-8 flex gap-6 pt-8 border-t border-slate-50">
                                                            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                                                                <CalendarIcon />
                                                                <span>Date: {new Date().getFullYear()}</span>
                                                            </div>
                                                            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                                                                <StethoscopeIcon />
                                                                <span>Dr. {typeof surg !== 'string' ? surg.doctorName || 'Specialist' : 'Specialist'}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="text-center min-h-[400px] flex flex-col items-center justify-center">
                                                <div className="w-28 h-28 bg-white rounded-full flex items-center justify-center mx-auto mb-6 text-slate-300 shadow-sm">
                                                    <HospitalIcon />
                                                </div>
                                                <h3 className="text-xl font-bold text-slate-700">No surgical history</h3>
                                                <p className="text-slate-500 mt-2 text-sm">No procedures have been recorded in your profile.</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* 2. PRE-OP EDUCATION */}
                            {activeTab === 'preop' && (
                                <div className="flex h-full w-full flex-col">
                                    <div className="flex flex-col gap-4 sm:flex-row sm:justify-between sm:items-start mb-8">
                                        <div>
                                            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-3">
                                                <InfoIcon /> Pre-operative preparation
                                            </h3>
                                            <p className="text-slate-500 text-sm mt-2 max-w-2xl">
                                                A practical checklist plus instructions from your care team. This is not a substitute for facility-specific orders—always follow what your surgeon and hospital send you.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => window.print()}
                                            className="px-6 py-3 bg-white border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-50 hover:text-slate-900 transition-all flex items-center gap-3 shadow-sm print:hidden shrink-0"
                                        >
                                            <PrinterIcon /> Print guide
                                        </button>
                                    </div>

                                    <div className="mb-10 rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50/80 to-white p-6 sm:p-8 shadow-sm">
                                        <h4 className="text-sm font-bold uppercase tracking-widest text-teal-800 mb-1">Standard preparation pathway</h4>
                                        <p className="text-sm text-slate-600 mb-6">
                                            Track these common steps. If anything below conflicts with written instructions from your hospital, follow the hospital’s directions.
                                        </p>
                                        <ul className="grid gap-3 sm:grid-cols-2">
                                            {STANDARD_PREOP_STEPS.map((step) => {
                                                const done = standardPreopDone.has(step.id);
                                                return (
                                                    <li key={step.id}>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleStandardPreop(step.id)}
                                                            className={`flex w-full text-left gap-4 rounded-2xl border p-4 transition-all ${done ? "border-teal-200 bg-teal-50/50" : "border-slate-200 bg-white hover:border-teal-200"}`}
                                                        >
                                                            <span
                                                                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${done ? "border-teal-500 bg-teal-500 text-white" : "border-slate-300"}`}
                                                                aria-hidden
                                                            >
                                                                {done ? <CheckCircleIcon /> : null}
                                                            </span>
                                                            <span>
                                                                <span className={`block text-sm font-bold ${done ? "text-slate-500 line-through decoration-slate-300" : "text-slate-800"}`}>
                                                                    {step.title}
                                                                </span>
                                                                <span className="mt-1 block text-xs text-slate-600 leading-relaxed">{step.description}</span>
                                                            </span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>

                                    <h4 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                                        <StethoscopeIcon /> From your care team
                                    </h4>

                                    <div className="space-y-6 flex-1">
                                        {preOpDoctorInstructions.length > 0 ? (
                                            preOpDoctorInstructions.map(inst => (
                                                    <div
                                                        key={inst.id}
                                                        className={`p-6 rounded-3xl border transition-all duration-300 group ${inst.acknowledged ? 'bg-teal-50/30 border-teal-200' : 'bg-white border-slate-200 hover:border-teal-200 shadow-sm'}`}
                                                    >
                                                        <div className="flex gap-6 items-start">
                                                            <div className="mt-1">
                                                                {inst.type === 'warning' ? (
                                                                    <div className="text-orange-500 bg-orange-50 p-2 rounded-xl">
                                                                        <AlertCircleIcon />
                                                                    </div>
                                                                ) : (
                                                                    <button
                                                                        onClick={() => toggleInstruction(inst)}
                                                                        className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${inst.acknowledged ? 'bg-teal-500 border-teal-500 text-white' : 'border-slate-300 hover:border-teal-500 text-transparent'}`}
                                                                    >
                                                                        <CheckCircleIcon />
                                                                    </button>
                                                                )}
                                                            </div>

                                                            <div className="flex-1">
                                                                <div className="flex justify-between items-start">
                                                                    <strong className={`block text-[10px] font-bold uppercase tracking-widest mb-2 ${inst.type === 'warning' ? 'text-orange-600' : 'text-slate-500'}`}>
                                                                        {inst.type === 'warning' ? 'Critical Requirement' : 'Preparation Step'}
                                                                    </strong>
                                                                </div>

                                                                <p className={`text-sm transition-colors leading-relaxed ${inst.acknowledged ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-800 font-medium'}`}>
                                                                    {inst.content}
                                                                </p>

                                                                {inst.type === 'warning' && !inst.acknowledged && (
                                                                    <button
                                                                        onClick={() => toggleInstruction(inst)}
                                                                        className="mt-4 px-4 py-2 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold rounded-xl flex items-center gap-2 transition-all shadow-sm"
                                                                    >
                                                                        I Understand & Agree
                                                                    </button>
                                                                )}
                                                                {inst.acknowledged && inst.acknowledgedAt && (
                                                                    <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-teal-600 bg-teal-50 w-fit px-3 py-1 rounded-full">
                                                                        <CheckCircleIcon />
                                                                        Acknowledged {new Date(inst.acknowledgedAt).toLocaleDateString()}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))
                                        ) : (
                                            <div className="rounded-3xl border border-dashed border-slate-200 bg-white/60 px-6 py-12 text-center">
                                                <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-5 text-slate-300 shadow-sm">
                                                    <FileTextIcon />
                                                </div>
                                                <p className="text-slate-700 font-bold text-base">No team-specific pre-op items yet</p>
                                                <p className="text-slate-500 mt-2 text-sm max-w-md mx-auto">
                                                    Your surgeon or care team can add fasting rules, medication holds, and arrival details here. Use the checklist above in the meantime, and watch for messages from your hospital.
                                                </p>
                                                {patient?.medicalHistory?.surgeries?.length > 0 && activeSurgeryId == null && (
                                                    <p className="text-amber-700 text-xs mt-4 font-medium">Select a procedure above when you have more than one surgery on file.</p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* 3. POST-OP RECOVERY */}
                            {activeTab === 'postop' && (
                                <div className="grid h-full w-full grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-10 xl:gap-12">
                                    {/* Checklist */}
                                    <div className="bg-white p-10 rounded-3xl shadow-sm border border-slate-100 h-full flex flex-col">
                                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-8">
                                            <h3 className="text-xl font-bold text-slate-800 flex items-center gap-3">
                                                <CheckCircleIcon /> Recovery Checklist
                                            </h3>
                                            <button
                                                type="button"
                                                onClick={() => router.push("/patient/recovery")}
                                                className="shrink-0 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-700"
                                            >
                                                Day-by-day recovery timeline
                                            </button>
                                        </div>

                                        <div className="space-y-4 flex-1">
                                            {followups.filter(f => f.surgeryId === activeSurgeryId).length > 0 ? (
                                                followups.filter(f => f.surgeryId === activeSurgeryId).map((task) => (
                                                    <div
                                                        key={task.id}
                                                        onClick={() => toggleTask(task)}
                                                        className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-4 group ${task.status === 'completed' ? 'bg-slate-50 border-slate-100' : 'bg-white border-slate-100 hover:border-teal-200 hover:shadow-md'}`}
                                                    >
                                                        <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${task.status === 'completed' ? 'bg-teal-500 border-teal-500 text-white' : 'border-slate-300 group-hover:border-teal-500'}`}>
                                                            {task.status === 'completed' && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><polyline points="20 6 9 17 4 12"></polyline></svg>}
                                                        </div>
                                                        <span className={`font-medium text-sm ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                                            {task.task}
                                                        </span>
                                                    </div>
                                                ))
                                            ) : (
                                                <div className="min-h-[300px] flex flex-col items-center justify-center text-center">
                                                    <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4 text-slate-300">
                                                        <CheckCircleIcon />
                                                    </div>
                                                    <p className="text-slate-400 text-sm">No checklist items found.</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Care Instructions */}
                                    <div className="space-y-10 flex flex-col h-full">
                                        <div className="bg-white p-10 rounded-3xl shadow-sm border border-slate-100 flex-1">
                                            <h3 className="text-xl font-bold text-slate-800 mb-8 flex items-center gap-3">
                                                <ShieldIcon /> Care Guidelines
                                            </h3>
                                            <div className="space-y-5 h-full">
                                                {postOpDoctorInstructions.length > 0 ? (
                                                    postOpDoctorInstructions.map(inst => (
                                                            <div key={inst.id} className={`p-5 rounded-2xl border-l-4 shadow-sm ${inst.type === 'warning' ? 'bg-red-50 border-red-500 border-t border-r border-b border-red-100' : 'bg-slate-50 border-teal-500 border-t border-r border-b border-slate-100'}`}>
                                                                <strong className={`block text-[10px] font-bold uppercase tracking-widest mb-2 ${inst.type === 'warning' ? 'text-red-700' : 'text-teal-700'}`}>
                                                                    {inst.type === 'warning' ? 'Urgent Warning' : 'Recovery Note'}
                                                                </strong>
                                                                <p className={`text-sm font-semibold ${inst.type === 'warning' ? 'text-red-900' : 'text-slate-700'}`}>{inst.content}</p>
                                                            </div>
                                                        ))
                                                ) : (
                                                    <div className="min-h-[200px] flex flex-col items-center justify-center text-center">
                                                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4 text-slate-300">
                                                            <ShieldIcon />
                                                        </div>
                                                        <p className="text-slate-400 text-sm">No specific care guidelines.</p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Complications */}
                                        <div className="bg-white p-10 rounded-3xl shadow-sm border border-slate-100 border-t-4 border-t-orange-400 flex-1">
                                            <div className="flex justify-between items-center mb-8">
                                                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-3">
                                                    <AlertCircleIcon /> Complications
                                                </h3>
                                                <button
                                                    onClick={() => setShowComplicationModal(true)}
                                                    className="px-4 py-2 bg-red-50 text-red-600 rounded-xl text-xs font-bold hover:bg-red-100 transition-colors shadow-sm cursor-pointer"
                                                >
                                                    Report Issue
                                                </button>
                                            </div>

                                            <div className="space-y-5 h-full">
                                                {complications.filter(c => c.surgeryId === activeSurgeryId).length > 0 ? (
                                                    complications.filter(c => c.surgeryId === activeSurgeryId).map((comp) => (
                                                        <div key={comp.id} className="p-5 bg-orange-50 rounded-2xl border border-orange-100 hover:shadow-sm transition-shadow">
                                                            <div className="flex justify-between items-start mb-3">
                                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${comp.status === 'resolved' ? 'bg-teal-100 text-teal-700' : 'bg-orange-100 text-orange-700'}`}>
                                                                    {comp.status}
                                                                </span>
                                                                <span className="text-[10px] text-orange-400 font-medium">{new Date(comp.reportedAt).toLocaleDateString()}</span>
                                                            </div>
                                                            {comp.escalate && (
                                                                <p className="text-xs font-bold text-red-700 mb-2">
                                                                    Escalation suggested — review emergency guidance below.
                                                                </p>
                                                            )}
                                                            {(comp.flags?.length > 0) && (
                                                                <p className="text-[10px] text-orange-700 mb-2">
                                                                    Signals: {Array.isArray(comp.flags) ? comp.flags.join(", ") : comp.signalSummary}
                                                                </p>
                                                            )}
                                                            <p className="text-sm font-medium text-slate-800 mb-3">&quot;{comp.description}&quot;</p>
                                                            {comp.solution ? (
                                                                <div className="bg-white p-3 rounded-xl border border-orange-100">
                                                                    <p className="text-[10px] font-bold text-teal-600 mb-1 flex items-center gap-1">
                                                                        <StethoscopeIcon /> Clinical Response
                                                                    </p>
                                                                    <p className="text-xs text-slate-600 leading-relaxed">{comp.solution}</p>
                                                                </div>
                                                            ) : (
                                                                <p className="text-[10px] text-slate-400 italic">Waiting for doctor review...</p>
                                                            )}
                                                        </div>
                                                    ))
                                                ) : (
                                                    <div className="min-h-[200px] flex flex-col items-center justify-center text-center">
                                                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4 text-slate-300">
                                                            <AlertCircleIcon />
                                                        </div>
                                                        <p className="text-slate-400 text-sm">No complications reported.</p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                        </>
                    )}
                </div>

                {/* Complication Report Modal */}
                {showComplicationModal && (
                    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                        <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-red-50/50">
                                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                    <AlertCircleIcon /> Report Complication
                                </h2>
                                <button onClick={() => setShowComplicationModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
                            </div>

                            <form onSubmit={handleComplicationSubmit}>
                                <div className="p-6 space-y-6">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Pain 0–10 (optional)</label>
                                            <input
                                                type="number"
                                                min={0}
                                                max={10}
                                                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                value={complicationPain}
                                                onChange={(e) => setComplicationPain(e.target.value)}
                                                placeholder="—"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Temp °C (optional)</label>
                                            <input
                                                type="number"
                                                step="0.1"
                                                className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                value={complicationFever}
                                                onChange={(e) => setComplicationFever(e.target.value)}
                                                placeholder="—"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Description of issue</label>
                                        <textarea
                                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:border-red-500 focus:ring-4 focus:ring-red-500/10 outline-none transition-all"
                                            rows="4"
                                            placeholder="Describe your pain, swelling, or other symptoms..."
                                            value={complicationDescription}
                                            onChange={(e) => setComplicationDescription(e.target.value)}
                                            required
                                        />
                                    </div>

                                    <div className="p-3 bg-red-50 rounded-xl border border-red-100 flex gap-3 items-start">
                                        <div className="text-red-500 mt-0.5"><AlertCircleIcon /></div>
                                        <p className="text-xs text-red-700 font-medium leading-relaxed">
                                            {ESCALATION_UI_LINES.emergencyFirst} If you have severe chest pain, heavy bleeding, or trouble breathing, call your local emergency number immediately.
                                        </p>
                                        <button
                                            type="button"
                                            className="mt-2 text-xs font-bold text-red-800 underline"
                                            onClick={() => { setShowComplicationModal(false); setShowEmergencyModal(true); }}
                                        >
                                            Open emergency help
                                        </button>
                                    </div>

                                    <div className="flex gap-3">
                                        <button
                                            type="button"
                                            onClick={() => setShowComplicationModal(false)}
                                            className="flex-1 px-4 py-2.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            className="flex-1 px-4 py-2.5 rounded-xl font-semibold bg-red-600 text-white hover:bg-red-700 shadow-lg shadow-red-500/20 transition-all"
                                            disabled={submittingComplication}
                                        >
                                            {submittingComplication ? "Sending..." : "Submit Report"}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

                <EmergencyModal
                    isOpen={showEmergencyModal}
                    onClose={() => setShowEmergencyModal(false)}
                    triggerSource="surgery_complication"
                />
            </main>
        </div>
    );
}
