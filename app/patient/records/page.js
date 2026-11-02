"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import PatientSidebar from "@/components/PatientSidebar";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
const cred = { credentials: "include" };

// --- Icons ---
const FileTextIcon = () => (
    <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
        <polyline points="14 2 14 8 20 8"></polyline>
        <line x1="16" y1="13" x2="8" y2="13"></line>
        <line x1="16" y1="17" x2="8" y2="17"></line>
        <polyline points="10 9 9 9 8 9"></polyline>
    </svg>
);

const DownloadIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
);

const UserIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
    </svg>
);

// Sidebar Icons (Reused)
const MenuIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="3" y1="12" x2="21" y2="12" />
        <line x1="3" y1="6" x2="21" y2="6" />
        <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
);

const HeartPulseIcon = () => (
    <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        <path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
    </svg>
);

const HistoryIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l4 2" />
    </svg>
);

const ProfileIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
    </svg>
);

const CalendarIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
);

const BrainIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z" />
        <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z" />
    </svg>
);

const MonitorIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
);

const HospitalIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21h18M5 21V7l8-4 8 4v14M13 11h4M13 15h4M13 19h4M5 11h4M5 15h4M5 19h4" />
    </svg>
);

const FileUploadIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6" />
        <path d="M12 18v-6" />
        <path d="M9 15l3-3 3 3" />
    </svg>
);

const LogOutIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
);

const LoginIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
        <polyline points="10 17 15 12 10 7" />
        <line x1="15" y1="12" x2="3" y2="12" />
    </svg>
);

const ArrowLeftIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
    </svg>
);

export default function MedicalRecords() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("results"); // results | visits | documents | handoffs

    const [testResults, setTestResults] = useState([]);
    const [visits, setVisits] = useState([]);
    const [documents, setDocuments] = useState([]);
    const [handoffs, setHandoffs] = useState([]);
    const [clinicalHandoffs, setClinicalHandoffs] = useState([]);
    const [ehrSummaries, setEhrSummaries] = useState([]);

    const [showUploadPanel, setShowUploadPanel] = useState(false);
    const [selectedFile, setSelectedFile] = useState(null);
    const [docTitle, setDocTitle] = useState("");
    const [docNote, setDocNote] = useState("");
    const [assignedTo, setAssignedTo] = useState("");
    const [uploading, setUploading] = useState(false);
    const [sending, setSending] = useState(false);
    const [uploadedDocumentId, setUploadedDocumentId] = useState(null);
    const [uploadError, setUploadError] = useState("");
    const [uploadSuccess, setUploadSuccess] = useState("");
    const [doctorOptions, setDoctorOptions] = useState([]);

    useEffect(() => {
        if (status === "loading" || status === "unauthenticated") return;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch("/api/doctors?all=1", cred);
                const data = await res.json();
                if (cancelled || !res.ok) return;
                const rows = Array.isArray(data.doctors) ? data.doctors : [];
                setDoctorOptions(
                    rows
                        .map((d) => ({
                            name: d.name,
                            specialization: d.specialization || d.specialtySlug || "",
                            hospital: d.hospital || "",
                        }))
                        .sort((a, b) => a.name.localeCompare(b.name))
                );
            } catch {
                if (!cancelled) setDoctorOptions([]);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [status]);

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

        try {
            const params = new URLSearchParams(window.location.search);
            const tab = params.get("tab");
            const upload = params.get("upload");
            if (tab === "documents") setActiveTab("documents");
            if (upload === "1") setShowUploadPanel(true);
        } catch {
            // ignore
        }

        fetchData(patient.id);
    }, [router, status, patient?.id]);

    const fetchData = async (patientId) => {
        try {
            const [testsRes, visitsRes, docsRes, handoffsRes, clinRes, patRes] = await Promise.all([
                fetch(`/api/test-results?patientId=${patientId}`, cred),
                fetch(`/api/visits?patientId=${patientId}`, cred),
                fetch(`/api/patient-documents?patientId=${patientId}`, cred),
                fetch(`/api/handoffs?patientId=${patientId}`, cred),
                fetch(`/api/clinical-handoff?patientId=${patientId}`, cred),
                fetch(`/api/patients?id=${encodeURIComponent(patientId)}`, cred),
            ]);

            if (testsRes.ok) setTestResults(await testsRes.json());
            if (visitsRes.ok) setVisits(await visitsRes.json());
            if (docsRes.ok) setDocuments(await docsRes.json());
            if (handoffsRes.ok) setHandoffs(await handoffsRes.json());
            if (clinRes.ok) {
                const ch = await clinRes.json();
                setClinicalHandoffs(Array.isArray(ch.handoffs) ? ch.handoffs : []);
            } else {
                setClinicalHandoffs([]);
            }

            let summaries = [];
            if (patRes.ok) {
                const pd = await patRes.json();
                const refs = pd?.preferences?.ehr?.patientRefsByHospital;
                const hospitalIds =
                    refs && typeof refs === "object" ? Object.keys(refs) : [];
                for (const hid of hospitalIds) {
                    const er = await fetch(
                        `/api/ehr/diagnostic-reports?patientId=${encodeURIComponent(patientId)}&hospitalId=${encodeURIComponent(hid)}`,
                        cred
                    );
                    if (er.ok) {
                        const j = await er.json();
                        summaries.push({ hospitalId: hid, ...j });
                    }
                }
            }
            setEhrSummaries(summaries);
        } catch (error) {
            console.error("Failed to fetch records:", error);
        } finally {
            setLoading(false);
        }
    };

    const refreshDocumentsAndHandoffs = async () => {
        if (!patient?.id) return;
        try {
            const [docsRes, handoffsRes] = await Promise.all([
                fetch(`/api/patient-documents?patientId=${patient.id}`, cred),
                fetch(`/api/handoffs?patientId=${patient.id}`, cred),
            ]);
            if (docsRes.ok) setDocuments(await docsRes.json());
            if (handoffsRes.ok) setHandoffs(await handoffsRes.json());
        } catch (e) {
            console.error("Failed to refresh:", e);
        }
    };

    const testResultUrlById = useMemo(() => {
        const m = new Map();
        for (const r of testResults) {
            if (r?.id && r?.fileUrl) m.set(String(r.id), String(r.fileUrl));
        }
        return m;
    }, [testResults]);

    const handoffTypeLabel = (type) => {
        const t = String(type || "handoff");
        if (t === "test_result") return "Lab / imaging";
        if (t === "visit_handoff") return "Visit instructions";
        if (t === "document") return "Document";
        return "Message";
    };

    const completedVisits = useMemo(
        () => visits.filter((v) => v.status !== "in_progress"),
        [visits]
    );

    const validateFile = (file) => {
        const f = file;
        if (!f) return "Please choose a file.";
        const type = String(f.type || "");
        const allowed = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
        if (!allowed.has(type)) return "Only PDF and images (JPG, PNG, WebP) are allowed.";
        const maxBytes = 8 * 1024 * 1024;
        if (f.size > maxBytes) return "File too large (max 8MB).";
        return "";
    };

    const handleUploadOnly = async () => {
        setUploadError("");
        setUploadSuccess("");
        if (!patient?.id) return null;
        const err = validateFile(selectedFile);
        if (err) {
            setUploadError(err);
            return null;
        }
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append("file", selectedFile);
            formData.append("patientId", patient.id);
            const res = await fetch("/api/patient-documents", {
                method: "POST",
                credentials: "include",
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data?.error || "Upload failed");
            }
            setUploadedDocumentId(data.id);
            setUploadSuccess("Uploaded successfully.");
            await refreshDocumentsAndHandoffs();
            return data.id;
        } catch (e) {
            console.error(e);
            setUploadError(e?.message || "Upload failed");
            return null;
        } finally {
            setUploading(false);
        }
    };

    const handleSendToDoctor = async () => {
        setUploadError("");
        setUploadSuccess("");
        if (!patient?.id) return;
        if (!assignedTo) {
            setUploadError("Please select a doctor.");
            return;
        }
        let docId = uploadedDocumentId;
        if (!docId) {
            docId = await handleUploadOnly();
        }
        if (!docId) return;

        setSending(true);
        try {
            const title = docTitle.trim() || `Document: ${selectedFile?.name || "Upload"}`;
            const notes = docNote.trim() ? docNote.trim() : null;
            const res = await fetch("/api/handoffs", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({
                    patientId: patient.id,
                    type: "document",
                    title,
                    notes,
                    assignedTo,
                    status: "pending",
                    documentId: docId,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data?.error || "Failed to send");
            setUploadSuccess("Sent to doctor.");
            setDocTitle("");
            setDocNote("");
            setAssignedTo("");
            setSelectedFile(null);
            setUploadedDocumentId(null);
            await refreshDocumentsAndHandoffs();
        } catch (e) {
            console.error(e);
            setUploadError(e?.message || "Failed to send");
        } finally {
            setSending(false);
        }
    };

    const handleLogout = () => {
        signOut({ callbackUrl: "/" });
    };

    return (
        <div className="flex bg-slate-50 min-h-screen font-sans text-slate-900">
            <PatientSidebar
                patient={patient}
                activePage="records"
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
                    <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                        <div>
                            <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                                <span className="cursor-pointer hover:text-teal-600 transition-colors" onClick={() => router.push('/')}>Home</span>
                                <span>/</span>
                                <span>Medical Records</span>
                            </div>
                            <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Medical Records</h1>
                            <p className="text-slate-500 mt-1">Access your test results, visit summaries, and medical history.</p>
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={() => { setActiveTab("documents"); setShowUploadPanel(true); }}
                                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-white hover:text-slate-900 transition-all flex items-center gap-2"
                            >
                                <FileUploadIcon /> Upload Document
                            </button>
                        </div>
                    </header>

                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden min-h-[600px] flex flex-col">
                        <div className="border-b border-slate-100 px-6 pt-6">
                            <div className="flex gap-8">
                                <button
                                    className={`pb-4 px-2 font-semibold text-sm transition-all relative ${activeTab === 'results' ? 'text-teal-600' : 'text-slate-500 hover:text-slate-700'}`}
                                    onClick={() => setActiveTab('results')}
                                >
                                    Test Results
                                    {activeTab === 'results' && <span className="absolute bottom-0 left-0 w-full h-0.5 bg-teal-600 rounded-t-full"></span>}
                                </button>
                                <button
                                    className={`pb-4 px-2 font-semibold text-sm transition-all relative ${activeTab === 'visits' ? 'text-teal-600' : 'text-slate-500 hover:text-slate-700'}`}
                                    onClick={() => setActiveTab('visits')}
                                >
                                    Visit Summaries
                                    {activeTab === 'visits' && <span className="absolute bottom-0 left-0 w-full h-0.5 bg-teal-600 rounded-t-full"></span>}
                                </button>
                                <button
                                    className={`pb-4 px-2 font-semibold text-sm transition-all relative ${activeTab === 'documents' ? 'text-teal-600' : 'text-slate-500 hover:text-slate-700'}`}
                                    onClick={() => setActiveTab('documents')}
                                >
                                    Documents
                                    {activeTab === 'documents' && <span className="absolute bottom-0 left-0 w-full h-0.5 bg-teal-600 rounded-t-full"></span>}
                                </button>
                                <button
                                    className={`pb-4 px-2 font-semibold text-sm transition-all relative ${activeTab === 'handoffs' ? 'text-teal-600' : 'text-slate-500 hover:text-slate-700'}`}
                                    onClick={() => setActiveTab('handoffs')}
                                >
                                    Delivered Items
                                    {activeTab === 'handoffs' && <span className="absolute bottom-0 left-0 w-full h-0.5 bg-teal-600 rounded-t-full"></span>}
                                </button>
                            </div>
                        </div>

                        <div className="p-6 lg:p-8 bg-slate-50/30 flex-1">
                            {activeTab === 'results' && (
                                <div className="space-y-4">
                                    {ehrSummaries.length > 0 && (
                                        <div className="space-y-3 mb-6">
                                            <h3 className="text-sm font-bold text-slate-600 uppercase tracking-wide">Hospital EHR (linked)</h3>
                                            {ehrSummaries.map((block) => (
                                                <div
                                                    key={block.hospitalId}
                                                    className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm"
                                                >
                                                    <div className="text-xs font-semibold text-slate-500 mb-2">
                                                        Hospital ID: {block.hospitalId}
                                                    </div>
                                                    {!block.linked ? (
                                                        <p className="text-sm text-slate-500">{block.message || "Not linked."}</p>
                                                    ) : (
                                                        <div className="space-y-2 text-sm text-slate-700">
                                                            {(block.diagnosticReports || []).length > 0 && (
                                                                <div>
                                                                    <span className="font-semibold text-slate-800">Diagnostic reports</span>
                                                                    <ul className="list-disc pl-5 mt-1 space-y-1">
                                                                        {block.diagnosticReports.map((r) => (
                                                                            <li key={r.id}>
                                                                                {r.code || "Report"}{" "}
                                                                                {r.effectiveDateTime
                                                                                    ? `• ${new Date(r.effectiveDateTime).toLocaleDateString()}`
                                                                                    : ""}
                                                                                {r.conclusion ? (
                                                                                    <span className="text-slate-500 block text-xs mt-0.5">
                                                                                        {r.conclusion.slice(0, 200)}
                                                                                        {r.conclusion.length > 200 ? "…" : ""}
                                                                                    </span>
                                                                                ) : null}
                                                                            </li>
                                                                        ))}
                                                                    </ul>
                                                                </div>
                                                            )}
                                                            {(block.labObservations || []).length > 0 && (
                                                                <div>
                                                                    <span className="font-semibold text-slate-800">Lab observations</span>
                                                                    <ul className="list-disc pl-5 mt-1 space-y-1">
                                                                        {block.labObservations.slice(0, 15).map((o) => (
                                                                            <li key={o.id}>
                                                                                {o.code || "Observation"}: {o.value || "—"}{" "}
                                                                                {o.effectiveDateTime
                                                                                    ? `(${new Date(o.effectiveDateTime).toLocaleDateString()})`
                                                                                    : ""}
                                                                            </li>
                                                                        ))}
                                                                    </ul>
                                                                </div>
                                                            )}
                                                            {block.fhirErrors?.diagnosticReports || block.fhirErrors?.labObservations ? (
                                                                <p className="text-xs text-amber-700">
                                                                    Some FHIR reads failed — check server logs or EHR config.
                                                                </p>
                                                            ) : null}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {testResults.length > 0 ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {testResults.map((result) => (
                                                <div key={result.id} className="p-5 bg-white rounded-xl shadow-sm border border-slate-100 flex items-start justify-between hover:shadow-md transition-all group">
                                                    <div className="flex items-start gap-4">
                                                        <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0 group-hover:bg-teal-600 group-hover:text-white transition-colors">
                                                            <FileTextIcon />
                                                        </div>
                                                        <div>
                                                            <h3 className="font-semibold text-slate-800 line-clamp-1" title={result.fileName}>
                                                                {result.fileName}
                                                            </h3>
                                                            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mt-1">{result.type}</p>
                                                            <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                                                                <span>{new Date(result.date).toLocaleDateString()}</span>
                                                                <span>•</span>
                                                                <span>Dr. {result.doctorName || 'System'}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <a
                                                        href={result.fileUrl}
                                                        target="_blank"
                                                        className="p-2 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-all"
                                                        title="Download"
                                                        download
                                                    >
                                                        <DownloadIcon />
                                                    </a>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center py-20 text-center">
                                            <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center text-slate-300 mb-4">
                                                <FileTextIcon />
                                            </div>
                                            <h3 className="text-lg font-semibold text-slate-700">No test results found</h3>
                                            <p className="text-slate-500 max-w-sm mt-2">
                                                Any test results or lab reports shared by your doctor will appear here.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'documents' && (
                                <div className="space-y-4">
                                    {showUploadPanel && (
                                        <div className="p-6 bg-white rounded-2xl shadow-sm border border-slate-100">
                                            <div className="flex items-start justify-between gap-4">
                                                <div>
                                                    <h2 className="text-lg font-bold text-slate-800">Upload & Send to Doctor</h2>
                                                    <p className="text-slate-500 text-sm mt-1">
                                                        Upload a PDF or image (max 8MB) and choose a doctor to receive it.
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                                                    onClick={() => setShowUploadPanel(false)}
                                                >
                                                    Close
                                                </button>
                                            </div>

                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Doctor</label>
                                                    <select
                                                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-medium"
                                                        value={assignedTo}
                                                        onChange={(e) => setAssignedTo(e.target.value)}
                                                    >
                                                        <option value="">Select a doctor…</option>
                                                        {doctorOptions.map((d) => (
                                                            <option key={d.name} value={d.name}>
                                                                {d.name} — {d.specialization}{d.hospital ? ` (${d.hospital})` : ""}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Document</label>
                                                    <input
                                                        type="file"
                                                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                                                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700"
                                                        onChange={(e) => {
                                                            setUploadError("");
                                                            setUploadSuccess("");
                                                            setUploadedDocumentId(null);
                                                            const f = e.target.files?.[0] || null;
                                                            setSelectedFile(f);
                                                        }}
                                                    />
                                                    {selectedFile && (
                                                        <div className="text-xs text-slate-500 mt-2">
                                                            Selected: <span className="font-semibold text-slate-700">{selectedFile.name}</span> •{" "}
                                                            {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                                                        </div>
                                                    )}
                                                </div>

                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Title (optional)</label>
                                                    <input
                                                        value={docTitle}
                                                        onChange={(e) => setDocTitle(e.target.value)}
                                                        placeholder="e.g., Blood test report"
                                                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700"
                                                    />
                                                </div>

                                                <div>
                                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Note (optional)</label>
                                                    <input
                                                        value={docNote}
                                                        onChange={(e) => setDocNote(e.target.value)}
                                                        placeholder="Anything the doctor should know…"
                                                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-700"
                                                    />
                                                </div>
                                            </div>

                                            {(uploadError || uploadSuccess) && (
                                                <div className="mt-4">
                                                    {uploadError && (
                                                        <div className="px-4 py-3 rounded-xl bg-red-50 text-red-700 border border-red-100 text-sm font-medium">
                                                            {uploadError}
                                                        </div>
                                                    )}
                                                    {uploadSuccess && (
                                                        <div className="px-4 py-3 rounded-xl bg-teal-50 text-teal-800 border border-teal-100 text-sm font-medium mt-2">
                                                            {uploadSuccess}
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            <div className="flex flex-wrap gap-3 mt-5">
                                                <button
                                                    type="button"
                                                    onClick={handleUploadOnly}
                                                    disabled={uploading || sending || !selectedFile}
                                                    className="px-5 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 disabled:opacity-50"
                                                >
                                                    {uploading ? "Uploading..." : uploadedDocumentId ? "Re-upload" : "Upload"}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={handleSendToDoctor}
                                                    disabled={uploading || sending || !selectedFile || !assignedTo}
                                                    className="px-5 py-3 rounded-xl bg-teal-600 text-white font-semibold hover:bg-teal-700 disabled:opacity-50"
                                                >
                                                    {sending ? "Sending..." : "Send to doctor"}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {documents.length > 0 ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {documents.map((doc) => (
                                                <div key={doc.id} className="p-5 bg-white rounded-xl shadow-sm border border-slate-100 flex items-start justify-between hover:shadow-md transition-all group">
                                                    <div className="flex items-start gap-4">
                                                        <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0 group-hover:bg-teal-600 group-hover:text-white transition-colors">
                                                            <FileTextIcon />
                                                        </div>
                                                        <div>
                                                            <h3 className="font-semibold text-slate-800 line-clamp-1" title={doc.fileName}>
                                                                {doc.fileName || "Document"}
                                                            </h3>
                                                            <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                                                                <span>{doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : ""}</span>
                                                                {doc.mime && (
                                                                    <>
                                                                        <span>•</span>
                                                                        <span>{doc.mime}</span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <a
                                                        href={`/api/patient-documents/${doc.id}`}
                                                        className="p-2 rounded-lg hover:bg-slate-50 transition-colors text-slate-500 hover:text-teal-600"
                                                        title="Download"
                                                    >
                                                        <DownloadIcon />
                                                    </a>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-slate-500">No documents yet.</div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'handoffs' && (
                                <div className="space-y-3">
                                    {clinicalHandoffs.length > 0 && (
                                        <div className="mb-8">
                                            <h3 className="text-sm font-bold text-slate-600 uppercase tracking-wide mb-2">
                                                Care transition handoffs
                                            </h3>
                                            <p className="text-xs text-slate-500 mb-3">
                                                Structured notes from your clinical team for the next provider (separate from delivered files below).
                                            </p>
                                            <div className="space-y-3">
                                                {clinicalHandoffs.map((c) => (
                                                    <div
                                                        key={c.id}
                                                        className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-100"
                                                    >
                                                        <div className="text-xs text-indigo-700 font-semibold">
                                                            {c.fromRole} → {c.toRole}
                                                            {c.authorDoctorUsername ? ` • ${c.authorDoctorUsername}` : ""}
                                                        </div>
                                                        <div className="text-xs text-slate-500 mt-1">
                                                            {c.createdAt ? new Date(c.createdAt).toLocaleString() : ""}
                                                        </div>
                                                        {c.encounterContext && (
                                                            <p className="text-sm text-slate-700 mt-2 whitespace-pre-wrap">
                                                                {c.encounterContext}
                                                            </p>
                                                        )}
                                                        {c.freeText && (
                                                            <p className="text-sm text-slate-600 mt-2 whitespace-pre-wrap">{c.freeText}</p>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    <p className="text-sm text-slate-500 mb-4">
                                        Items your care team shares during a visit or afterward (instructions, lab results, and similar) appear here.
                                    </p>
                                    {handoffs.length > 0 ? (
                                        handoffs.map((h) => {
                                            const resultUrl = h.testResultId ? testResultUrlById.get(String(h.testResultId)) : null;
                                            return (
                                                <div key={h.id} className="p-4 bg-white rounded-xl shadow-sm border border-slate-100 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide bg-slate-100 text-slate-600">
                                                                {handoffTypeLabel(h.type)}
                                                            </span>
                                                            <div className="font-semibold text-slate-800">{h.title}</div>
                                                        </div>
                                                        <div className="text-xs text-slate-400 mt-1">
                                                            {h.deliveredAt ? `Delivered ${new Date(h.deliveredAt).toLocaleString()}` : `Created ${new Date(h.createdAt).toLocaleString()}`}
                                                            {h.deliveredBy?.doctor ? ` • by ${h.deliveredBy.doctor}` : ""}
                                                        </div>
                                                        {h.notes && <div className="text-sm text-slate-600 mt-2 whitespace-pre-wrap">{h.notes}</div>}
                                                        {resultUrl && (
                                                            <a
                                                                href={resultUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-2 mt-3 text-sm font-semibold text-teal-600 hover:text-teal-700"
                                                            >
                                                                <DownloadIcon />
                                                                Open result
                                                            </a>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap gap-2 shrink-0">
                                                        {h.status !== "acknowledged" && (
                                                            <button
                                                                className="px-3 py-2 rounded-xl bg-teal-600 text-white text-sm font-semibold hover:bg-teal-700"
                                                                onClick={async () => {
                                                                    try {
                                                                        await fetch("/api/handoffs", {
                                                                            method: "PATCH",
                                                                            headers: { "Content-Type": "application/json" },
                                                                            body: JSON.stringify({ id: h.id, patientId: patient?.id, status: "acknowledged" })
                                                                        });
                                                                        setHandoffs((prev) => prev.map((x) => x.id === h.id ? { ...x, status: "acknowledged" } : x));
                                                                    } catch (e) {
                                                                        console.error("Failed to acknowledge", e);
                                                                    }
                                                                }}
                                                            >
                                                                Acknowledge
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className="text-slate-500">No delivered items yet.</div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'visits' && (
                                <div className="space-y-4">
                                    {completedVisits.length > 0 ? (
                                        <div className="space-y-4">
                                            {completedVisits.map((visit) => (
                                                <div key={visit.id} className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 hover:border-teal-200 transition-colors">
                                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 border-b border-slate-50 pb-4">
                                                        <div className="flex items-center gap-4">
                                                            <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-lg">
                                                                {new Date(visit.date).getDate()}
                                                            </div>
                                                            <div>
                                                                <span className="text-sm font-semibold text-slate-500 uppercase tracking-wide block">
                                                                    {new Date(visit.date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                                                                </span>
                                                                <span className="text-slate-800 font-bold">
                                                                    Dr. {visit.doctorId}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        {visit.diagnosis && (
                                                            <span className="px-3 py-1 bg-teal-50 text-teal-700 text-xs font-bold uppercase tracking-wider rounded-full border border-teal-100">
                                                                {visit.diagnosis}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {visit.notes && (
                                                        <div className="pl-4 border-l-2 border-slate-100">
                                                            <p className="text-slate-600 whitespace-pre-line leading-relaxed">{visit.notes}</p>
                                                        </div>
                                                    )}
                                                    {Array.isArray(visit.testResultIds) && visit.testResultIds.length > 0 && (
                                                        <p className="text-xs text-teal-600 font-medium mt-3">
                                                            {visit.testResultIds.length} linked result{visit.testResultIds.length === 1 ? "" : "s"} (see Test Results tab)
                                                        </p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center py-20 text-center">
                                            <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center text-slate-300 mb-4">
                                                <CalendarIcon />
                                            </div>
                                            <h3 className="text-lg font-semibold text-slate-700">No past visits</h3>
                                            <p className="text-slate-500 max-w-sm mt-2">
                                                Summaries of your appointments and doctor notes will be tracked here.
                                            </p>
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
