"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

import { ActivityIcon, DropletIcon, ScaleIcon, PlusIcon, MenuIcon, FileTextIcon, FileUploadIcon } from "@/components/Icons";
import PatientSidebar from "@/components/PatientSidebar";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { VITAL_TARGET_RANGES, getVitalStatus } from "@/lib/vitalsThresholds";

const cred = { credentials: "include" };

const validateLabFile = (file) => {
  if (!file) return "Please choose a file.";
  const type = String(file.type || "");
  const allowed = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
  if (!allowed.has(type)) return "Only PDF and images (JPG, PNG, WebP) are allowed.";
  const maxBytes = 8 * 1024 * 1024;
  if (file.size > maxBytes) return "File too large (max 8MB).";
  return "";
};

const getStatus = (type, value) => getVitalStatus(type, value);

// Simple SVG Sparkline Component
const SimpleSparkline = ({ data, color }) => {
  if (!data || data.length < 2) return <div className="h-8 w-full bg-slate-50 rounded"></div>;

  const height = 32;
  const width = 120;
  const values = data.map(d => parseFloat(d.type === 'blood_pressure' ? d.value.split('/')[0] : d.value));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = values.map((val, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - ((val - min) / range) * height;
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {values.map((val, i) => (
        <circle key={i} cx={(i / (values.length - 1)) * width} cy={height - ((val - min) / range) * height} r="2" fill={color} />
      ))}
    </svg>
  );
};

export default function HealthMonitor() {
  const router = useRouter();
  const { patient, status } = usePatientFromSession();
  const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
  const [vitals, setVitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showLabModal, setShowLabModal] = useState(false);
  const [labReports, setLabReports] = useState([]);
  const [labFile, setLabFile] = useState(null);
  const [labUploading, setLabUploading] = useState(false);
  const [labError, setLabError] = useState("");

  // Form State
  const [newVitalType, setNewVitalType] = useState("glucose");
  const [newVitalValue, setNewVitalValue] = useState("");
  const [newVitalContext, setNewVitalContext] = useState("random"); // fasting, post_meal, etc.
  const [adding, setAdding] = useState(false);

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
    fetchVitals(patient.id);
    fetchLabReports(patient.id);
  }, [router, status, patient?.id]);

  const fetchLabReports = async (patientId) => {
    try {
      const res = await fetch(
        `/api/patient-documents?patientId=${encodeURIComponent(patientId)}&category=lab&limit=50`,
        cred
      );
      if (res.ok) {
        const data = await res.json();
        setLabReports(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error("Failed to fetch lab reports:", error);
    }
  };

  const fetchVitals = async (patientId) => {
    try {
      const res = await fetch(`/api/vitals?patientId=${patientId}`, cred);
      if (res.ok) {
        const data = await res.json();
        // Sort by date descending
        setVitals(data.sort((a, b) => new Date(b.date) - new Date(a.date)));
      }
    } catch (error) {
      console.error("Failed to fetch vitals:", error);
    } finally {
      setLoading(false);
    }
  };

  const addVital = async () => {
    if (!newVitalValue) return;
    setAdding(true);
    try {
      let unit = VITAL_TARGET_RANGES[newVitalType]?.unit || "";

      const res = await fetch("/api/vitals", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: patient.id,
          type: newVitalType,
          value: newVitalValue,
          unit,
          context: newVitalContext
        })
      });

      if (res.ok) {
        await fetchVitals(patient.id);
        setShowAddModal(false);
        setNewVitalValue("");
        setNewVitalContext("random");
      }
    } catch (error) {
      console.error("Failed to add vital:", error);
    } finally {
      setAdding(false);
    }
  };

  const uploadLabReport = async () => {
    if (!patient?.id) return;
    setLabError("");
    const err = validateLabFile(labFile);
    if (err) {
      setLabError(err);
      return;
    }
    setLabUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", labFile);
      formData.append("patientId", patient.id);
      formData.append("documentCategory", "lab");
      const res = await fetch("/api/patient-documents", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Upload failed");
      setLabFile(null);
      setShowLabModal(false);
      await fetchLabReports(patient.id);
    } catch (error) {
      console.error("Lab upload failed:", error);
      setLabError(error?.message || "Upload failed");
    } finally {
      setLabUploading(false);
    }
  };

  const getHistory = (type) => {
    return vitals.filter(v => v.type === type).sort((a, b) => new Date(a.date) - new Date(b.date)); // Ascending for chart
  };

  const getLatest = (type) => {
    const history = getHistory(type);
    return history.length > 0 ? history[history.length - 1] : null;
  };

  const getIconForType = (type) => {
    if (type === "heart_rate") return <ActivityIcon />;
    if (type === "blood_pressure") return <ActivityIcon />;
    if (type === "glucose") return <DropletIcon />;
    if (type === "weight") return <ScaleIcon />;
    return <ActivityIcon />;
  };

  const getColorForType = (type) => {
    if (type === "heart_rate") return "#ef4444";
    if (type === "blood_pressure") return "#f97316";
    if (type === "glucose") return "#3b82f6";
    if (type === "weight") return "#10b981";
    return "#6b7280";
  };

  const getLabelForType = (type) => {
    if (type === "heart_rate") return "Heart Rate";
    if (type === "blood_pressure") return "Blood Pressure";
    if (type === "glucose") return "Blood Glucose";
    if (type === "weight") return "Weight";
    return "Vital";
  };

  return (
    <div className="flex bg-slate-50 min-h-screen font-sans text-slate-900">
      <PatientSidebar patient={patient} activePage="monitor" sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />

      <main className="flex-1 min-w-0 p-8 lg:p-12 transition-all duration-300">
        {/* Mobile Menu Button */}
        <button
          onClick={() => setSidebarOpen(true)}
          className="md:hidden fixed top-4 left-4 z-50 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
        >
          <MenuIcon />
        </button>

        <div className="max-w-7xl mx-auto">
          <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-3xl font-bold text-slate-800 tracking-tight">Chronic Disease Management</h1>
              <p className="text-slate-500 mt-1">Monitor your vitals, trends, target ranges, and lab reports.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setLabError("");
                  setShowLabModal(true);
                }}
                className="bg-white border border-slate-200 hover:border-teal-300 hover:bg-teal-50/50 text-slate-800 px-5 py-2.5 rounded-xl font-semibold shadow-sm transition-all flex items-center gap-2"
              >
                <FileUploadIcon /> Upload lab report
              </button>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl font-semibold shadow-sm hover:shadow-md transition-all flex items-center gap-2"
              >
                <PlusIcon /> Log Vitals
              </button>
            </div>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {["glucose", "blood_pressure", "heart_rate", "weight"].map(type => {
              const latest = getLatest(type);
              const history = getHistory(type);
              const color = getColorForType(type);
              const status = latest ? getStatus(type, latest.value) : null;

              return (
                <div key={type} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${color}15`, color: color }}>
                        {getIconForType(type)}
                      </div>
                      <div>
                        <h3 className="font-semibold text-slate-700 text-sm">{getLabelForType(type)}</h3>
                        <p className="text-xs text-slate-400">{VITAL_TARGET_RANGES[type]?.label}</p>
                      </div>
                    </div>
                    {status && (
                      <span className="px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider" style={{ backgroundColor: `${status.color}20`, color: status.color }}>
                        {status.label}
                      </span>
                    )}
                  </div>

                  <div className="mb-4">
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-slate-800">{latest ? latest.value : "--"}</span>
                      <span className="text-sm font-medium text-slate-400">{latest ? latest.unit : ""}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      {latest ? new Date(latest.date).toLocaleDateString() : "No data"}
                      {latest?.context && ` • ${latest.context.replace('_', ' ')}`}
                    </p>
                  </div>

                  {/* Sparkline */}
                  <div className="h-8 w-full mt-2">
                    <SimpleSparkline data={history.slice(-7)} color={color} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Lab reports */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-8">
            <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-slate-800">Lab reports</h3>
              <button
                type="button"
                onClick={() => {
                  setLabError("");
                  setShowLabModal(true);
                }}
                className="text-sm font-semibold text-teal-700 hover:text-teal-800"
              >
                Add file
              </button>
            </div>
            {labReports.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {labReports.map((doc) => (
                  <li key={doc.id} className="p-4 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center bg-teal-50 text-teal-600 shrink-0">
                        <FileTextIcon />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800 truncate">{doc.fileName || "Lab report"}</p>
                        <p className="text-xs text-slate-500">
                          {doc.createdAt ? new Date(doc.createdAt).toLocaleString() : ""}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`/api/patient-documents/${doc.id}`}
                      className="shrink-0 text-sm font-semibold text-teal-600 hover:text-teal-700"
                    >
                      Download
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-10 text-center text-slate-500">
                <p className="font-medium">No lab reports yet.</p>
                <p className="text-sm mt-1">Upload PDFs or photos of lab results to keep them with your monitor.</p>
              </div>
            )}
          </div>

          {/* Recent History Table */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-bold text-slate-800">Recent Logs</h3>
            </div>
            {vitals.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {vitals.map((v, i) => {
                  const status = getStatus(v.type, v.value);
                  return (
                    <div key={i} className="p-4 hover:bg-slate-50 transition-colors flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center bg-slate-100 text-slate-500">
                          {getIconForType(v.type)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800">{getLabelForType(v.type)}</p>
                          <p className="text-xs text-slate-500">{new Date(v.date).toLocaleString()}</p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="font-bold text-slate-800">{v.value} <span className="text-xs font-normal text-slate-400">{v.unit}</span></p>
                        {v.context && (
                          <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-500 text-[10px] rounded-full uppercase tracking-wide font-bold mt-1">
                            {v.context.replace('_', ' ')}
                          </span>
                        )}
                        <div className="mt-1">
                          <span className="text-[10px] font-bold" style={{ color: status.color }}>{status.label}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-12 text-center">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                  <ActivityIcon />
                </div>
                <p className="text-slate-500 font-medium">No logs yet. Start tracking your health!</p>
              </div>
            )}
          </div>
        </div>

        {/* Add Modal */}
        {showAddModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <h2 className="text-xl font-bold text-slate-800">Add Health Log</h2>
                <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 transition-colors">✕</button>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Vital Type</label>
                  <div className="grid grid-cols-2 gap-2">
                    {["glucose", "blood_pressure", "heart_rate", "weight"].map(t => (
                      <button
                        key={t}
                        onClick={() => setNewVitalType(t)}
                        className={`px-3 py-2 rounded-xl text-sm font-medium border transition-all ${newVitalType === t ? 'bg-teal-50 border-teal-500 text-teal-700 ring-1 ring-teal-500' : 'bg-white border-slate-200 text-slate-600 hover:border-teal-200 hover:bg-teal-50/50'}`}
                      >
                        {getLabelForType(t)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Value <span className="text-slate-400 font-normal">({VITAL_TARGET_RANGES[newVitalType]?.unit})</span>
                  </label>
                  <input
                    type="text"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none transition-all placeholder:text-slate-300 font-mono text-lg"
                    placeholder={newVitalType === "blood_pressure" ? "120/80" : "Example: 95"}
                    value={newVitalValue}
                    onChange={(e) => setNewVitalValue(e.target.value)}
                    autoFocus
                  />
                </div>

                {/* Context Selection (Specific to Glucose/BP) */}
                {(newVitalType === "glucose" || newVitalType === "blood_pressure") && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Context</label>
                    <select
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-slate-700 text-sm focus:border-teal-500 outline-none"
                      value={newVitalContext}
                      onChange={(e) => setNewVitalContext(e.target.value)}
                    >
                      <option value="random">Random / No Context</option>
                      <option value="fasting">Fasting (Before Breakfast)</option>
                      <option value="pre_meal">Before Meal</option>
                      <option value="post_meal">After Meal (2h)</option>
                      <option value="bedtime">Bedtime</option>
                      {newVitalType === "blood_pressure" && <option value="resting">Resting (Seated 5m)</option>}
                    </select>
                  </div>
                )}
              </div>

              <div className="p-6 bg-slate-50 flex gap-3">
                <button
                  className="flex-1 px-4 py-3 rounded-xl font-semibold text-slate-600 hover:bg-white hover:text-slate-800 border border-transparent hover:border-slate-200 transition-all"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button
                  className="flex-1 px-4 py-3 rounded-xl font-semibold bg-teal-600 text-white hover:bg-teal-700 shadow-lg shadow-teal-500/20 transition-all disabled:opacity-50 disabled:shadow-none"
                  onClick={addVital}
                  disabled={!newVitalValue || adding}
                >
                  {adding ? "Saving..." : "Save Log"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Lab upload modal */}
        {showLabModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <h2 className="text-xl font-bold text-slate-800">Upload lab report</h2>
                <button
                  type="button"
                  onClick={() => {
                    setShowLabModal(false);
                    setLabFile(null);
                    setLabError("");
                  }}
                  className="text-slate-400 hover:text-slate-600 transition-colors"
                >
                  ✕
                </button>
              </div>
              <div className="p-6 space-y-4">
                <p className="text-sm text-slate-600">
                  PDF or image (JPG, PNG, WebP), up to 8&nbsp;MB. Files are stored encrypted for your account.
                </p>
                <label className="block">
                  <span className="block text-sm font-semibold text-slate-700 mb-2">File</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                    className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-teal-50 file:text-teal-800 file:font-semibold hover:file:bg-teal-100"
                    onChange={(e) => {
                      setLabFile(e.target.files?.[0] || null);
                      setLabError("");
                    }}
                  />
                </label>
                {labError && <p className="text-sm text-red-600">{labError}</p>}
              </div>
              <div className="p-6 bg-slate-50 flex gap-3">
                <button
                  type="button"
                  className="flex-1 px-4 py-3 rounded-xl font-semibold text-slate-600 hover:bg-white hover:text-slate-800 border border-transparent hover:border-slate-200 transition-all"
                  onClick={() => {
                    setShowLabModal(false);
                    setLabFile(null);
                    setLabError("");
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="flex-1 px-4 py-3 rounded-xl font-semibold bg-teal-600 text-white hover:bg-teal-700 shadow-lg shadow-teal-500/20 transition-all disabled:opacity-50 disabled:shadow-none"
                  onClick={uploadLabReport}
                  disabled={!labFile || labUploading}
                >
                  {labUploading ? "Uploading…" : "Upload"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

