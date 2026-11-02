"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import PatientSidebar from "@/components/PatientSidebar";
import { MenuIcon } from "@/components/Icons";
import { ClipboardList, CheckCircle2, Megaphone, AlertTriangle, Info } from "lucide-react";

const cred = { credentials: "include" };

const shellClass = "flex min-h-screen w-full items-stretch bg-slate-50 text-slate-900";
const mainClass =
    "flex flex-1 flex-col min-h-0 py-6 px-4 sm:px-8 overflow-y-auto transition-all duration-300 w-full min-w-0 max-w-none";

export default function CareInstructions() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [instructions, setInstructions] = useState([]);
    const [followups, setFollowups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [preopTemplate, setPreopTemplate] = useState(null);
    const [preopChecked, setPreopChecked] = useState(new Set());
    const [preopKey, setPreopKey] = useState("default");

    const sidebarPatient = patient
        ? {
              id: patient.id,
              name: patient.name || patient.email || "Patient",
              email: patient.email,
              mobile: patient.mobile,
          }
        : null;

    useEffect(() => {
        if (status === "loading") return;
        if (status === "unauthenticated") {
            router.push("/patient/register");
            setLoading(false);
            return;
        }
        if (!patient?.id) {
            router.replace("/patient/register");
            setLoading(false);
            return;
        }

        const fetchData = async () => {
            try {
                const [instRes, followRes, preopRes] = await Promise.all([
                    fetch(`/api/instructions?patientId=${patient.id}`, cred),
                    fetch(`/api/followups?patientId=${patient.id}`, cred),
                    fetch(
                        `/api/pathways/progress?patientId=${encodeURIComponent(patient.id)}&pathwayType=preop&pathwayKey=default`,
                        cred
                    ),
                ]);

                const instData = await instRes.json();
                const followData = await followRes.json();

                setInstructions(instData || []);
                setFollowups(followData || []);

                if (preopRes.ok) {
                    const pr = await preopRes.json();
                    setPreopTemplate(pr.template);
                    const ids = pr.progress?.checkedIds;
                    setPreopChecked(new Set(Array.isArray(ids) ? ids : []));
                }
            } catch (error) {
                console.error("Failed to fetch data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [router, status, patient?.id]);

    const toggleTask = async (task) => {
        const newStatus = task.status === "completed" ? "pending" : "completed";
        setFollowups((prev) => prev.map((f) => (f.id === task.id ? { ...f, status: newStatus } : f)));

        try {
            await fetch("/api/followups", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: task.id, status: newStatus }),
            });
        } catch (e) {
            console.error("Error updating task", e);
        }
    };

    const mobileMenuBtn = (
        <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="md:hidden fixed top-4 left-4 z-110 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
            aria-label="Open menu"
        >
            <MenuIcon />
        </button>
    );

    if (status === "loading") {
        return (
            <div className={shellClass}>
                <PatientSidebar
                    patient={sidebarPatient}
                    activePage="instructions"
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                />
                <main className={mainClass}>
                    {mobileMenuBtn}
                    <div className="flex flex-1 flex-col items-center justify-center pt-14 md:pt-0">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600" />
                    </div>
                </main>
            </div>
        );
    }

    if (status === "unauthenticated" || (status === "authenticated" && !patient?.id)) {
        return null;
    }

    if (loading) {
        return (
            <div className={shellClass}>
                <PatientSidebar
                    patient={sidebarPatient}
                    activePage="instructions"
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                />
                <main className={mainClass}>
                    {mobileMenuBtn}
                    <div className="flex flex-1 flex-col items-center justify-center pt-14 md:pt-0">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600" />
                    </div>
                </main>
            </div>
        );
    }

    return (
        <div className={shellClass}>
            <PatientSidebar
                patient={sidebarPatient}
                activePage="instructions"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            />
            <main className={mainClass}>
                {mobileMenuBtn}
                <div className="flex-1 w-full max-w-none min-h-0 pt-14 md:pt-0">
                    <div>
                        <div className="dashboard-card mb-8 flex flex-col md:flex-row justify-between items-center gap-4">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-teal-100 rounded-full flex items-center justify-center text-teal-600">
                                    <ClipboardList className="w-6 h-6" strokeWidth={2} aria-hidden />
                                </div>
                                <div>
                                    <h1 className="text-2xl font-bold text-gray-900">Recovery & Care</h1>
                                    <p className="text-teal-600 font-medium">Your personalized post-operative guide</p>
                                </div>
                            </div>
                            <button
                                onClick={() => router.push("/patient/history")}
                                className="btn btn-secondary flex items-center gap-2"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="2"
                                        d="M10 19l-7-7m0 0l7-7m-7 7h18"
                                    />
                                </svg>
                                Back to Dashboard
                            </button>
                        </div>

                        <div className="grid gap-8">
                            {preopTemplate?.items?.length > 0 && (
                                <div className="dashboard-card ring-1 ring-indigo-900/10 shadow-lg">
                                    <div className="dashboard-header mb-4 border-b border-gray-100 pb-4">
                                        <h2 className="text-xl font-bold text-gray-800">{preopTemplate.title}</h2>
                                        <p className="text-sm text-gray-500 mt-1">
                                            Track pre-operative steps. Progress is saved to your account.
                                        </p>
                                        <div className="flex flex-wrap gap-2 mt-3">
                                            {["default", "orthopedic"].map((k) => (
                                                <button
                                                    key={k}
                                                    type="button"
                                                    className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                                                        preopKey === k
                                                            ? "bg-indigo-600 text-white border-indigo-600"
                                                            : "bg-white text-gray-600 border-gray-200"
                                                    }`}
                                                    onClick={async () => {
                                                        setPreopKey(k);
                                                        const res = await fetch(
                                                            `/api/pathways/progress?patientId=${encodeURIComponent(patient.id)}&pathwayType=preop&pathwayKey=${k}`,
                                                            cred
                                                        );
                                                        if (res.ok) {
                                                            const pr = await res.json();
                                                            setPreopTemplate(pr.template);
                                                            const ids = pr.progress?.checkedIds;
                                                            setPreopChecked(new Set(Array.isArray(ids) ? ids : []));
                                                        }
                                                    }}
                                                >
                                                    {k === "default" ? "General" : "Orthopedic"}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <ul className="space-y-2">
                                        {preopTemplate.items.map((it) => (
                                            <li key={it.id}>
                                                <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-100 cursor-pointer hover:bg-slate-50">
                                                    <input
                                                        type="checkbox"
                                                        className="mt-1"
                                                        checked={preopChecked.has(it.id)}
                                                        onChange={async (e) => {
                                                            const next = new Set(preopChecked);
                                                            if (e.target.checked) next.add(it.id);
                                                            else next.delete(it.id);
                                                            setPreopChecked(next);
                                                            await fetch("/api/pathways/progress", {
                                                                method: "POST",
                                                                credentials: "include",
                                                                headers: { "Content-Type": "application/json" },
                                                                body: JSON.stringify({
                                                                    patientId: patient.id,
                                                                    pathwayType: "preop",
                                                                    pathwayKey: preopKey,
                                                                    progress: { checkedIds: [...next] },
                                                                }),
                                                            });
                                                        }}
                                                    />
                                                    <span className="text-sm text-gray-800">{it.label}</span>
                                                </label>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <div className="dashboard-card ring-1 ring-teal-900/5 shadow-lg">
                                <div className="dashboard-header mb-6 border-b border-gray-100 pb-4">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <CheckCircle2 className="w-6 h-6 text-teal-600 shrink-0" aria-hidden />
                                            <h2 className="text-xl font-bold text-gray-800">Daily Recovery Checklist</h2>
                                        </div>
                                        <p className="text-sm text-gray-500 mt-1">
                                            Please complete these tasks daily to ensure a speedy recovery
                                        </p>
                                    </div>
                                    <div className="text-right hidden sm:block">
                                        <span className="text-2xl font-bold text-teal-600">
                                            {followups.filter((f) => f.status === "completed").length}
                                        </span>
                                        <span className="text-gray-400 text-sm"> / {followups.length} done</span>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    {followups.length > 0 ? (
                                        followups.map((task) => (
                                            <div
                                                key={task.id}
                                                onClick={() => toggleTask(task)}
                                                className={`group flex items-center gap-4 p-4 rounded-xl border cursor-pointer transition-all duration-200 ${
                                                    task.status === "completed"
                                                        ? "bg-green-50/50 border-green-200 shadow-sm"
                                                        : "bg-white border-gray-100 hover:border-teal-400 hover:shadow-md"
                                                }`}
                                            >
                                                <div
                                                    className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                                                        task.status === "completed"
                                                            ? "bg-green-500 border-green-500 text-white scale-110"
                                                            : "border-gray-300 bg-white group-hover:border-teal-400"
                                                    }`}
                                                >
                                                    {task.status === "completed" && (
                                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                                                        </svg>
                                                    )}
                                                </div>
                                                <div className="flex-1">
                                                    <p
                                                        className={`font-medium text-lg transition-all ${
                                                            task.status === "completed"
                                                                ? "text-gray-400 line-through decoration-green-500/30"
                                                                : "text-gray-800"
                                                        }`}
                                                    >
                                                        {task.task}
                                                    </p>
                                                    {task.doctorName && (
                                                        <p className="text-xs text-gray-400 mt-0.5">Assigned by {task.doctorName}</p>
                                                    )}
                                                </div>
                                                {task.status === "completed" && (
                                                    <span className="hidden sm:inline-block text-xs font-bold text-green-700 bg-white px-3 py-1 rounded-full shadow-sm border border-green-100 animate-fadeIn">
                                                        Completed
                                                    </span>
                                                )}
                                            </div>
                                        ))
                                    ) : (
                                        <div className="text-center py-10 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                                            <p className="text-gray-400">No daily tasks assigned to you yet.</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="dashboard-card">
                                <div className="dashboard-header mb-6 border-b border-gray-100 pb-4">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <Megaphone className="w-6 h-6 text-slate-600 shrink-0" aria-hidden />
                                            <h2 className="text-xl font-bold text-gray-800">Doctor&apos;s Instructions</h2>
                                        </div>
                                        <p className="text-sm text-gray-500 mt-1">Important regulations and warnings to remember</p>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    {instructions.length > 0 ? (
                                        instructions.map((inst) => (
                                            <div
                                                key={inst.id}
                                                className={`flex gap-4 p-5 rounded-xl border-l-4 shadow-sm transition-all hover:shadow-md ${
                                                    inst.type === "warning"
                                                        ? "bg-red-50/50 border-red-500 border-y-red-100 border-r-red-100"
                                                        : "bg-blue-50/50 border-blue-500 border-y-blue-100 border-r-blue-100"
                                                }`}
                                            >
                                                <div className="mt-1 flex-shrink-0 text-slate-600">
                                                    {inst.type === "warning" ? (
                                                        <AlertTriangle className="w-6 h-6 text-red-600" aria-hidden />
                                                    ) : (
                                                        <Info className="w-6 h-6 text-blue-600" aria-hidden />
                                                    )}
                                                </div>
                                                <div className="flex-1">
                                                    <div className="flex justify-between items-start mb-2">
                                                        <h3
                                                            className={`font-bold uppercase tracking-wider text-sm ${
                                                                inst.type === "warning" ? "text-red-700" : "text-blue-700"
                                                            }`}
                                                        >
                                                            {inst.type}
                                                        </h3>
                                                        <span className="text-xs text-gray-500 bg-white/80 px-2 py-1 rounded border border-gray-100">
                                                            {new Date(inst.createdAt).toLocaleDateString()}
                                                        </span>
                                                    </div>
                                                    <p
                                                        className={`text-base leading-relaxed ${
                                                            inst.type === "warning" ? "text-red-900 font-medium" : "text-blue-900"
                                                        }`}
                                                    >
                                                        {inst.content}
                                                    </p>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="text-center py-10 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                                            <p className="text-gray-400">No instructions from your doctor yet.</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
