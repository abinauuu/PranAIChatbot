"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import PatientSidebar from "@/components/PatientSidebar";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import {
    PillIcon,
    AlertCircleIcon,
    CheckCircleIcon,
    PlusIcon,
    MenuIcon,
    XCircleIcon,
    RefreshCwIcon
} from "@/components/Icons"; // Assuming these exist or I might need to add them

const cred = { credentials: "include" };

function normalizeMedName(name) {
    return String(name || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
}

function buildReconciliationPairs(medications) {
    const homeActive = medications.filter((m) => m.source === "home" && m.status === "active");
    const dischargeOpen = medications.filter(
        (m) => m.source === "discharge" && m.status !== "stopped" && m.status !== "completed"
    );
    const conflicts = [];
    for (const d of dischargeOpen) {
        const key = normalizeMedName(d.name);
        const home = homeActive.find((h) => normalizeMedName(h.name) === key);
        if (!home) continue;
        const doseDiff = String(home.dosage || "").trim() !== String(d.dosage || "").trim();
        const freqDiff = String(home.frequency || "").trim() !== String(d.frequency || "").trim();
        if (doseDiff || freqDiff || d.status === "recommended") {
            conflicts.push({ home, discharge: d, doseDiff, freqDiff });
        }
    }
    return { conflicts, homeActive, dischargeOpen };
}

export default function MedicationPage() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [medications, setMedications] = useState([]);
    const [showAddHomeModal, setShowAddHomeModal] = useState(false);
    const [addName, setAddName] = useState("");
    const [addDosage, setAddDosage] = useState("");
    const [addFrequency, setAddFrequency] = useState("");
    const [addPrescriber, setAddPrescriber] = useState("");
    const [addingMed, setAddingMed] = useState(false);
    const [snapshots, setSnapshots] = useState([]);
    const [snapLeft, setSnapLeft] = useState("");
    const [snapRight, setSnapRight] = useState("");
    const [diffResult, setDiffResult] = useState(null);
    const [snapSaving, setSnapSaving] = useState(false);
    const [compareLoading, setCompareLoading] = useState(false);
    const [recoSessions, setRecoSessions] = useState([]);
    const [sessionUpdating, setSessionUpdating] = useState(null);

    const loadRecoSessions = async (patientId) => {
        try {
            const res = await fetch(
                `/api/medications/reconciliation?patientId=${encodeURIComponent(patientId)}`,
                cred
            );
            const j = await res.json();
            setRecoSessions(Array.isArray(j.sessions) ? j.sessions : []);
        } catch {
            setRecoSessions([]);
        }
    };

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
        fetchMeds(patient.id);
        loadSnapshots(patient.id);
        loadRecoSessions(patient.id);
    }, [router, status, patient?.id]);

    const loadSnapshots = async (patientId) => {
        try {
            const res = await fetch(`/api/medications/snapshots?patientId=${encodeURIComponent(patientId)}`, cred);
            const j = await res.json();
            setSnapshots(Array.isArray(j.snapshots) ? j.snapshots : []);
        } catch {
            setSnapshots([]);
        }
    };

    const fetchMeds = async (patientId) => {
        try {
            const res = await fetch(`/api/medications?patientId=${patientId}`, cred);
            const data = await res.json();
            setMedications(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error("Failed to fetch meds:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateStatus = async (id, newStatus, notes = null) => {
        setMedications((prev) =>
            prev.map((m) =>
                m.id === id
                    ? {
                          ...m,
                          status: newStatus,
                          ...(notes !== undefined && notes !== null ? { notes } : {}),
                      }
                    : m
            )
        );

        try {
            await fetch('/api/medications', {
                method: 'PATCH',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, status: newStatus, ...(notes !== undefined ? { notes } : {}) })
            });
        } catch (e) {
            console.error("Update failed", e);
            fetchMeds(patient?.id);
        }
    };

    const refreshMeds = async () => {
        if (!patient?.id) return;
        setRefreshing(true);
        await fetchMeds(patient.id);
        setRefreshing(false);
    };

    const handleAddHomeMed = async (e) => {
        e.preventDefault();
        if (!patient?.id || !addName.trim()) return;
        setAddingMed(true);
        try {
            const res = await fetch("/api/medications", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patientId: patient.id,
                    name: addName.trim(),
                    dosage: addDosage.trim() || "—",
                    frequency: addFrequency.trim() || "—",
                    status: "active",
                    source: "home",
                    prescribedBy: addPrescriber.trim() || undefined,
                }),
            });
            if (res.ok) {
                const created = await res.json();
                setMedications((prev) => [...prev, created]);
                setShowAddHomeModal(false);
                setAddName("");
                setAddDosage("");
                setAddFrequency("");
                setAddPrescriber("");
            }
        } catch (err) {
            console.error(err);
        } finally {
            setAddingMed(false);
        }
    };

    const dischargeMeds = medications.filter(
        (m) => m.source === "discharge" && m.status !== "completed" && m.status !== "stopped"
    );
    const homeMeds = medications.filter((m) => m.source === "home" && m.status === "active");
    const { conflicts } = buildReconciliationPairs(medications);
    const reconciledActiveList = medications.filter((m) => m.status === "active");

    if (loading) {
        return (
            <div className="flex bg-slate-50 min-h-screen items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
            </div>
        );
    }

    return (
        <div className="flex bg-slate-50 min-h-screen font-sans text-slate-900">
            <PatientSidebar
                patient={patient}
                activePage="medications" // New active page key
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            />

            <main className="flex-1 min-w-0 p-6 lg:p-10 transition-all duration-300">
                {/* Mobile Menu Button */}
                <button
                    onClick={() => setSidebarOpen(true)}
                    className="md:hidden fixed top-4 left-4 z-50 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                >
                    <MenuIcon />
                </button>

                <div className="w-full max-w-none">
                    <header className="mb-10">
                        <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                            <span className="cursor-pointer hover:text-teal-600 transition-colors" onClick={() => router.push('/')}>Home</span>
                            <span>/</span>
                            <span>My medications</span>
                        </div>
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                                <h1 className="text-3xl font-bold text-slate-800 tracking-tight flex items-center gap-3">
                                    <PillIcon className="text-teal-600" /> My medications
                                </h1>
                                <p className="text-slate-500 mt-2 max-w-2xl">
                                    After a hospital stay, match what the hospital sent with what you actually take at home. You can accept or decline each hospital change and add anything missing so your list matches real life—bring questions to your doctor or pharmacist.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={refreshMeds}
                                    disabled={refreshing}
                                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                                >
                                    <span className={refreshing ? "inline-flex animate-spin" : "inline-flex"}>
                                        <RefreshCwIcon />
                                    </span>
                                    Reload my list
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowAddHomeModal(true)}
                                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
                                >
                                    <PlusIcon /> Add a medicine I take at home
                                </button>
                            </div>
                        </div>
                    </header>

                    {recoSessions.filter((s) => s.status === "draft" || s.status === "computed").length >
                        0 && (
                        <section className="mb-8 rounded-2xl border border-teal-200 bg-teal-50/40 p-6 shadow-sm">
                            <h2 className="text-sm font-bold uppercase tracking-wide text-teal-900 mb-2">
                                After your hospital visit
                            </h2>
                            <p className="text-sm text-slate-600 mb-4">
                                Your hospital or clinic may send an updated medicine list. Review it here, then use the compare section below if you want to see how your list changed over time.
                            </p>
                            <ul className="space-y-3">
                                {recoSessions
                                    .filter((s) => s.status === "draft" || s.status === "computed")
                                    .map((s) => (
                                        <li
                                            key={s.id}
                                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-100 bg-white px-4 py-3"
                                        >
                                            <div className="text-sm text-slate-700">
                                                <span className="font-semibold">
                                                    {s.status === "draft"
                                                        ? "Waiting for your review"
                                                        : s.status === "computed"
                                                          ? "Comparison saved"
                                                          : s.status.replace(/_/g, " ")}
                                                </span>
                                                <span className="text-slate-400 mx-2">·</span>
                                                {new Date(s.createdAt).toLocaleString()}
                                            </div>
                                            {s.status === "draft" ? (
                                                <button
                                                    type="button"
                                                    disabled={sessionUpdating === s.id}
                                                    onClick={async () => {
                                                        if (!patient?.id) return;
                                                        setSessionUpdating(s.id);
                                                        try {
                                                            const res = await fetch(
                                                                "/api/medications/reconciliation",
                                                                {
                                                                    method: "PATCH",
                                                                    credentials: "include",
                                                                    headers: {
                                                                        "Content-Type": "application/json",
                                                                    },
                                                                    body: JSON.stringify({
                                                                        patientId: patient.id,
                                                                        sessionId: s.id,
                                                                        status: "patient_acknowledged",
                                                                    }),
                                                                }
                                                            );
                                                            const j = await res.json();
                                                            if (!res.ok) throw new Error(j.error || "Update failed");
                                                            await loadRecoSessions(patient.id);
                                                            await loadSnapshots(patient.id);
                                                            await fetchMeds(patient.id);
                                                        } catch (e) {
                                                            alert(e?.message || "Could not update");
                                                        } finally {
                                                            setSessionUpdating(null);
                                                        }
                                                    }}
                                                    className="rounded-lg bg-teal-600 text-white text-xs font-semibold px-3 py-2 hover:bg-teal-700 disabled:opacity-60"
                                                >
                                                    {sessionUpdating === s.id
                                                        ? "Saving…"
                                                        : "I reviewed my discharge list"}
                                                </button>
                                            ) : null}
                                        </li>
                                    ))}
                            </ul>
                        </section>
                    )}

                    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700 mb-3">
                            Save and compare my lists
                        </h2>
                        <p className="text-sm text-slate-500 mb-4">
                            Save a dated copy of your medicine list, then pick two copies to see what was added, removed, or changed. Useful after a visit or when your doses change.
                        </p>
                        <div className="flex flex-wrap gap-2 mb-4">
                            <button
                                type="button"
                                disabled={snapSaving || !patient?.id}
                                onClick={async () => {
                                    if (!patient?.id) return;
                                    setSnapSaving(true);
                                    try {
                                        const res = await fetch("/api/medications/snapshots", {
                                            method: "POST",
                                            credentials: "include",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({
                                                patientId: patient.id,
                                                source: "patient_reported",
                                                label: `Current list ${new Date().toLocaleString()}`,
                                                items: medications.map((m) => ({
                                                    name: m.name,
                                                    dosage: m.dosage,
                                                    frequency: m.frequency,
                                                    status: m.status,
                                                    source: m.source,
                                                })),
                                            }),
                                        });
                                        const j = await res.json();
                                        if (!res.ok) throw new Error(j.error || "Save failed");
                                        await loadSnapshots(patient.id);
                                    } catch (e) {
                                        console.error(e);
                                        alert(e?.message || "Could not save snapshot");
                                    } finally {
                                        setSnapSaving(false);
                                    }
                                }}
                                className="rounded-xl bg-slate-800 text-white px-4 py-2 text-sm font-semibold hover:bg-slate-900 disabled:opacity-50"
                            >
                                {snapSaving ? "Saving…" : "Save a copy of my current list"}
                            </button>
                        </div>
                        {snapshots.length > 0 && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                                <div>
                                    <label className="text-xs font-semibold text-slate-500">First saved list</label>
                                    <select
                                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                                        value={snapLeft}
                                        onChange={(e) => setSnapLeft(e.target.value)}
                                    >
                                        <option value="">Select…</option>
                                        {snapshots.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.label || s.source} — {new Date(s.capturedAt).toLocaleString()}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs font-semibold text-slate-500">Second saved list</label>
                                    <select
                                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                                        value={snapRight}
                                        onChange={(e) => setSnapRight(e.target.value)}
                                    >
                                        <option value="">Select…</option>
                                        {snapshots.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.label || s.source} — {new Date(s.capturedAt).toLocaleString()}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}
                        {snapshots.length > 1 && (
                            <button
                                type="button"
                                disabled={compareLoading || !snapLeft || !snapRight || snapLeft === snapRight}
                                onClick={async () => {
                                    if (!patient?.id || !snapLeft || !snapRight) return;
                                    setCompareLoading(true);
                                    setDiffResult(null);
                                    try {
                                        const res = await fetch("/api/medications/reconciliation", {
                                            method: "POST",
                                            credentials: "include",
                                            headers: { "Content-Type": "application/json" },
                                            body: JSON.stringify({
                                                patientId: patient.id,
                                                leftSnapshotId: snapLeft,
                                                rightSnapshotId: snapRight,
                                                persist: true,
                                            }),
                                        });
                                        const j = await res.json();
                                        if (!res.ok) throw new Error(j.error || "Compare failed");
                                        setDiffResult(j.diff);
                                    } catch (e) {
                                        console.error(e);
                                        alert(e?.message || "Compare failed");
                                    } finally {
                                        setCompareLoading(false);
                                    }
                                }}
                                className="rounded-xl border border-teal-600 text-teal-700 px-4 py-2 text-sm font-semibold hover:bg-teal-50 disabled:opacity-50"
                            >
                                {compareLoading ? "Comparing…" : "Compare and save"}
                            </button>
                        )}
                        {diffResult && (
                            <div className="mt-6 space-y-4 text-sm border-t border-slate-100 pt-4">
                                {diffResult.added?.length > 0 && (
                                    <div>
                                        <h3 className="font-bold text-green-800 mb-1">New on the second list</h3>
                                        <ul className="list-disc pl-5 text-slate-700">
                                            {diffResult.added.map((a) => (
                                                <li key={a.key}>{a.item?.name || a.key}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {diffResult.removed?.length > 0 && (
                                    <div>
                                        <h3 className="font-bold text-red-800 mb-1">No longer on the second list</h3>
                                        <ul className="list-disc pl-5 text-slate-700">
                                            {diffResult.removed.map((a) => (
                                                <li key={a.key}>{a.item?.name || a.key}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {diffResult.changed?.length > 0 && (
                                    <div>
                                        <h3 className="font-bold text-amber-800 mb-1">Same medicine, different details</h3>
                                        <ul className="space-y-2">
                                            {diffResult.changed.map((c) => (
                                                <li key={c.key} className="border border-amber-100 rounded-lg p-2 bg-amber-50/50">
                                                    <span className="font-semibold">{c.key}</span>
                                                    <div className="text-xs text-slate-600 mt-1">
                                                        On first list: {c.left?.dosage} · {c.left?.frequency}
                                                        {c.left?.status ? ` (${c.left.status})` : ""}
                                                    </div>
                                                    <div className="text-xs text-slate-800 mt-0.5">
                                                        On second list: {c.right?.dosage} · {c.right?.frequency}
                                                        {c.right?.status ? ` (${c.right.status})` : ""}
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {!diffResult.added?.length &&
                                    !diffResult.removed?.length &&
                                    !diffResult.changed?.length && (
                                        <p className="text-slate-500">
                                            No differences between these two saved lists (same medicine names and details we compare).
                                        </p>
                                    )}
                            </div>
                        )}
                    </section>

                    {conflicts.length > 0 && (
                        <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50/80 p-6">
                            <h2 className="text-sm font-bold uppercase tracking-wide text-amber-900 mb-3 flex items-center gap-2">
                                <AlertCircleIcon /> Home list and hospital list do not match
                            </h2>
                            <p className="text-sm text-amber-900/85 mb-4">
                                The same medicine shows up twice with different dose or schedule, or the hospital suggested a change. Read each pair, then use Accept on the hospital card only if that matches what you and your care team decided.
                            </p>
                            <ul className="space-y-4">
                                {conflicts.map(({ home, discharge, doseDiff, freqDiff }) => (
                                    <li
                                        key={`${home.id}-${discharge.id}`}
                                        className="grid gap-3 rounded-xl border border-amber-100 bg-white p-4 sm:grid-cols-2"
                                    >
                                        <div>
                                            <p className="text-[10px] font-bold uppercase text-teal-700 mb-1">What I take at home</p>
                                            <p className="font-bold text-slate-800">{home.name}</p>
                                            <p className="text-sm text-slate-600">
                                                {home.dosage} · {home.frequency}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-bold uppercase text-indigo-700 mb-1">From the hospital</p>
                                            <p className="font-bold text-slate-800">{discharge.name}</p>
                                            <p className="text-sm text-slate-600">
                                                {discharge.dosage} · {discharge.frequency}
                                            </p>
                                            <div className="mt-2 flex flex-wrap gap-2">
                                                {doseDiff && (
                                                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                                        Dose differs
                                                    </span>
                                                )}
                                                {freqDiff && (
                                                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                                        Schedule differs
                                                    </span>
                                                )}
                                                {discharge.status === "recommended" && (
                                                    <span className="rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                                                        Suggested change
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">

                        {/* LEFT COLUMN: DISCHARGE ORDERS */}
                        <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden min-h-[500px] flex flex-col">
                            <div className="bg-indigo-50/50 p-6 border-b border-indigo-100">
                                <h2 className="text-xl font-bold text-indigo-900 flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                                        <PlusIcon />
                                    </div>
                                    Medicines from my hospital visit
                                </h2>
                                <p className="text-sm text-indigo-600/80 mt-1 ml-10">New or updated prescriptions your care team added after your stay.</p>
                            </div>

                            <div className="p-6 md:p-8 space-y-4 flex-1">
                                {dischargeMeds.length > 0 ? (
                                    dischargeMeds.map(med => (
                                        <div key={med.id} className="border border-indigo-100 rounded-2xl p-5 hover:shadow-md transition-shadow bg-white relative group">
                                            {(med.status === 'recommended' || med.status === 'active') && (
                                                <span className={`absolute top-4 right-4 px-2 py-1 text-[10px] font-bold uppercase tracking-wide rounded-md ${med.status === 'recommended' ? 'bg-amber-100 text-amber-700' : 'bg-teal-100 text-teal-800'}`}>
                                                    {med.status === 'recommended' ? 'Suggested change' : 'Confirmed for me'}
                                                </span>
                                            )}

                                            <div className="mb-3">
                                                <h3 className="text-lg font-bold text-slate-800">{med.name}</h3>
                                                <p className="text-indigo-600 font-medium">{med.dosage} • {med.frequency}</p>
                                            </div>

                                            {med.notes && (
                                                <div className="bg-slate-50 p-3 rounded-xl mb-4 text-xs text-slate-600 italic border border-slate-100">
                                                    &quot;{med.notes}&quot;
                                                </div>
                                            )}

                                            <div className="flex gap-2 mt-4 pt-4 border-t border-slate-50">
                                                <button
                                                    onClick={() => handleUpdateStatus(med.id, 'active')}
                                                    className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2"
                                                >
                                                    <CheckCircleIcon /> Accept
                                                </button>
                                                <button
                                                    onClick={() => handleUpdateStatus(med.id, 'stopped')}
                                                    className="px-4 py-2 bg-white border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 rounded-xl text-xs font-bold transition-colors"
                                                >
                                                    Decline
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400">
                                        <div className="mb-4 h-12 w-12 text-slate-200 flex items-center justify-center [&_svg]:w-10 [&_svg]:h-10">
                                            <CheckCircleIcon />
                                        </div>
                                        <p className="font-medium text-slate-600">Nothing from the hospital yet.</p>
                                        <p className="text-xs text-slate-500 mt-2 max-w-xs">
                                            When your hospital or clinic sends your after-visit medicines, they will appear here automatically.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* RIGHT COLUMN: HOME MEDICATIONS */}
                        <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden min-h-[500px] flex flex-col">
                            <div className="bg-teal-50/50 p-6 border-b border-teal-100">
                                <h2 className="text-xl font-bold text-teal-900 flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-600 flex items-center justify-center">
                                        <PillIcon />
                                    </div>
                                    Medicines I take at home
                                </h2>
                                <p className="text-sm text-teal-600/80 mt-1 ml-10">Your day-to-day list before or after a hospital stay.</p>
                            </div>

                            <div className="p-6 md:p-8 space-y-4 flex-1">
                                {homeMeds.length > 0 ? (
                                    homeMeds.map(med => (
                                        <div key={med.id} className="border border-slate-100 rounded-2xl p-5 hover:shadow-md transition-shadow bg-white flex justify-between items-center group">
                                            <div>
                                                <h3 className="text-lg font-bold text-slate-800">{med.name}</h3>
                                                <p className="text-teal-600 font-medium">{med.dosage} • {med.frequency}</p>
                                                <p className="text-xs text-slate-400 mt-1">
                                                    Prescriber: {med.prescribedBy || "Not listed"}
                                                </p>
                                            </div>

                                            <button
                                                onClick={() => handleUpdateStatus(med.id, 'stopped')}
                                                className="w-10 h-10 rounded-full bg-slate-50 text-slate-400 hover:bg-red-50 hover:text-red-500 flex items-center justify-center transition-all opacity-0 group-hover:opacity-100"
                                                title="Stop this medication"
                                            >
                                                <XCircleIcon />
                                            </button>
                                        </div>
                                    ))
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400">
                                        <div className="mb-4 h-12 w-12 text-slate-200 flex items-center justify-center [&_svg]:w-10 [&_svg]:h-10">
                                            <PillIcon />
                                        </div>
                                        <p className="font-medium text-slate-600">No home medicines on your list yet.</p>
                                        <p className="text-xs text-slate-500 mt-2 max-w-xs">
                                            Use &quot;Add a medicine I take at home&quot; above, or ask your care team to add them for you.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                    </div>

                    {reconciledActiveList.length > 0 && (
                        <div className="mt-10 rounded-3xl border border-slate-100 bg-white p-6 md:p-8 shadow-sm">
                            <h2 className="text-lg font-bold text-slate-800 mb-1">My current medicine list</h2>
                            <p className="text-sm text-slate-500 mb-6">
                                Everything you or your care team marked as active. Bring this list to visits, the pharmacy, or the ER so everyone sees the same information.
                            </p>
                            <ul className="divide-y divide-slate-100">
                                {reconciledActiveList.map((m) => (
                                    <li key={m.id} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <p className="font-bold text-slate-800">{m.name}</p>
                                            <p className="text-sm text-teal-700">
                                                {m.dosage} · {m.frequency}
                                            </p>
                                            {m.notes && <p className="text-xs text-slate-500 mt-1 italic">&quot;{m.notes}&quot;</p>}
                                        </div>
                                        <span
                                            className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${m.source === 'discharge' ? 'bg-indigo-50 text-indigo-800' : 'bg-teal-50 text-teal-800'}`}
                                        >
                                            {m.source === 'discharge' ? 'From hospital' : 'From home list'}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* INFO FOOTER */}
                    <div className="mt-8 bg-amber-50 rounded-2xl p-6 border border-amber-100 flex gap-4 items-start">
                        <div className="mt-1 text-amber-500">
                            <AlertCircleIcon />
                        </div>
                        <div>
                            <h4 className="font-bold text-amber-800 text-sm uppercase tracking-wide mb-1">Safety first</h4>
                            <p className="text-sm text-amber-800/80 leading-relaxed">
                                Do not stop or change long-term medicines without talking to your doctor or pharmacist. This page helps you keep an organized list—it is not medical advice.
                            </p>
                        </div>
                    </div>

                </div>
            </main>

            {showAddHomeModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
                        <div className="border-b border-slate-100 p-5 flex justify-between items-center">
                            <h2 className="text-lg font-bold text-slate-800">Add a medicine I take at home</h2>
                            <button
                                type="button"
                                onClick={() => setShowAddHomeModal(false)}
                                className="text-slate-400 hover:text-slate-600 text-xl leading-none"
                                aria-label="Close"
                            >
                                ×
                            </button>
                        </div>
                        <form onSubmit={handleAddHomeMed} className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Name</label>
                                <input
                                    required
                                    value={addName}
                                    onChange={(e) => setAddName(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                                    placeholder="e.g. Metformin"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Dosage</label>
                                    <input
                                        value={addDosage}
                                        onChange={(e) => setAddDosage(e.target.value)}
                                        className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                                        placeholder="500mg"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Frequency</label>
                                    <input
                                        value={addFrequency}
                                        onChange={(e) => setAddFrequency(e.target.value)}
                                        className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                                        placeholder="Twice daily"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-1">Prescriber (optional)</label>
                                <input
                                    value={addPrescriber}
                                    onChange={(e) => setAddPrescriber(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                                    placeholder="Dr. Name"
                                />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowAddHomeModal(false)}
                                    className="flex-1 rounded-xl py-2.5 font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={addingMed}
                                    className="flex-1 rounded-xl bg-teal-600 py-2.5 font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
                                >
                                    {addingMed ? "Saving…" : "Save"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
