"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import PatientPortalLayout from "@/components/PatientPortalLayout";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { MenuIcon, ShieldIcon } from "@/components/Icons";
import InsuranceDropdown from "@/components/InsuranceDropdown";
import { mergeUserPreferences } from "@/lib/mergeUserPreferences";
import {
  newPrefId,
  insurancePoliciesFromPrefs,
} from "@/lib/patientInsurancePrefs";
import { useLanguage } from "@/context/LanguageContext";

export default function PatientInsurancePage() {
  const router = useRouter();
  const { t } = useLanguage();
  const { data: session, status, update } = useSession();
  const user = session?.user;
  const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
  const [policies, setPolicies] = useState(
    /** @type {{ id: string; payerId: string; memberId: string; groupNumber: string }[]} */ ([])
  );
  const [hydrated, setHydrated] = useState(false);
  const loadedForUserId = useRef(/** @type {string|null} */ (null));
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [insuranceVerifyingIndex, setInsuranceVerifyingIndex] = useState(/** @type {number|null} */ (null));
  const [insuranceVerifyResult, setInsuranceVerifyResult] = useState(null);

  useEffect(() => {
    if (status === "loading") return;
    if (status !== "authenticated" || !user?.id) {
      loadedForUserId.current = null;
      router.push("/patient/register?redirect=/patient/insurance");
      return;
    }
    if (loadedForUserId.current !== user.id) {
      loadedForUserId.current = user.id;
      setPolicies(insurancePoliciesFromPrefs(user.preferences || {}));
    }
    setHydrated(true);
  }, [status, user?.id, user?.preferences, router]);

  const updatePolicyRow = useCallback((policyIndex, partial) => {
    setPolicies((prev) => {
      const list = [...prev];
      list[policyIndex] = { ...list[policyIndex], ...partial };
      return list;
    });
  }, []);

  const verifyInsuranceForPolicy = async (policyIndex) => {
    const pol = policies[policyIndex];
    const payerId = pol?.payerId || "";
    const memberId = pol?.memberId || "";
    const groupNumber = pol?.groupNumber || "";
    if (!payerId.trim() || !memberId.trim()) {
      setInsuranceVerifyResult({
        policyIndex,
        error: "Add payer ID and member ID for this policy first.",
      });
      return;
    }
    setInsuranceVerifyingIndex(policyIndex);
    setInsuranceVerifyResult(null);
    try {
      const res = await fetch("/api/insurance/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payerId: payerId.trim(),
          memberId: memberId.trim(),
          groupNumber: groupNumber.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInsuranceVerifyResult({ policyIndex, error: data.error || "Verification failed" });
        return;
      }
      setInsuranceVerifyResult({ policyIndex, ...data });
    } catch {
      setInsuranceVerifyResult({ policyIndex, error: "Network error" });
    } finally {
      setInsuranceVerifyingIndex(null);
    }
  };

  const handleSave = async () => {
    if (!user?.id) return;
    setSaving(true);
    setSaveSuccess(false);
    try {
      const insurancePolicies = policies
        .filter(
          (row) =>
            String(row?.payerId || "").trim() ||
            String(row?.memberId || "").trim() ||
            String(row?.groupNumber || "").trim()
        )
        .map((row) => ({
          id: row.id || newPrefId(),
          payerId: String(row.payerId || "").trim(),
          memberId: String(row.memberId || "").trim(),
          groupNumber: String(row.groupNumber || "").trim() || undefined,
        }));
      const firstPol = insurancePolicies[0];
      const insuranceLegacy = firstPol
        ? {
            payerId: firstPol.payerId,
            memberId: firstPol.memberId,
            groupNumber: firstPol.groupNumber || "",
          }
        : { payerId: "", memberId: "", groupNumber: "" };

      const prefsSlice = { insurance: insuranceLegacy, insurancePolicies };
      const res = await fetch("/api/patients", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: user.id,
          name: user.name,
          age: user.age,
          email: user.email,
          mobile: user.mobile,
          preferences: prefsSlice,
        }),
      });
      if (res.ok) {
        const merged = mergeUserPreferences(user.preferences || {}, prefsSlice);
        await update({
          name: user.name,
          age: user.age,
          email: user.email,
          mobile: user.mobile,
          preferences: merged,
        });
        setPolicies(insurancePoliciesFromPrefs(merged));
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      }
    } catch {
      /* ignore */
    } finally {
      setSaving(false);
    }
  };

  const sidebarPatient = user
    ? {
        id: user.id,
        name: user.name || user.email || "Patient",
        email: user.email,
        mobile: user.mobile,
      }
    : null;

  if (status === "loading" || !hydrated) {
    return (
      <PatientPortalLayout
        patient={sidebarPatient}
        activePage="insurance"
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        showMobileMenuButton={false}
      >
        <main className="appointments-content-area">
          <p className="text-slate-500 text-sm">Loading…</p>
        </main>
      </PatientPortalLayout>
    );
  }

  if (!user?.id) {
    return null;
  }

  return (
    <PatientPortalLayout
      patient={sidebarPatient}
      activePage="insurance"
      sidebarOpen={sidebarOpen}
      setSidebarOpen={setSidebarOpen}
      showMobileMenuButton={false}
    >
      <main className="appointments-content-area">
        <header className="flex flex-wrap items-center gap-3 mb-6">
          <button
            type="button"
            className="sidebar-icon-btn lg:hidden shrink-0"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <MenuIcon />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <ShieldIcon /> {t("nav_insurance")}
            </h1>
            <p className="text-sm text-slate-500">
              Save plans and member IDs for booking. You can verify each policy; verification is not a guarantee of coverage.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
            <Link href="/patient/profile#profile-insurance" className="btn btn-secondary btn-sm">
              Also in profile
            </Link>
            <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={handleSave}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </header>

        {saveSuccess && (
          <div className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
            Insurance details saved.
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm space-y-4">
          {policies.map((pol, policyIndex) => (
            <div
              key={pol.id || policyIndex}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800">Policy {policyIndex + 1}</span>
                {policies.length > 1 && (
                  <button
                    type="button"
                    className="text-sm font-semibold text-red-600 hover:underline"
                    onClick={() => {
                      setPolicies((prev) => {
                        const list = [...prev];
                        list.splice(policyIndex, 1);
                        return list.length ? list : [{ id: newPrefId(), payerId: "", memberId: "", groupNumber: "" }];
                      });
                    }}
                  >
                    Remove policy
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <span className="text-xs font-medium text-slate-600 block mb-1">Payer / plan</span>
                  <InsuranceDropdown
                    selectedProvider={pol.payerId || ""}
                    onSelect={(id) => updatePolicyRow(policyIndex, { payerId: id })}
                  />
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-600 block mb-1">Member ID</span>
                  <input
                    type="text"
                    className="form-input w-full"
                    placeholder="Policy / member number"
                    value={pol.memberId || ""}
                    onChange={(e) => updatePolicyRow(policyIndex, { memberId: e.target.value })}
                  />
                </div>
                <div>
                  <span className="text-xs font-medium text-slate-600 block mb-1">Group number</span>
                  <input
                    type="text"
                    className="form-input w-full"
                    placeholder="If applicable"
                    value={pol.groupNumber || ""}
                    onChange={(e) => updatePolicyRow(policyIndex, { groupNumber: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => verifyInsuranceForPolicy(policyIndex)}
                  disabled={insuranceVerifyingIndex === policyIndex}
                >
                  {insuranceVerifyingIndex === policyIndex ? "Verifying…" : "Run eligibility check"}
                </button>
                {insuranceVerifyResult?.policyIndex === policyIndex && insuranceVerifyResult?.error && (
                  <span className="text-sm text-red-600">{insuranceVerifyResult.error}</span>
                )}
                {insuranceVerifyResult?.policyIndex === policyIndex && insuranceVerifyResult?.ok && (
                  <span className="text-sm text-slate-700">
                    Status: <strong>{insuranceVerifyResult.eligibility?.status || "—"}</strong>
                    {insuranceVerifyResult.eligibility?.planName ? ` · ${insuranceVerifyResult.eligibility.planName}` : ""}
                    {insuranceVerifyResult.coverageCode === "coverage_unconfigured"
                      ? " · Coverage estimate not configured for live payer"
                      : ""}
                  </span>
                )}
              </div>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              setPolicies((prev) => [
                ...prev,
                { id: newPrefId(), payerId: "", memberId: "", groupNumber: "" },
              ])
            }
          >
            Add policy
          </button>
        </div>
      </main>
    </PatientPortalLayout>
  );
}
