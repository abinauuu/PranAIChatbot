"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import PatientSidebar from "@/components/PatientSidebar";
import { MenuIcon } from "@/components/Icons";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import {
    getRequiredTermsVersion,
    getRequiredClinicalConsentVersion,
    patientMeetsMandatoryConsent,
    patientMeetsTermsConsent,
} from "@/lib/termsConsent";
import { mergeUserPreferences } from "@/lib/mergeUserPreferences";
import TermsAndPrivacyModal from "@/components/TermsAndPrivacyModal";

function safePostAuthPath(redirect) {
    if (!redirect || typeof redirect !== "string") return null;
    const t = redirect.trim();
    if (!t.startsWith("/") || t.startsWith("//")) return null;
    return t;
}

function formatConsentWhen(iso) {
    if (iso == null || typeof iso !== "string" || !iso.trim()) return null;
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return null;
        return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    } catch {
        return null;
    }
}

const LoaderIcon = () => (
    <svg className="icon-md animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
);

function patientForSidebar(session) {
    if (!session?.user?.id) return null;
    return {
        id: session.user.id,
        name: session.user.name || session.user.email || "Patient",
        email: session.user.email,
        mobile: session.user.mobile,
    };
}

function PatientConsentContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirect = searchParams.get("redirect");
    const { data: session, status, update } = useSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();

    const [consentAccepted, setConsentAccepted] = useState(false);
    const [treatmentAccepted, setTreatmentAccepted] = useState(false);
    const [recordsUseAccepted, setRecordsUseAccepted] = useState(false);
    const [communicationsOptIn, setCommunicationsOptIn] = useState(false);
    const [signature, setSignature] = useState("");
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [showTermsModal, setShowTermsModal] = useState(false);

    const legalName =
        status === "authenticated" && session?.user ? String(session.user.name || "").trim() : "";
    const prefs = session?.user?.preferences;
    const consentOk = patientMeetsMandatoryConsent(prefs);
    const termsAlreadyOk = patientMeetsTermsConsent(prefs);
    const clinicalVersion = getRequiredClinicalConsentVersion();

    useEffect(() => {
        if (status === "loading") return;
        if (status === "unauthenticated" || !session?.user?.id) {
            router.replace("/patient/register");
        }
    }, [status, session?.user?.id, router]);

    if (status === "loading") {
        return (
            <div className="auth-wrapper">
                <div className="auth-card">
                    <div className="empty-state">
                        <LoaderIcon />
                        <p>Loading…</p>
                    </div>
                </div>
            </div>
        );
    }

    if (status === "unauthenticated" || !session?.user?.id) {
        return (
            <div className="auth-wrapper">
                <div className="auth-card">
                    <div className="empty-state">
                        <LoaderIcon />
                        <p>Redirecting…</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!legalName) {
        const sidebarPatient = patientForSidebar(session);
        return (
            <div className="flex min-h-screen w-full items-stretch bg-slate-50 font-sans text-slate-900">
                <PatientSidebar
                    patient={sidebarPatient}
                    activePage="consent"
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                />
                <main className="flex flex-1 flex-col min-h-0 py-4 sm:py-6 lg:py-8 px-0 transition-all duration-300 w-full min-w-0 max-w-none">
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(true)}
                        className="md:hidden fixed top-4 left-4 z-110 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                        aria-label="Open menu"
                    >
                        <MenuIcon />
                    </button>
                    <div className="flex-1 w-full max-w-none px-4 pt-14 md:pt-0 sm:px-6 lg:px-8">
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 w-full max-w-none">
                            <h1 className="text-xl font-bold text-slate-800 mb-2">Name required</h1>
                            <p className="text-slate-600 text-sm mb-4">
                                Add your full name in your profile before you can record consent.
                            </p>
                            <Link href="/patient/profile" className="btn btn-primary inline-block">
                                Go to profile
                            </Link>
                        </div>
                    </div>
                </main>
            </div>
        );
    }

    if (consentOk) {
        const c = prefs?.consent && typeof prefs.consent === "object" ? prefs.consent : {};
        const sidebarPatient = patientForSidebar(session);
        const termsWhen = formatConsentWhen(c.onboardingConsentedAt ?? c.termsAcceptedAt);
        const treatmentWhen = formatConsentWhen(c.treatmentConsentedAt);
        const recordsWhen = formatConsentWhen(c.recordsUseConsentedAt);
        const commsWhen = formatConsentWhen(c.communicationsConsentedAt);

        return (
            <div className="flex min-h-screen w-full items-stretch bg-slate-50 font-sans text-slate-900">
                <PatientSidebar
                    patient={sidebarPatient}
                    activePage="consent"
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                />
                <main className="flex flex-1 flex-col min-h-0 py-4 sm:py-6 lg:py-8 px-0 transition-all duration-300 w-full min-w-0 max-w-none">
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(true)}
                        className="md:hidden fixed top-4 left-4 z-110 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                        aria-label="Open menu"
                    >
                        <MenuIcon />
                    </button>
                    <div className="flex-1 w-full max-w-none px-4 pt-14 md:pt-0 sm:px-6 lg:px-8">
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 lg:p-10 w-full max-w-none">
                            <h1 className="text-2xl font-bold text-slate-900 mb-1">Terms & consent</h1>
                            <p className="text-sm text-slate-500 mb-6">
                                Terms version: <strong>{getRequiredTermsVersion()}</strong>
                                <span className="mx-2">·</span>
                                Clinical notices: <strong>{clinicalVersion}</strong>
                            </p>

                            <p className="text-sm text-teal-800 bg-teal-50 border border-teal-100 rounded-xl px-4 py-3 mb-6">
                                Your consent is on file and matches the current policy versions. You can review the
                                legal text any time below.
                            </p>

                            <dl className="text-sm text-slate-600 space-y-3 mb-6 border border-slate-100 rounded-xl p-4 bg-slate-50/80">
                                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                                    <dt className="text-slate-500">Terms of Service</dt>
                                    <dd className="text-slate-800 font-medium">{termsWhen ?? "—"}</dd>
                                </div>
                                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                                    <dt className="text-slate-500">Treatment / telehealth notice</dt>
                                    <dd className="text-slate-800 font-medium">{treatmentWhen ?? "—"}</dd>
                                </div>
                                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                                    <dt className="text-slate-500">Health information use</dt>
                                    <dd className="text-slate-800 font-medium">{recordsWhen ?? "—"}</dd>
                                </div>
                                {commsWhen ? (
                                    <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                                        <dt className="text-slate-500">Optional communications</dt>
                                        <dd className="text-slate-800 font-medium">{commsWhen}</dd>
                                    </div>
                                ) : null}
                            </dl>

                            <button
                                type="button"
                                onClick={() => setShowTermsModal(true)}
                                className="w-full mb-6 py-3 px-4 rounded-xl border-2 border-slate-200 bg-white text-slate-800 font-semibold text-sm hover:border-teal-400 hover:bg-teal-50/50 transition-colors"
                            >
                                View full Terms of Service &amp; Privacy Policy
                            </button>

                            <div className="text-center space-y-2">
                                <Link href="/patient/profile" className="block text-sm text-slate-500 hover:text-teal-600">
                                    Consent history (profile)
                                </Link>
                                <Link href="/" className="block text-sm text-slate-400 hover:text-teal-600">
                                    Back to home
                                </Link>
                            </div>

                            <TermsAndPrivacyModal
                                open={showTermsModal}
                                onClose={() => setShowTermsModal(false)}
                                version={getRequiredTermsVersion()}
                            />
                        </div>
                    </div>
                </main>
            </div>
        );
    }

    const handleSubmit = async () => {
        setError("");
        if (!termsAlreadyOk && !consentAccepted) {
            setError("You must agree to the Terms of Service.");
            return;
        }
        if (!treatmentAccepted || !recordsUseAccepted) {
            setError("Treatment and health information use consents are required.");
            return;
        }
        if (!signature.trim()) {
            setError("Please sign by typing your full name.");
            return;
        }
        if (signature.trim().toLowerCase() !== legalName.toLowerCase()) {
            setError("Signature must match your full name.");
            return;
        }

        const ts = new Date().toISOString();
        const version = getRequiredTermsVersion();
        const prev = prefs?.consent && typeof prefs.consent === "object" ? prefs.consent : {};
        const consentSlice = {
            ...prev,
            ...(termsAlreadyOk
                ? {}
                : {
                      onboardingConsentVersion: version,
                      onboardingConsentedAt: ts,
                      termsAcceptedAt: ts,
                  }),
            onboardingSignedName: signature.trim(),
            treatmentConsentVersion: clinicalVersion,
            treatmentConsentedAt: ts,
            recordsUseConsentVersion: clinicalVersion,
            recordsUseConsentedAt: ts,
            ...(communicationsOptIn
                ? { communicationsConsentVersion: clinicalVersion, communicationsConsentedAt: ts }
                : {
                      communicationsConsentVersion: null,
                      communicationsConsentedAt: null,
                  }),
        };

        setIsLoading(true);
        try {
            const res = await fetch("/api/patients", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: session.user.id,
                    preferences: { consent: consentSlice },
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || "Could not save consent");
            }

            const nextPreferences = mergeUserPreferences(prefs, { consent: consentSlice });
            await update({ preferences: nextPreferences });

            const dest = safePostAuthPath(redirect) || "/patient/profile";
            router.push(dest);
            router.refresh();
        } catch (e) {
            setError(e.message || "Something went wrong");
        } finally {
            setIsLoading(false);
        }
    };

    const sidebarPatient = patientForSidebar(session);

    return (
        <div className="flex min-h-screen w-full items-stretch bg-slate-50 font-sans text-slate-900">
            <PatientSidebar
                patient={sidebarPatient}
                activePage="consent"
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
            />
            <main className="flex flex-1 flex-col min-h-0 py-4 sm:py-6 lg:py-8 px-0 transition-all duration-300 w-full min-w-0 max-w-none">
                <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    className="md:hidden fixed top-4 left-4 z-110 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                    aria-label="Open menu"
                >
                    <MenuIcon />
                </button>
                <div className="flex-1 w-full max-w-none px-4 pt-14 md:pt-0 sm:px-6 lg:px-8">
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 lg:p-10 w-full max-w-none">
                <h1 className="text-2xl font-bold text-slate-900 mb-1">Terms & consent</h1>
                <p className="text-sm text-slate-500 mb-6">
                    Terms version: <strong>{getRequiredTermsVersion()}</strong>
                    <span className="mx-2">·</span>
                    Clinical notices: <strong>{clinicalVersion}</strong>
                </p>

                {termsAlreadyOk ? (
                    <p className="text-sm text-teal-800 bg-teal-50 border border-teal-100 rounded-xl px-4 py-3 mb-4">
                        Your Terms of Service acceptance is already on file. Please confirm the clinical consents below.
                    </p>
                ) : null}

                <p className="text-sm text-slate-600 leading-relaxed mb-4">
                    Open the full{" "}
                    <strong className="text-slate-800">Terms of Service &amp; Privacy Policy</strong> using the button below
                    before you accept and sign.
                </p>

                {!termsAlreadyOk ? (
                    <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-transparent hover:bg-slate-50 hover:border-slate-200 transition-all group mb-4">
                        <div className="relative flex items-center">
                            <input
                                type="checkbox"
                                checked={consentAccepted}
                                onChange={(e) => setConsentAccepted(e.target.checked)}
                                className="peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-slate-300 transition-all checked:border-teal-500 checked:bg-teal-500"
                            />
                            <svg
                                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none opacity-0 peer-checked:opacity-100 text-white"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="4"
                            >
                                <polyline points="20 6 9 17 4 12" />
                            </svg>
                        </div>
                        <span className="text-sm text-slate-600 leading-relaxed">
                            I have read and agree to the <strong>Terms of Service</strong> and{" "}
                            <strong>Privacy Policy</strong>.
                        </span>
                    </label>
                ) : null}

                <div className="bg-amber-50 p-5 rounded-xl border border-amber-100 text-xs text-slate-700 leading-relaxed mb-4">
                    <p className="font-bold text-slate-900 mb-2 text-sm">Treatment & services</p>
                    <p>
                        I consent to receive non-emergency medical guidance and care coordination through this platform,
                        understanding it does not replace in-person emergency care.
                    </p>
                </div>
                <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-slate-200 mb-4">
                    <input
                        type="checkbox"
                        checked={treatmentAccepted}
                        onChange={(e) => setTreatmentAccepted(e.target.checked)}
                        className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-600"
                    />
                    <span className="text-sm text-slate-600">
                        I agree to the <strong>treatment / telehealth services</strong> notice (v {clinicalVersion}).
                    </span>
                </label>

                <div className="bg-slate-50 p-5 rounded-xl border border-slate-200 text-xs text-slate-700 leading-relaxed mb-4">
                    <p className="font-bold text-slate-900 mb-2 text-sm">Use of health information</p>
                    <p>
                        I authorize use and disclosure of my health information as described in the Privacy Policy to
                        operate scheduling, reminders, EHR links you enable, and care coordination.
                    </p>
                </div>
                <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-slate-200 mb-4">
                    <input
                        type="checkbox"
                        checked={recordsUseAccepted}
                        onChange={(e) => setRecordsUseAccepted(e.target.checked)}
                        className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-600"
                    />
                    <span className="text-sm text-slate-600">
                        I agree to the <strong>health information use</strong> notice (v {clinicalVersion}).
                    </span>
                </label>

                <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-dashed border-slate-200 mb-4">
                    <input
                        type="checkbox"
                        checked={communicationsOptIn}
                        onChange={(e) => setCommunicationsOptIn(e.target.checked)}
                        className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-600"
                    />
                    <span className="text-sm text-slate-600">
                        <strong>Optional:</strong> Send me product updates and wellness tips by email/SMS where I have
                        channels enabled.
                    </span>
                </label>

                <button
                    type="button"
                    onClick={() => setShowTermsModal(true)}
                    className="w-full mb-6 py-3 px-4 rounded-xl border-2 border-slate-200 bg-white text-slate-800 font-semibold text-sm hover:border-teal-400 hover:bg-teal-50/50 transition-colors"
                >
                    View full Terms of Service &amp; Privacy Policy
                </button>

                <div className="space-y-2 mb-6">
                    <label className="text-sm font-semibold text-slate-700 ml-1">Digital signature</label>
                    <input
                        type="text"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-slate-800 placeholder-slate-400 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 outline-none"
                        placeholder="Type your full name to sign"
                        value={signature}
                        onChange={(e) => setSignature(e.target.value)}
                    />
                    <p className="text-xs text-slate-500 ml-1">
                        Type <strong>&quot;{legalName}&quot;</strong> exactly.
                    </p>
                </div>

                {error ? <p className="text-sm text-red-600 mb-4">{error}</p> : null}

                <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={isLoading}
                    className="w-full bg-teal-600 hover:bg-teal-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg disabled:opacity-70 flex items-center justify-center gap-2"
                >
                    {isLoading ? (
                        <>
                            <LoaderIcon /> Saving…
                        </>
                    ) : (
                        "Save consent"
                    )}
                </button>

                <div className="mt-6 text-center space-y-2">
                    <Link href="/patient/profile" className="block text-sm text-slate-500 hover:text-teal-600">
                        Consent history (profile)
                    </Link>
                    <Link href="/" className="block text-sm text-slate-400 hover:text-teal-600">
                        Back to home
                    </Link>
                </div>

                <TermsAndPrivacyModal
                    open={showTermsModal}
                    onClose={() => setShowTermsModal(false)}
                    version={getRequiredTermsVersion()}
                />
                    </div>
                </div>
            </main>
        </div>
    );
}

export default function PatientConsentPage() {
    return (
        <Suspense
            fallback={
                <div className="auth-wrapper">
                    <div className="auth-card">
                        <div className="empty-state">
                            <LoaderIcon />
                            <p>Loading…</p>
                        </div>
                    </div>
                </div>
            }
        >
            <PatientConsentContent />
        </Suspense>
    );
}
