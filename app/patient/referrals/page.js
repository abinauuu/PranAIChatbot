"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PatientPortalLayout from "@/components/PatientPortalLayout";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { normalizeSpecialtySlug } from "@/lib/specialtySlug";
import { MenuIcon, StethoscopeIcon } from "@/components/Icons";

const cred = { credentials: "include" };

function bookHref(referralId, specialty) {
    const slug = normalizeSpecialtySlug(specialty);
    const q = new URLSearchParams({ specialty: slug, referralId });
    return `/patient/appointments/book?${q.toString()}`;
}

export default function PatientReferralsPage() {
    const router = useRouter();
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [referrals, setReferrals] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (status === "loading") return;
        if (status === "unauthenticated" || !patient?.id) {
            router.push("/patient/register");
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch(
                    `/api/referrals?patientId=${encodeURIComponent(patient.id)}`,
                    cred
                );
                const data = res.ok ? await res.json() : [];
                if (!cancelled) setReferrals(Array.isArray(data) ? data : []);
            } catch {
                if (!cancelled) setReferrals([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [status, patient?.id, router]);

    return (
        <PatientPortalLayout
            patient={patient}
            activePage="referrals"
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
                    <div>
                        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                            <StethoscopeIcon /> Specialist referrals
                        </h1>
                        <p className="text-sm text-slate-500">
                            Book a visit for referrals from your care team.
                        </p>
                    </div>
                </header>

                <div className="max-w-3xl mx-auto w-full">
                    {loading ? (
                        <p className="text-slate-500 text-sm">Loading referrals…</p>
                    ) : referrals.length === 0 ? (
                        <div className="space-y-8">
                            <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-4 text-slate-700">
                                <p className="font-medium text-slate-900">No referrals yet</p>
                                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                                    When your doctor sends a specialist referral, it will appear as a card below with a{" "}
                                    <span className="font-semibold text-slate-800">Book appointment</span> action. You can
                                    also start a specialist booking anytime from the link at the end.
                                </p>
                            </div>

                            <div>
                                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-4">
                                    How it works
                                </h2>
                                <div className="relative space-y-0 pl-2">
                                    <div
                                        className="absolute left-[15px] top-3 bottom-3 w-0.5 bg-slate-200"
                                        aria-hidden
                                    />
                                    {[
                                        {
                                            title: "Your doctor creates a referral",
                                            body: "From your chart they choose a specialty and reason. You will see it here.",
                                        },
                                        {
                                            title: "You book the visit",
                                            body: "Open the referral card and book with the right specialist context.",
                                        },
                                        {
                                            title: "Attend your appointment",
                                            body: "The referral status updates after you complete scheduling.",
                                        },
                                    ].map((step, i) => (
                                        <div key={step.title} className="relative flex gap-4 pb-8 last:pb-0">
                                            <div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white bg-teal-100 text-xs font-bold text-teal-800 shadow-sm">
                                                {i + 1}
                                            </div>
                                            <div className="pt-0.5 min-w-0">
                                                <p className="font-semibold text-slate-900 text-sm">{step.title}</p>
                                                <p className="text-sm text-slate-600 mt-1 leading-relaxed">{step.body}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-3">
                                    Example layout
                                </h2>
                                <p className="text-xs text-slate-500 mb-4">
                                    Placeholder — your real referrals will look like this.
                                </p>
                                <ul className="space-y-3 opacity-80">
                                    <li className="rounded-xl border border-dashed border-slate-300 bg-white p-5">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <p className="font-semibold text-slate-500 capitalize">
                                                    Cardiology
                                                </p>
                                                <p className="text-xs text-slate-400 mt-1">
                                                    · Status: <span className="font-medium">pending</span>
                                                </p>
                                                <p className="text-sm text-slate-400 mt-2 italic">
                                                    Reason for referral appears here…
                                                </p>
                                            </div>
                                            <span className="rounded-lg bg-slate-100 text-slate-400 text-sm font-semibold px-4 py-2 border border-slate-200">
                                                Book appointment
                                            </span>
                                        </div>
                                    </li>
                                    <li className="rounded-xl border border-dashed border-slate-300 bg-white p-5">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <p className="font-semibold text-slate-500 capitalize">
                                                    Dermatology
                                                </p>
                                                <p className="text-xs text-slate-400 mt-1">
                                                    · Status: <span className="font-medium">booked</span>
                                                </p>
                                            </div>
                                            <span className="text-xs text-emerald-600/70 bg-emerald-50/80 px-2 py-1 rounded border border-emerald-100">
                                                Booked
                                            </span>
                                        </div>
                                    </li>
                                </ul>
                            </div>

                            <div className="rounded-xl border border-teal-100 bg-teal-50/60 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <p className="text-sm text-teal-900">
                                    Need a visit without a referral on file?
                                </p>
                                <Link
                                    href="/patient/appointments/book"
                                    className="inline-flex justify-center rounded-lg bg-teal-600 text-white text-sm font-semibold px-4 py-2 hover:bg-teal-700 shrink-0"
                                >
                                    Book a specialist visit
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <ul className="space-y-4">
                            {referrals.map((r) => (
                                <li
                                    key={r.id}
                                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <p className="font-semibold text-slate-900 capitalize">
                                                {r.specialty?.replace(/-/g, " ") || "Specialist"}
                                            </p>
                                            <p className="text-xs text-slate-500 mt-1">
                                                {r.date
                                                    ? new Date(r.date).toLocaleDateString()
                                                    : ""}{" "}
                                                · Status:{" "}
                                                <span className="font-medium text-slate-700">
                                                    {r.status}
                                                </span>
                                            </p>
                                            {r.reason ? (
                                                <p className="text-sm text-slate-600 mt-2">{r.reason}</p>
                                            ) : null}
                                            {r.referringDoctorName ? (
                                                <p className="text-xs text-slate-400 mt-1">
                                                    From: {r.referringDoctorName}
                                                </p>
                                            ) : null}
                                        </div>
                                        <div className="flex flex-col gap-2 items-end">
                                            {r.status === "pending" ? (
                                                <Link
                                                    href={bookHref(r.id, r.specialty)}
                                                    className="rounded-lg bg-teal-600 text-white text-sm font-semibold px-4 py-2 hover:bg-teal-700"
                                                >
                                                    Book appointment
                                                </Link>
                                            ) : (
                                                <span className="text-xs text-emerald-700 bg-emerald-50 px-2 py-1 rounded">
                                                    Booked
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </main>
        </PatientPortalLayout>
    );
}
