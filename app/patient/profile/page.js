"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { useLanguage } from "@/context/LanguageContext";
import PatientSidebar from "@/components/PatientSidebar";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { HistoryIcon, MonitorIcon, BabyIcon } from "@/components/Icons";
import InsuranceDropdown from "@/components/InsuranceDropdown";
import {
    newPrefId,
    insurancePoliciesFromPrefs,
    savedInsurancePoliciesList,
} from "@/lib/patientInsurancePrefs";

/** @param {Record<string, unknown>|null|undefined} p */
function childrenFromPrefs(p) {
    const arr = p?.pediatric?.children;
    if (Array.isArray(arr) && arr.length > 0) {
        return arr.map((c) => ({
            id: typeof c?.id === "string" && c.id ? c.id : newPrefId(),
            name: c?.name || "",
            dateOfBirth: c?.dateOfBirth ? String(c.dateOfBirth).slice(0, 10) : "",
        }));
    }
    const dob = p?.pediatric?.dateOfBirth;
    if (dob) {
        return [{ id: newPrefId(), name: "", dateOfBirth: String(dob).slice(0, 10) }];
    }
    return [];
}

// Icons
const UserIcon = () => (
    <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
    </svg>
);

const ArrowLeftIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
    </svg>
);

const EditIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
        <path d="m15 5 4 4" />
    </svg>
);

const PhoneIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
);

const MailIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect width="20" height="16" x="2" y="4" rx="2" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
);

const CalendarIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
        <line x1="16" x2="16" y1="2" y2="6" />
        <line x1="8" x2="8" y1="2" y2="6" />
        <line x1="3" x2="21" y1="10" y2="10" />
    </svg>
);

const HeartPulseIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        <path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" />
    </svg>
);

const LogOutIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
);

const LoaderIcon = () => (
    <svg className="icon-md animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
);

const MenuIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="4" x2="20" y1="12" y2="12" />
        <line x1="4" x2="20" y1="6" y2="6" />
        <line x1="4" x2="20" y1="18" y2="18" />
    </svg>
);

const CheckIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

export default function MyProfile() {
    const router = useRouter();
    const { data: session, status, update } = useSession();
    const { uiLanguage, chatLanguage } = useLanguage();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState({});
    const [saving, setSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [insuranceVerifyingIndex, setInsuranceVerifyingIndex] = useState(null);
    const [insuranceVerifyResult, setInsuranceVerifyResult] = useState(null);

    const [ehrDirectory, setEhrDirectory] = useState([]);
    const [ehrDirectoryLoading, setEhrDirectoryLoading] = useState(false);
    const [linkHospitalId, setLinkHospitalId] = useState("");
    const [linkIdentifier, setLinkIdentifier] = useState("");
    const [linkIdentifierSystem, setLinkIdentifierSystem] = useState("");
    const [linkConsent, setLinkConsent] = useState(false);
    const [linkSubmitting, setLinkSubmitting] = useState(false);
    const [linkError, setLinkError] = useState("");
    const [linkSuccess, setLinkSuccess] = useState("");
    const [unlinkingHid, setUnlinkingHid] = useState("");
    const [unlinkError, setUnlinkError] = useState("");
    const [dataExportError, setDataExportError] = useState("");
    const [consentExportError, setConsentExportError] = useState("");

    const patient = session?.user;
    const loading = status === "loading";

    useEffect(() => {
        if (!patient) return;
        const p = patient.preferences || {};
        const policies = insurancePoliciesFromPrefs(p);
        const kids = childrenFromPrefs(p);
        const firstPolicy = policies[0];
        setEditData({
            ...patient,
            preferences: {
                whatsappOptInAt: p.whatsappOptInAt || null,
                whatsappPhone: typeof p.whatsappPhone === "string" ? p.whatsappPhone : "",
                notifications: {
                    email: p.notifications?.email !== false,
                    sms: !!p.notifications?.sms,
                    whatsapp: !!p.notifications?.whatsapp,
                },
                consent: {
                    termsAcceptedAt: p.consent?.termsAcceptedAt || null,
                    onboardingConsentVersion: p.consent?.onboardingConsentVersion || null,
                    onboardingConsentedAt: p.consent?.onboardingConsentedAt || null,
                },
                insurance: {
                    payerId: firstPolicy?.payerId || p.insurance?.payerId || "",
                    memberId: firstPolicy?.memberId || p.insurance?.memberId || "",
                    groupNumber: firstPolicy?.groupNumber || p.insurance?.groupNumber || "",
                },
                insurancePolicies: policies,
                emergencyContact: {
                    name: p.emergencyContact?.name || "",
                    phone: p.emergencyContact?.phone || "",
                    relation: p.emergencyContact?.relation || "",
                },
                careSupport: {
                    caregiverName: p.careSupport?.caregiverName || "",
                    caregiverPhone: p.careSupport?.caregiverPhone || "",
                    preferredPharmacy: p.careSupport?.preferredPharmacy || "",
                    advanceDirectivesOnFile: !!p.careSupport?.advanceDirectivesOnFile,
                },
                pediatric: {
                    dateOfBirth: p.pediatric?.dateOfBirth
                        ? String(p.pediatric.dateOfBirth).slice(0, 10)
                        : kids[0]?.dateOfBirth || "",
                    children: kids,
                },
            },
        });
    }, [patient]);

    useEffect(() => {
        if (!patient?.id) return;
        let cancelled = false;
        setEhrDirectoryLoading(true);
        fetch("/api/hospitals")
            .then((r) => r.json())
            .then((j) => {
                if (cancelled) return;
                setEhrDirectory(Array.isArray(j?.hospitals) ? j.hospitals : []);
            })
            .catch(() => {
                if (!cancelled) setEhrDirectory([]);
            })
            .finally(() => {
                if (!cancelled) setEhrDirectoryLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [patient?.id]);

    const hospitalNameById = useMemo(() => {
        const m = new Map();
        for (const h of ehrDirectory) {
            if (h && h.id != null) m.set(String(h.id), String(h.name || h.id));
        }
        return m;
    }, [ehrDirectory]);

    const handleEhrLink = async () => {
        setLinkError("");
        setLinkSuccess("");
        if (!linkHospitalId.trim() || !linkIdentifier.trim()) {
            setLinkError("Choose a hospital and enter your record identifier (e.g. MRN).");
            return;
        }
        if (!linkConsent) {
            setLinkError("Confirm the statement below to link your record.");
            return;
        }
        setLinkSubmitting(true);
        try {
            const res = await fetch("/api/patients/ehr-link", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    hospitalId: linkHospitalId.trim(),
                    identifierValue: linkIdentifier.trim(),
                    ...(linkIdentifierSystem.trim()
                        ? { identifierSystem: linkIdentifierSystem.trim() }
                        : {}),
                }),
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (res.status === 404 && j.code === "NOT_FOUND") {
                    setLinkError("No patient record matched that identifier at this hospital.");
                } else if (j.code === "UNKNOWN_HOSPITAL") {
                    setLinkError(j.error || "This hospital is not available for linking.");
                } else {
                    setLinkError(j.error || "Could not link. Try again or contact support.");
                }
                return;
            }
            if (j.preferences) {
                await update({ preferences: j.preferences });
            }
            const label = hospitalNameById.get(linkHospitalId.trim()) || linkHospitalId;
            setLinkSuccess(`Linked: ${label}`);
            setLinkIdentifier("");
            setLinkIdentifierSystem("");
            setLinkConsent(false);
        } catch {
            setLinkError("Network error. Try again.");
        } finally {
            setLinkSubmitting(false);
        }
    };

    const handleEhrUnlink = async (hid) => {
        setUnlinkError("");
        setUnlinkingHid(hid);
        try {
            const res = await fetch(
                `/api/patients/ehr-link?hospitalId=${encodeURIComponent(hid)}`,
                { method: "DELETE", credentials: "include" }
            );
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                setUnlinkError(j.error || "Could not remove link.");
                return;
            }
            if (j.preferences) {
                await update({ preferences: j.preferences });
            }
        } catch {
            setUnlinkError("Network error. Try again.");
        } finally {
            setUnlinkingHid("");
        }
    };

    const handleLogout = async () => {
        await signOut({ callbackUrl: "/" });
    };

    const verifyInsuranceForPolicy = async (policyIndex) => {
        const prefs = isEditing ? editData.preferences : patient.preferences || {};
        const list = isEditing
            ? editData.preferences?.insurancePolicies || []
            : savedInsurancePoliciesList(prefs);
        const pol = list[policyIndex];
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

    const handleEditChange = (e) => {
        setEditData({
            ...editData,
            [e.target.name]: e.target.value
        });
    };

    const handleSaveProfile = async () => {
        setSaving(true);
        try {
            const rawPolicies = editData.preferences?.insurancePolicies || [];
            const insurancePolicies = rawPolicies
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

            const rawChildren = editData.preferences?.pediatric?.children || [];
            const children = rawChildren
                .filter(
                    (c) =>
                        String(c?.name || "").trim() ||
                        (c?.dateOfBirth && String(c.dateOfBirth).trim() !== "")
                )
                .map((c) => ({
                    id: c.id || newPrefId(),
                    name: String(c.name || "").trim() || undefined,
                    dateOfBirth:
                        c.dateOfBirth && String(c.dateOfBirth).trim() !== ""
                            ? String(c.dateOfBirth).trim()
                            : null,
                }));
            const firstDob = children.find((c) => c.dateOfBirth)?.dateOfBirth || null;

            const wa = String(editData.preferences?.whatsappPhone || "").trim();
            const preferencesPayload = {
                ...editData.preferences,
                insurance: insuranceLegacy,
                insurancePolicies,
                whatsappPhone: wa || null,
                careSupport: {
                    caregiverName: String(editData.preferences?.careSupport?.caregiverName || "").trim(),
                    caregiverPhone: String(editData.preferences?.careSupport?.caregiverPhone || "").trim(),
                    preferredPharmacy: String(editData.preferences?.careSupport?.preferredPharmacy || "").trim(),
                    advanceDirectivesOnFile: !!editData.preferences?.careSupport?.advanceDirectivesOnFile,
                },
                pediatric: {
                    ...editData.preferences?.pediatric,
                    dateOfBirth: firstDob,
                    children,
                },
            };
            const res = await fetch("/api/patients", {
                method: "PATCH",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: patient.id,
                    name: editData.name,
                    age: editData.age,
                    email: editData.email,
                    mobile: editData.mobile,
                    preferences: preferencesPayload,
                })
            });

            if (res.ok) {
                await update({
                    name: editData.name,
                    age: editData.age,
                    email: editData.email,
                    mobile: editData.mobile,
                    preferences: preferencesPayload,
                });
                setIsEditing(false);
                setSaveSuccess(true);
                setTimeout(() => setSaveSuccess(false), 3000);
            } else {
                console.error("Failed to save profile on backend.");
            }
        } catch (err) {
            console.error("Failed to save profile:", err);
        } finally {
            setSaving(false);
        }
    };

    const handleCancelEdit = () => {
        if (!patient) {
            setIsEditing(false);
            return;
        }
        const p = patient.preferences || {};
        const policies = insurancePoliciesFromPrefs(p);
        const kids = childrenFromPrefs(p);
        const firstPolicy = policies[0];
        setEditData({
            ...patient,
            preferences: {
                whatsappOptInAt: p.whatsappOptInAt || null,
                whatsappPhone: typeof p.whatsappPhone === "string" ? p.whatsappPhone : "",
                notifications: {
                    email: p.notifications?.email !== false,
                    sms: !!p.notifications?.sms,
                    whatsapp: !!p.notifications?.whatsapp,
                },
                consent: {
                    termsAcceptedAt: p.consent?.termsAcceptedAt || null,
                    onboardingConsentVersion: p.consent?.onboardingConsentVersion || null,
                    onboardingConsentedAt: p.consent?.onboardingConsentedAt || null,
                },
                insurance: {
                    payerId: firstPolicy?.payerId || p.insurance?.payerId || "",
                    memberId: firstPolicy?.memberId || p.insurance?.memberId || "",
                    groupNumber: firstPolicy?.groupNumber || p.insurance?.groupNumber || "",
                },
                insurancePolicies: policies,
                emergencyContact: {
                    name: p.emergencyContact?.name || "",
                    phone: p.emergencyContact?.phone || "",
                    relation: p.emergencyContact?.relation || "",
                },
                careSupport: {
                    caregiverName: p.careSupport?.caregiverName || "",
                    caregiverPhone: p.careSupport?.caregiverPhone || "",
                    preferredPharmacy: p.careSupport?.preferredPharmacy || "",
                    advanceDirectivesOnFile: !!p.careSupport?.advanceDirectivesOnFile,
                },
                pediatric: {
                    dateOfBirth: p.pediatric?.dateOfBirth
                        ? String(p.pediatric.dateOfBirth).slice(0, 10)
                        : kids[0]?.dateOfBirth || "",
                    children: kids,
                },
            },
        });
        setIsEditing(false);
    };

    if (loading) {
        return (
            <div className="auth-wrapper">
                <div className="auth-card">
                    <div className="empty-state">
                        <LoaderIcon />
                        <p>Loading profile...</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!patient) {
        return (
            <div className="auth-wrapper">
                <div className="auth-card">
                    <div className="auth-header">
                        <div className="auth-icon">
                            <UserIcon />
                        </div>
                        <h1>Not Logged In</h1>
                        <p>Please register or login to view your profile</p>
                    </div>

                    <button
                        onClick={() => router.push("/patient/register")}
                        className="btn btn-primary"
                        style={{ width: '100%', marginBottom: '12px' }}
                    >
                        Register / Login
                    </button>

                    <button
                        onClick={() => router.push("/")}
                        className="btn btn-secondary"
                        style={{ width: '100%' }}
                    >
                        <ArrowLeftIcon />
                        Back to home
                    </button>
                </div>
            </div>
        );
    }

    const sidebarPatient = patient
        ? {
              id: patient.id,
              name: patient.name || patient.email || "Patient",
              email: patient.email,
              mobile: patient.mobile,
          }
        : null;

    return (
        <div className="flex min-h-screen w-full items-stretch bg-slate-50 font-sans text-slate-900">
            <PatientSidebar
                patient={sidebarPatient}
                activePage="profile"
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
                <div className="profile-wrapper flex-1 w-full max-w-none px-4 pt-14 md:pt-0 sm:px-6 lg:px-8">
            <div className="profile-container profile-container--wide">
                {/* Header */}
                <div className="profile-header">
                    <button onClick={() => router.push("/")} className="profile-back-btn">
                        <ArrowLeftIcon />
                        <span>Back</span>
                    </button>
                    <h1>My Profile</h1>
                    <div style={{ width: '80px' }}></div>
                </div>

                {/* Success Message */}
                {saveSuccess && (
                    <div className="profile-success-alert">
                        <CheckIcon />
                        Profile updated successfully!
                    </div>
                )}

                {/* Profile Card */}
                <div className="profile-card">
                    {/* Avatar Section */}
                    <div className="profile-avatar-section">
                        <div className="profile-avatar-large">
                            {patient.name?.charAt(0).toUpperCase()}
                        </div>
                        <div className="profile-name-section">
                            {isEditing ? (
                                <input
                                    type="text"
                                    name="name"
                                    value={editData.name}
                                    onChange={handleEditChange}
                                    className="form-input profile-name-input"
                                    placeholder="Your name"
                                />
                            ) : (
                                <h2 className="profile-name">{patient.name}</h2>
                            )}
                            <span className="profile-status">
                                <span className="status-dot"></span>
                                Active Patient
                            </span>
                        </div>
                        {!isEditing && (
                            <button
                                className="profile-edit-btn"
                                onClick={() => setIsEditing(true)}
                            >
                                <EditIcon />
                                Edit
                            </button>
                        )}
                    </div>

                    {/* Divider */}
                    <div className="profile-divider"></div>

                    {/* Info Section */}
                    <div className="profile-info-section">
                        <nav
                            className="flex flex-wrap gap-2 mb-6 pb-4 border-b border-slate-200 sticky top-0 bg-white z-10"
                            aria-label="Profile sections"
                        >
                            {[
                                ["#profile-identity", "Identity"],
                                ["#profile-insurance", "Insurance"],
                                ["#profile-contacts", "Emergency & alerts"],
                                ["#profile-language", "Language"],
                                ["#profile-ehr", "Hospitals"],
                                ["#profile-data", "Data export"],
                            ].map(([href, label]) => (
                                <a
                                    key={href}
                                    href={href}
                                    className="text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 hover:bg-teal-100 hover:text-teal-900 transition-colors"
                                >
                                    {label}
                                </a>
                            ))}
                        </nav>

                        <h3 id="profile-identity" className="profile-section-title scroll-mt-24">
                            Personal Information
                        </h3>

                        <div className="profile-info-grid">
                            {/* Age */}
                            <div className="profile-info-item">
                                <div className="profile-info-icon">
                                    <CalendarIcon />
                                </div>
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Age</span>
                                    {isEditing ? (
                                        <input
                                            type="number"
                                            name="age"
                                            value={editData.age || ""}
                                            onChange={handleEditChange}
                                            className="form-input profile-info-input"
                                            placeholder="Your age"
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.age ? `${patient.age} years` : "Not specified"}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Children — pediatric vaccination schedule (per child) */}
                            <div className="profile-info-item col-span-full md:col-span-2">
                                <div className="profile-info-icon">
                                    <BabyIcon />
                                </div>
                                <div className="profile-info-content w-full max-w-xl">
                                    <span className="profile-info-label">Children (optional)</span>
                                    {isEditing ? (
                                        <div className="mt-2 space-y-3">
                                            {(editData.preferences?.pediatric?.children || []).map((child, idx) => (
                                                <div
                                                    key={child.id}
                                                    className="flex flex-wrap gap-2 items-end rounded-lg border border-slate-200 bg-slate-50/80 p-3"
                                                >
                                                    <div className="flex-1 min-w-[140px]">
                                                        <span className="text-xs text-slate-500 block mb-1">Name</span>
                                                        <input
                                                            type="text"
                                                            className="form-input profile-info-input w-full"
                                                            placeholder="Child name"
                                                            value={child.name || ""}
                                                            onChange={(e) => {
                                                                const next = [
                                                                    ...(editData.preferences?.pediatric?.children || []),
                                                                ];
                                                                next[idx] = { ...next[idx], name: e.target.value };
                                                                setEditData({
                                                                    ...editData,
                                                                    preferences: {
                                                                        ...editData.preferences,
                                                                        pediatric: {
                                                                            ...editData.preferences?.pediatric,
                                                                            children: next,
                                                                        },
                                                                    },
                                                                });
                                                            }}
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-xs text-slate-500 block mb-1">Date of birth</span>
                                                        <input
                                                            type="date"
                                                            className="form-input profile-info-input"
                                                            max={new Date().toISOString().slice(0, 10)}
                                                            value={child.dateOfBirth || ""}
                                                            onChange={(e) => {
                                                                const next = [
                                                                    ...(editData.preferences?.pediatric?.children || []),
                                                                ];
                                                                next[idx] = { ...next[idx], dateOfBirth: e.target.value };
                                                                setEditData({
                                                                    ...editData,
                                                                    preferences: {
                                                                        ...editData.preferences,
                                                                        pediatric: {
                                                                            ...editData.preferences?.pediatric,
                                                                            children: next,
                                                                        },
                                                                    },
                                                                });
                                                            }}
                                                        />
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() => {
                                                            const next = (
                                                                editData.preferences?.pediatric?.children || []
                                                            ).filter((_, i) => i !== idx);
                                                            setEditData({
                                                                ...editData,
                                                                preferences: {
                                                                    ...editData.preferences,
                                                                    pediatric: {
                                                                        ...editData.preferences?.pediatric,
                                                                        children: next,
                                                                    },
                                                                },
                                                            });
                                                        }}
                                                    >
                                                        Remove
                                                    </button>
                                                </div>
                                            ))}
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                onClick={() =>
                                                    setEditData({
                                                        ...editData,
                                                        preferences: {
                                                            ...editData.preferences,
                                                            pediatric: {
                                                                ...editData.preferences?.pediatric,
                                                                children: [
                                                                    ...(editData.preferences?.pediatric?.children || []),
                                                                    {
                                                                        id: newPrefId(),
                                                                        name: "",
                                                                        dateOfBirth: "",
                                                                    },
                                                                ],
                                                            },
                                                        },
                                                    })
                                                }
                                            >
                                                Add child
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="mt-1 space-y-1">
                                            {childrenFromPrefs(patient.preferences).length === 0 ? (
                                                <span className="profile-info-value">None added</span>
                                            ) : (
                                                childrenFromPrefs(patient.preferences).map((c) => (
                                                    <div key={c.id} className="profile-info-value text-sm">
                                                        {c.name ? <span className="font-medium">{c.name}</span> : <span className="text-slate-500">Child</span>}
                                                        {c.dateOfBirth
                                                            ? ` · DOB ${c.dateOfBirth}`
                                                            : ""}
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    )}
                                    <span
                                        className="profile-info-hint"
                                        style={{ fontSize: 12, color: "var(--neutral-500)", marginTop: 8, display: "block" }}
                                    >
                                        Used for pediatric immunization schedules when this account is for a parent or guardian. Add one row per child.
                                    </span>
                                </div>
                            </div>

                            {/* Mobile */}
                            <div className="profile-info-item">
                                <div className="profile-info-icon">
                                    <PhoneIcon />
                                </div>
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Mobile</span>
                                    {isEditing ? (
                                        <input
                                            type="tel"
                                            name="mobile"
                                            value={editData.mobile || ""}
                                            onChange={handleEditChange}
                                            className="form-input profile-info-input"
                                            placeholder="Your mobile number"
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.mobile || "Not specified"}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Email */}
                            <div className="profile-info-item">
                                <div className="profile-info-icon">
                                    <MailIcon />
                                </div>
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Email</span>
                                    {isEditing ? (
                                        <input
                                            type="email"
                                            name="email"
                                            value={editData.email || ""}
                                            onChange={handleEditChange}
                                            className="form-input profile-info-input"
                                            placeholder="Your email address"
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.email || "Not specified"}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Patient ID */}
                            <div className="profile-info-item">
                                <div className="profile-info-icon">
                                    <HeartPulseIcon />
                                </div>
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Patient ID</span>
                                    <span className="profile-info-value profile-id">
                                        {patient.id || "N/A"}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <h3
                            id="profile-insurance"
                            className="profile-section-title scroll-mt-24"
                            style={{ marginTop: "1.5rem" }}
                        >
                            Insurance (for verification at booking)
                        </h3>
                        <p className="text-sm text-slate-600 mb-3">
                            Optional. You can save multiple policies (e.g. primary and secondary). Each can be verified separately; verification is not a guarantee of coverage.{" "}
                            <Link href="/patient/insurance" className="font-semibold text-teal-700 hover:underline">
                                Open the Insurance page
                            </Link>{" "}
                            for a dedicated view.
                        </p>
                        <div className="space-y-4">
                            {!isEditing && savedInsurancePoliciesList(patient.preferences).length === 0 ? (
                                <p className="text-sm text-slate-500">No insurance policies saved.</p>
                            ) : null}
                            {(isEditing
                                ? editData.preferences?.insurancePolicies || []
                                : savedInsurancePoliciesList(patient.preferences)
                            ).map((pol, policyIndex) => (
                                <div
                                    key={pol.id || policyIndex}
                                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-sm font-semibold text-slate-800">
                                            Policy {policyIndex + 1}
                                        </span>
                                        {isEditing &&
                                            (editData.preferences?.insurancePolicies || []).length > 1 && (
                                                <button
                                                    type="button"
                                                    className="text-sm font-semibold text-red-600 hover:underline"
                                                    onClick={() => {
                                                        const list = [
                                                            ...(editData.preferences?.insurancePolicies || []),
                                                        ];
                                                        list.splice(policyIndex, 1);
                                                        const first = list[0];
                                                        setEditData({
                                                            ...editData,
                                                            preferences: {
                                                                ...editData.preferences,
                                                                insurancePolicies: list,
                                                                insurance: {
                                                                    payerId: first?.payerId || "",
                                                                    memberId: first?.memberId || "",
                                                                    groupNumber: first?.groupNumber || "",
                                                                },
                                                            },
                                                        });
                                                    }}
                                                >
                                                    Remove policy
                                                </button>
                                            )}
                                    </div>
                                    <div className="profile-info-grid">
                                        <div className="profile-info-item col-span-full">
                                            <div className="profile-info-content w-full max-w-md">
                                                <span className="profile-info-label">Payer / plan</span>
                                                {isEditing ? (
                                                    <InsuranceDropdown
                                                        selectedProvider={pol.payerId || ""}
                                                        onSelect={(id) => {
                                                            const list = [
                                                                ...(editData.preferences?.insurancePolicies || []),
                                                            ];
                                                            list[policyIndex] = { ...list[policyIndex], payerId: id };
                                                            const first = list[0];
                                                            setEditData({
                                                                ...editData,
                                                                preferences: {
                                                                    ...editData.preferences,
                                                                    insurancePolicies: list,
                                                                    insurance: {
                                                                        payerId: first?.payerId || "",
                                                                        memberId: first?.memberId || "",
                                                                        groupNumber: first?.groupNumber || "",
                                                                    },
                                                                },
                                                            });
                                                        }}
                                                    />
                                                ) : (
                                                    <span className="profile-info-value">
                                                        {pol.payerId || "—"}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="profile-info-item">
                                            <div className="profile-info-content">
                                                <span className="profile-info-label">Member ID</span>
                                                {isEditing ? (
                                                    <input
                                                        type="text"
                                                        className="form-input profile-info-input"
                                                        placeholder="Policy / member number"
                                                        value={pol.memberId || ""}
                                                        onChange={(e) => {
                                                            const list = [
                                                                ...(editData.preferences?.insurancePolicies || []),
                                                            ];
                                                            list[policyIndex] = {
                                                                ...list[policyIndex],
                                                                memberId: e.target.value,
                                                            };
                                                            const first = list[0];
                                                            setEditData({
                                                                ...editData,
                                                                preferences: {
                                                                    ...editData.preferences,
                                                                    insurancePolicies: list,
                                                                    insurance: {
                                                                        payerId: first?.payerId || "",
                                                                        memberId: first?.memberId || "",
                                                                        groupNumber: first?.groupNumber || "",
                                                                    },
                                                                },
                                                            });
                                                        }}
                                                    />
                                                ) : (
                                                    <span className="profile-info-value">
                                                        {pol.memberId || "—"}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="profile-info-item">
                                            <div className="profile-info-content">
                                                <span className="profile-info-label">Group number</span>
                                                {isEditing ? (
                                                    <input
                                                        type="text"
                                                        className="form-input profile-info-input"
                                                        placeholder="If applicable"
                                                        value={pol.groupNumber || ""}
                                                        onChange={(e) => {
                                                            const list = [
                                                                ...(editData.preferences?.insurancePolicies || []),
                                                            ];
                                                            list[policyIndex] = {
                                                                ...list[policyIndex],
                                                                groupNumber: e.target.value,
                                                            };
                                                            const first = list[0];
                                                            setEditData({
                                                                ...editData,
                                                                preferences: {
                                                                    ...editData.preferences,
                                                                    insurancePolicies: list,
                                                                    insurance: {
                                                                        payerId: first?.payerId || "",
                                                                        memberId: first?.memberId || "",
                                                                        groupNumber: first?.groupNumber || "",
                                                                    },
                                                                },
                                                            });
                                                        }}
                                                    />
                                                ) : (
                                                    <span className="profile-info-value">
                                                        {pol.groupNumber || "—"}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-2 items-center">
                                        <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            onClick={() => verifyInsuranceForPolicy(policyIndex)}
                                            disabled={insuranceVerifyingIndex === policyIndex}
                                        >
                                            {insuranceVerifyingIndex === policyIndex
                                                ? "Verifying…"
                                                : "Run eligibility check"}
                                        </button>
                                        {insuranceVerifyResult?.policyIndex === policyIndex &&
                                            insuranceVerifyResult?.error && (
                                                <span className="text-sm text-red-600">
                                                    {insuranceVerifyResult.error}
                                                </span>
                                            )}
                                        {insuranceVerifyResult?.policyIndex === policyIndex &&
                                            insuranceVerifyResult?.ok && (
                                                <span className="text-sm text-slate-700">
                                                    Status:{" "}
                                                    <strong>
                                                        {insuranceVerifyResult.eligibility?.status || "—"}
                                                    </strong>
                                                    {insuranceVerifyResult.eligibility?.planName
                                                        ? ` · ${insuranceVerifyResult.eligibility.planName}`
                                                        : ""}
                                                    {insuranceVerifyResult.coverageCode ===
                                                    "coverage_unconfigured"
                                                        ? " · Coverage estimate not configured for live payer"
                                                        : ""}
                                                </span>
                                            )}
                                    </div>
                                </div>
                            ))}
                            {isEditing && (
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() =>
                                        setEditData({
                                            ...editData,
                                            preferences: {
                                                ...editData.preferences,
                                                insurancePolicies: [
                                                    ...(editData.preferences?.insurancePolicies || []),
                                                    {
                                                        id: newPrefId(),
                                                        payerId: "",
                                                        memberId: "",
                                                        groupNumber: "",
                                                    },
                                                ],
                                            },
                                        })
                                    }
                                >
                                    Add policy
                                </button>
                            )}
                        </div>

                        <h3
                            id="profile-contacts"
                            className="profile-section-title scroll-mt-24"
                            style={{ marginTop: "1.5rem" }}
                        >
                            Emergency contact
                        </h3>
                        <div className="profile-info-grid">
                            <div className="profile-info-item">
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Name</span>
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            className="form-input profile-info-input"
                                            value={editData.preferences?.emergencyContact?.name || ""}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        emergencyContact: {
                                                            ...editData.preferences?.emergencyContact,
                                                            name: e.target.value,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.preferences?.emergencyContact?.name || "—"}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="profile-info-item">
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Phone</span>
                                    {isEditing ? (
                                        <input
                                            type="tel"
                                            className="form-input profile-info-input"
                                            value={editData.preferences?.emergencyContact?.phone || ""}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        emergencyContact: {
                                                            ...editData.preferences?.emergencyContact,
                                                            phone: e.target.value,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.preferences?.emergencyContact?.phone || "—"}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="profile-info-item">
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Relation</span>
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            className="form-input profile-info-input"
                                            placeholder="e.g. Spouse"
                                            value={editData.preferences?.emergencyContact?.relation || ""}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        emergencyContact: {
                                                            ...editData.preferences?.emergencyContact,
                                                            relation: e.target.value,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.preferences?.emergencyContact?.relation || "—"}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <h3 className="profile-section-title" style={{ marginTop: "1.5rem" }}>
                            Care coordination
                        </h3>
                        <p className="text-sm text-slate-600 mb-3">
                            Optional details that care workflows and reminders can use. Not shared outside your account except as you authorize.
                        </p>
                        <div className="profile-info-grid">
                            <div className="profile-info-item">
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Caregiver name</span>
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            className="form-input profile-info-input"
                                            value={editData.preferences?.careSupport?.caregiverName || ""}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        careSupport: {
                                                            ...editData.preferences?.careSupport,
                                                            caregiverName: e.target.value,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.preferences?.careSupport?.caregiverName || "—"}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="profile-info-item">
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Caregiver phone</span>
                                    {isEditing ? (
                                        <input
                                            type="tel"
                                            className="form-input profile-info-input"
                                            value={editData.preferences?.careSupport?.caregiverPhone || ""}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        careSupport: {
                                                            ...editData.preferences?.careSupport,
                                                            caregiverPhone: e.target.value,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.preferences?.careSupport?.caregiverPhone || "—"}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="profile-info-item">
                                <div className="profile-info-content">
                                    <span className="profile-info-label">Preferred pharmacy</span>
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            className="form-input profile-info-input"
                                            placeholder="Name or address"
                                            value={editData.preferences?.careSupport?.preferredPharmacy || ""}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        careSupport: {
                                                            ...editData.preferences?.careSupport,
                                                            preferredPharmacy: e.target.value,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                    ) : (
                                        <span className="profile-info-value">
                                            {patient.preferences?.careSupport?.preferredPharmacy || "—"}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="profile-info-item">
                                <div className="profile-info-content">
                                    {isEditing ? (
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={!!editData.preferences?.careSupport?.advanceDirectivesOnFile}
                                                onChange={(e) =>
                                                    setEditData({
                                                        ...editData,
                                                        preferences: {
                                                            ...editData.preferences,
                                                            careSupport: {
                                                                ...editData.preferences?.careSupport,
                                                                advanceDirectivesOnFile: e.target.checked,
                                                            },
                                                        },
                                                    })
                                                }
                                            />
                                            <span className="profile-info-label">Advance directives on file (self-reported)</span>
                                        </label>
                                    ) : (
                                        <>
                                            <span className="profile-info-label">Advance directives on file</span>
                                            <span className="profile-info-value">
                                                {patient.preferences?.careSupport?.advanceDirectivesOnFile ? "Yes" : "—"}
                                            </span>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <h3 className="profile-section-title" style={{ marginTop: "1.5rem" }}>
                            Care preferences
                        </h3>
                        <p className="text-sm text-slate-600 mb-3">
                            Control reminders and consent for coordination through medbot (email reminders respect these flags).
                        </p>
                        <div className="profile-info-grid">
                            {isEditing ? (
                                <>
                                    <label className="profile-info-item cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="mt-1 mr-2"
                                            checked={editData.preferences?.notifications?.email !== false}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        notifications: {
                                                            ...editData.preferences?.notifications,
                                                            email: e.target.checked,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                        <span className="profile-info-content">
                                            <span className="profile-info-label">Email appointment reminders</span>
                                            <span className="text-sm text-slate-500">Recommended</span>
                                        </span>
                                    </label>
                                    <label className="profile-info-item cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="mt-1 mr-2"
                                            checked={!!editData.preferences?.notifications?.sms}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        notifications: {
                                                            ...editData.preferences?.notifications,
                                                            sms: e.target.checked,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                        <span className="profile-info-content">
                                            <span className="profile-info-label">SMS notifications</span>
                                            <span className="text-sm text-slate-500">When SMS is enabled for your account</span>
                                        </span>
                                    </label>
                                    <label className="profile-info-item cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="mt-1 mr-2"
                                            checked={!!editData.preferences?.notifications?.whatsapp}
                                            onChange={(e) => {
                                                const on = e.target.checked;
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        notifications: {
                                                            ...editData.preferences?.notifications,
                                                            whatsapp: on,
                                                        },
                                                        whatsappOptInAt: on
                                                            ? new Date().toISOString()
                                                            : null,
                                                    },
                                                });
                                            }}
                                        />
                                        <span className="profile-info-content">
                                            <span className="profile-info-label">WhatsApp notifications</span>
                                            <span className="text-sm text-slate-500">
                                                If empty, WhatsApp uses your account mobile. Set a different number below when needed.
                                            </span>
                                        </span>
                                    </label>
                                    <div className="profile-info-item col-span-full">
                                        <div className="profile-info-content max-w-md">
                                            <span className="profile-info-label">WhatsApp number (optional)</span>
                                            <input
                                                type="tel"
                                                className="form-input profile-info-input mt-1"
                                                placeholder="Same as mobile if left blank"
                                                value={editData.preferences?.whatsappPhone || ""}
                                                onChange={(e) =>
                                                    setEditData({
                                                        ...editData,
                                                        preferences: {
                                                            ...editData.preferences,
                                                            whatsappPhone: e.target.value,
                                                        },
                                                    })
                                                }
                                            />
                                        </div>
                                    </div>
                                    <label className="profile-info-item cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="mt-1 mr-2"
                                            checked={!!editData.preferences?.consent?.termsAcceptedAt}
                                            onChange={(e) =>
                                                setEditData({
                                                    ...editData,
                                                    preferences: {
                                                        ...editData.preferences,
                                                        consent: {
                                                            ...editData.preferences?.consent,
                                                            termsAcceptedAt: e.target.checked
                                                                ? new Date().toISOString()
                                                                : null,
                                                        },
                                                    },
                                                })
                                            }
                                        />
                                        <span className="profile-info-content">
                                            <span className="profile-info-label">Terms for care coordination</span>
                                            <span className="text-sm text-slate-500">
                                                I agree to use medbot for scheduling and non-emergency coordination.
                                            </span>
                                        </span>
                                    </label>
                                </>
                            ) : (
                                <>
                                    <div className="profile-info-item">
                                        <div className="profile-info-content">
                                            <span className="profile-info-label">Email reminders</span>
                                            <span className="profile-info-value">
                                                {patient.preferences?.notifications?.email === false ? "Off" : "On"}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="profile-info-item">
                                        <div className="profile-info-content">
                                            <span className="profile-info-label">SMS notifications</span>
                                            <span className="profile-info-value">
                                                {patient.preferences?.notifications?.sms ? "On" : "Off"}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="profile-info-item">
                                        <div className="profile-info-content">
                                            <span className="profile-info-label">WhatsApp notifications</span>
                                            <span className="profile-info-value">
                                                {patient.preferences?.notifications?.whatsapp ? "On" : "Off"}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="profile-info-item">
                                        <div className="profile-info-content">
                                            <span className="profile-info-label">WhatsApp number</span>
                                            <span className="profile-info-value">
                                                {patient.preferences?.whatsappPhone
                                                    ? String(patient.preferences.whatsappPhone)
                                                    : "Same as mobile"}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="profile-info-item">
                                        <div className="profile-info-content">
                                            <span className="profile-info-label">Coordination terms</span>
                                            <span className="profile-info-value">
                                                {patient.preferences?.consent?.termsAcceptedAt
                                                    ? "Accepted"
                                                    : "Not accepted"}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="profile-info-item">
                                        <div className="profile-info-content">
                                            <span className="profile-info-label">Registration consent</span>
                                            <span className="profile-info-value">
                                                {patient.preferences?.consent?.onboardingConsentedAt
                                                    ? `Version ${patient.preferences?.consent?.onboardingConsentVersion || "—"}`
                                                    : "Not recorded"}
                                            </span>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        <h3
                            id="profile-language"
                            className="profile-section-title scroll-mt-24"
                            style={{ marginTop: "1.5rem" }}
                        >
                            Language
                        </h3>
                        <p className="text-sm text-slate-600 mb-4">
                            UI language: <strong>{uiLanguage}</strong> · Chat language:{" "}
                            <strong>{chatLanguage}</strong>
                        </p>

                        <h3 id="profile-ehr" className="profile-section-title scroll-mt-24">
                            Linked hospitals
                        </h3>
                        <p className="text-sm text-slate-600 mb-3">
                            Link your medbot account to a hospital record so we can show EHR-backed
                            information (for example on Medical records). Linking is read-only on our
                            side; we store the hospital&apos;s patient reference in your profile
                            preferences.
                        </p>
                        <div className="rounded-xl border border-slate-200 bg-white p-4 mb-4 text-sm text-slate-700 space-y-3">
                            <p className="font-semibold text-slate-800">Link a hospital</p>
                            {ehrDirectoryLoading ? (
                                <p className="text-slate-500">Loading hospitals…</p>
                            ) : ehrDirectory.length === 0 ? (
                                <p className="text-slate-500">
                                    No hospitals are configured for linking in this environment.
                                </p>
                            ) : (
                                <>
                                    <div className="flex flex-col gap-2 max-w-md">
                                        <label className="text-xs font-medium text-slate-600" htmlFor="ehr-link-hospital">
                                            Hospital
                                        </label>
                                        <select
                                            id="ehr-link-hospital"
                                            className="form-input"
                                            value={linkHospitalId}
                                            onChange={(e) => setLinkHospitalId(e.target.value)}
                                        >
                                            <option value="">Select hospital</option>
                                            {ehrDirectory.map((h) => (
                                                <option key={String(h.id)} value={String(h.id)}>
                                                    {h.name || h.id}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="flex flex-col gap-2 max-w-md">
                                        <label className="text-xs font-medium text-slate-600" htmlFor="ehr-link-id">
                                            Record identifier
                                        </label>
                                        <input
                                            id="ehr-link-id"
                                            type="text"
                                            className="form-input"
                                            placeholder="e.g. MRN or hospital patient number"
                                            value={linkIdentifier}
                                            onChange={(e) => setLinkIdentifier(e.target.value)}
                                            autoComplete="off"
                                        />
                                    </div>
                                    <div className="flex flex-col gap-2 max-w-md">
                                        <label
                                            className="text-xs font-medium text-slate-600"
                                            htmlFor="ehr-link-system"
                                        >
                                            Identifier system (optional)
                                        </label>
                                        <input
                                            id="ehr-link-system"
                                            type="text"
                                            className="form-input"
                                            placeholder="FHIR identifier system URI, if your hospital requires it"
                                            value={linkIdentifierSystem}
                                            onChange={(e) => setLinkIdentifierSystem(e.target.value)}
                                            autoComplete="off"
                                        />
                                    </div>
                                    <label className="flex gap-2 items-start cursor-pointer max-w-xl">
                                        <input
                                            type="checkbox"
                                            className="mt-1"
                                            checked={linkConsent}
                                            onChange={(e) => setLinkConsent(e.target.checked)}
                                        />
                                        <span className="text-sm text-slate-700">
                                            I authorize medbot to store this hospital&apos;s patient
                                            reference in my account so the app can retrieve my
                                            records from that hospital where clinically appropriate
                                            and permitted by my consents.
                                        </span>
                                    </label>
                                    {linkError && (
                                        <p className="text-sm text-red-600" role="alert">
                                            {linkError}
                                        </p>
                                    )}
                                    {linkSuccess && (
                                        <p className="text-sm text-teal-800" role="status">
                                            {linkSuccess}
                                        </p>
                                    )}
                                    <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        onClick={handleEhrLink}
                                        disabled={
                                            linkSubmitting ||
                                            !linkHospitalId.trim() ||
                                            !linkIdentifier.trim() ||
                                            !linkConsent
                                        }
                                    >
                                        {linkSubmitting ? "Linking…" : "Link hospital record"}
                                    </button>
                                </>
                            )}
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 mb-4 text-sm text-slate-700">
                            <p className="font-semibold text-slate-800 mb-2">Your linked records</p>
                            {patient.preferences?.ehr?.patientRefsByHospital &&
                            typeof patient.preferences.ehr.patientRefsByHospital === "object" &&
                            !Array.isArray(patient.preferences.ehr.patientRefsByHospital) &&
                            Object.keys(patient.preferences.ehr.patientRefsByHospital).length > 0 ? (
                                <ul className="space-y-3">
                                    {Object.entries(patient.preferences.ehr.patientRefsByHospital).map(
                                        ([hid, ref]) => {
                                            const name = hospitalNameById.get(hid) || hid;
                                            const refStr =
                                                typeof ref === "object" && ref?.reference
                                                    ? String(ref.reference)
                                                    : JSON.stringify(ref);
                                            return (
                                                <li
                                                    key={hid}
                                                    className="border-b border-slate-200 last:border-0 pb-3 last:pb-0"
                                                >
                                                    <div className="flex flex-wrap gap-2 items-center justify-between">
                                                        <span className="font-medium text-slate-800">
                                                            {name}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            className="text-sm font-semibold text-red-700 hover:underline disabled:opacity-50"
                                                            disabled={unlinkingHid === hid}
                                                            onClick={() => handleEhrUnlink(hid)}
                                                        >
                                                            {unlinkingHid === hid ? "Removing…" : "Remove link"}
                                                        </button>
                                                    </div>
                                                    <details className="mt-1">
                                                        <summary className="cursor-pointer text-xs text-slate-500">
                                                            Technical details
                                                        </summary>
                                                        <p className="mt-1 font-mono text-xs text-slate-600 break-all">
                                                            {hid}: {refStr}
                                                        </p>
                                                    </details>
                                                </li>
                                            );
                                        }
                                    )}
                                </ul>
                            ) : (
                                <p className="text-slate-500">No hospital links yet.</p>
                            )}
                            {unlinkError && (
                                <p className="text-sm text-red-600 mt-2" role="alert">
                                    {unlinkError}
                                </p>
                            )}
                        </div>

                        <h3 id="profile-data" className="profile-section-title scroll-mt-24">
                            Your data
                        </h3>
                        <p className="text-sm text-slate-600 mb-3">
                            Download a copy of your profile or consent history. Profile export is
                            limited to 10 downloads per hour.
                        </p>
                        <div className="flex flex-col gap-2">
                            <div className="flex flex-wrap gap-3 items-center">
                                <Link
                                    href="/patient/consent"
                                    className="text-sm font-semibold text-teal-700 hover:underline"
                                >
                                    Review / update consents
                                </Link>
                                <span className="text-slate-300">|</span>
                                <button
                                    type="button"
                                    className="text-sm font-semibold text-teal-700 hover:underline"
                                    onClick={async () => {
                                        setDataExportError("");
                                        try {
                                            const res = await fetch("/api/patient/profile-export", {
                                                credentials: "include",
                                            });
                                            if (!res.ok) {
                                                let msg = "Export failed";
                                                try {
                                                    const j = await res.json();
                                                    if (j.error) msg = j.error;
                                                    if (res.status === 429 && j.retryAfter != null) {
                                                        msg = `${msg} Retry in about ${j.retryAfter}s.`;
                                                    }
                                                } catch {
                                                    /* use default */
                                                }
                                                setDataExportError(msg);
                                                return;
                                            }
                                            const text = await res.text();
                                            const blob = new Blob([text], { type: "application/json" });
                                            const url = URL.createObjectURL(blob);
                                            const a = document.createElement("a");
                                            a.href = url;
                                            a.download = `medbot-profile-${patient.id?.slice(0, 8) || "export"}.json`;
                                            a.click();
                                            URL.revokeObjectURL(url);
                                        } catch (e) {
                                            setDataExportError(e?.message || "Could not export");
                                        }
                                    }}
                                >
                                    Download profile JSON
                                </button>
                                <span className="text-slate-300">|</span>
                                <button
                                    type="button"
                                    className="text-sm font-semibold text-teal-700 hover:underline"
                                    onClick={async () => {
                                        setConsentExportError("");
                                        try {
                                            const res = await fetch("/api/patient/consent-audit", {
                                                credentials: "include",
                                            });
                                            const j = await res.json();
                                            if (!res.ok) {
                                                setConsentExportError(j.error || "Failed");
                                                return;
                                            }
                                            const blob = new Blob([JSON.stringify(j, null, 2)], {
                                                type: "application/json",
                                            });
                                            const url = URL.createObjectURL(blob);
                                            const a = document.createElement("a");
                                            a.href = url;
                                            a.download = "consent-audit.json";
                                            a.click();
                                            URL.revokeObjectURL(url);
                                        } catch (e) {
                                            setConsentExportError(
                                                e?.message || "Could not download consent history"
                                            );
                                        }
                                    }}
                                >
                                    Download consent history
                                </button>
                            </div>
                            {dataExportError && (
                                <p className="text-sm text-red-600" role="alert">
                                    {dataExportError}
                                </p>
                            )}
                            {consentExportError && (
                                <p className="text-sm text-red-600" role="alert">
                                    {consentExportError}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Edit Actions */}
                    {isEditing && (
                        <div className="profile-edit-actions">
                            <button
                                className="btn btn-secondary"
                                onClick={handleCancelEdit}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={handleSaveProfile}
                                disabled={saving}
                            >
                                {saving ? (
                                    <>
                                        <LoaderIcon />
                                        Saving...
                                    </>
                                ) : (
                                    <>
                                        <CheckIcon />
                                        Save Changes
                                    </>
                                )}
                            </button>
                        </div>
                    )}
                </div>

                {/* Quick Actions */}
                <div className="profile-actions-card">
                    <h3 className="profile-section-title">Quick Actions</h3>
                    <div className="profile-actions-grid">
                        <button
                            className="profile-action-btn"
                            onClick={() => router.push("/patient/history")}
                        >
                            <span className="profile-action-icon history text-teal-600" aria-hidden>
                                <HistoryIcon />
                            </span>
                            <span>View History</span>
                        </button>
                        <button
                            className="profile-action-btn"
                            onClick={() => router.push("/patient/monitor")}
                        >
                            <span className="profile-action-icon monitor text-teal-600" aria-hidden>
                                <MonitorIcon />
                            </span>
                            <span>Health Monitor</span>
                        </button>
                        <button
                            className="profile-action-btn logout"
                            onClick={handleLogout}
                        >
                            <LogOutIcon />
                            <span>Logout</span>
                        </button>
                    </div>
                </div>

                {/* Footer */}
                <div className="profile-footer">
                    <p>medbot © 2026</p>
                </div>
            </div>
                </div>
            </main>
        </div>
    );
}
