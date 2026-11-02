"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import PatientSidebar from "@/components/PatientSidebar";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { MenuIcon, ArrowLeftIcon, PlusIcon } from "@/components/Icons";

const cred = { credentials: "include" };

const emptyState = () => ({
  onboarding: {
    profileReviewed: false,
    insuranceReviewed: false,
    emergencyContactAdded: false,
  },
  preOperative: {
    procedureDate: "",
    npoNotes: "",
    medsToHold: "",
  },
  medications: {
    homeList: "",
    dischargeList: "",
  },
  cancerSupport: {
    careTeamNotes: "",
    questionsForOncologist: "",
  },
});

export default function PatientCarePlansPage() {
  const router = useRouter();
  const { update } = useSession();
  const { patient, status } = usePatientFromSession();
  const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
  const [cw, setCw] = useState(emptyState);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/patient/care-workflows", cred);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "load failed");
      const base = emptyState();
      const incoming = data.careWorkflows && typeof data.careWorkflows === "object" ? data.careWorkflows : {};
      setCw({
        onboarding: { ...base.onboarding, ...incoming.onboarding },
        preOperative: { ...base.preOperative, ...incoming.preOperative },
        medications: { ...base.medications, ...incoming.medications },
        cancerSupport: { ...base.cancerSupport, ...incoming.cancerSupport },
      });
    } catch {
      setCw(emptyState());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status !== "authenticated" || !patient?.id) return;
    load();
  }, [status, patient?.id, load]);

  const save = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      const res = await fetch("/api/patient/care-workflows", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ careWorkflows: cw }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "save failed");
      if (data.preferences && typeof data.preferences === "object") {
        await update({ preferences: data.preferences });
      }
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2500);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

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

  return (
    <div className="flex min-h-screen w-full bg-slate-50 text-slate-900">
      <PatientSidebar
        patient={sidebarPatient}
        activePage="care"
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
            onClick={() => router.push("/patient/chronic")}
            className="flex items-center gap-2 text-teal-700 mb-4"
          >
            <ArrowLeftIcon />
            Back to chronic care
          </button>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Your care plans and checklists</h1>
          <p className="text-slate-600 mb-6 text-sm">
            Use this page as your own checklist and notes—before a procedure, for your medicines, and for cancer-related
            visits. When you save, medbot can take these notes into account in chat. This is not a substitute for your
            clinicians or emergency care.
          </p>

          {loading ? (
            <p className="text-slate-500 text-sm">Loading your saved notes…</p>
          ) : (
            <div className="space-y-8">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-lg mb-3">Getting started</h2>
                <div className="space-y-2 text-sm">
                  {[
                    ["profileReviewed", "My profile is reviewed and up to date"],
                    ["insuranceReviewed", "My insurance cards and coverage are reviewed"],
                    ["emergencyContactAdded", "I have added an emergency contact"],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!cw.onboarding[key]}
                        onChange={(e) =>
                          setCw((p) => ({
                            ...p,
                            onboarding: { ...p.onboarding, [key]: e.target.checked },
                          }))
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-lg mb-3">Before a procedure</h2>
                <label className="block text-sm mb-2">
                  <span className="text-slate-600">Procedure date, if you know it (optional)</span>
                  <input
                    type="date"
                    className="mt-1 w-full form-input"
                    value={cw.preOperative.procedureDate || ""}
                    onChange={(e) =>
                      setCw((p) => ({
                        ...p,
                        preOperative: { ...p.preOperative, procedureDate: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className="block text-sm mb-2">
                  <span className="text-slate-600">Fasting or eating instructions from your care team</span>
                  <textarea
                    className="mt-1 w-full form-input min-h-[72px]"
                    value={cw.preOperative.npoNotes || ""}
                    onChange={(e) =>
                      setCw((p) => ({
                        ...p,
                        preOperative: { ...p.preOperative, npoNotes: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  <span className="text-slate-600">Medicines to stop or change before surgery (only if your team told you)</span>
                  <textarea
                    className="mt-1 w-full form-input min-h-[72px]"
                    value={cw.preOperative.medsToHold || ""}
                    onChange={(e) =>
                      setCw((p) => ({
                        ...p,
                        preOperative: { ...p.preOperative, medsToHold: e.target.value },
                      }))
                    }
                  />
                </label>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-lg mb-3">Your medicines</h2>
                <label className="block text-sm mb-2">
                  <span className="text-slate-600">Medicines you take at home (name, dose, how often)</span>
                  <textarea
                    className="mt-1 w-full form-input min-h-[96px]"
                    value={cw.medications.homeList || ""}
                    onChange={(e) =>
                      setCw((p) => ({
                        ...p,
                        medications: { ...p.medications, homeList: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  <span className="text-slate-600">Changes after a hospital stay, if any</span>
                  <textarea
                    className="mt-1 w-full form-input min-h-[96px]"
                    value={cw.medications.dischargeList || ""}
                    onChange={(e) =>
                      setCw((p) => ({
                        ...p,
                        medications: { ...p.medications, dischargeList: e.target.value },
                      }))
                    }
                  />
                </label>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-lg mb-3">Cancer care visits</h2>
                <p className="text-xs text-slate-500 mb-3">
                  For appointments, tests, and questions. Always confirm treatment decisions with your oncology team.
                </p>
                <label className="block text-sm mb-2">
                  <span className="text-slate-600">Notes from your care team or navigator</span>
                  <textarea
                    className="mt-1 w-full form-input min-h-[80px]"
                    value={cw.cancerSupport.careTeamNotes || ""}
                    onChange={(e) =>
                      setCw((p) => ({
                        ...p,
                        cancerSupport: { ...p.cancerSupport, careTeamNotes: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className="block text-sm">
                  <span className="text-slate-600">Questions for your next visit</span>
                  <textarea
                    className="mt-1 w-full form-input min-h-[80px]"
                    value={cw.cancerSupport.questionsForOncologist || ""}
                    onChange={(e) =>
                      setCw((p) => ({
                        ...p,
                        cancerSupport: { ...p.cancerSupport, questionsForOncologist: e.target.value },
                      }))
                    }
                  />
                </label>
              </section>

              <div className="rounded-2xl border border-teal-100 bg-teal-50/80 p-5">
                <h2 className="font-semibold text-lg mb-2 flex items-center gap-2">
                  <PlusIcon />
                  Vaccinations
                </h2>
                <p className="text-sm text-slate-700 mb-3">
                  When your clinician recommends a vaccine, you can book your next dose here.
                </p>
                <button
                  type="button"
                  className="btn btn-primary text-sm"
                  onClick={() => router.push("/patient/appointments/book")}
                >
                  Book appointment
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn btn-primary" disabled={saving} onClick={save}>
                  {saving ? "Saving…" : "Save my notes"}
                </button>
                {savedOk && <span className="text-sm text-teal-700">Saved.</span>}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
