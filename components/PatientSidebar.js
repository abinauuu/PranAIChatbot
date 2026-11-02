"use client";

import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
    MenuIcon, HeartPulseIcon, HistoryIcon, ProfileIcon, CalendarIcon,
    BrainIcon, MonitorIcon, SyringeIcon, HospitalIcon, FileTextIcon,
    UserIcon, LogOutIcon, LoginIcon, PillIcon, RibbonIcon, BabyIcon,
    PlusIcon, MessageCircleIcon, ShieldIcon,
} from "./Icons";
import { useState, useEffect, useCallback, Fragment } from "react";
import EmergencyModal from "./EmergencyModal";
import { useLanguage } from "@/context/LanguageContext";
import {
    PATIENT_SIDEBAR_SECTIONS,
    patientSidebarItemHighlight,
    patientSidebarItemMatchesActive,
} from "@/lib/patientSidebarSchema";

function SidebarNavIcon({ name }) {
    switch (name) {
        case "MessageCircle":
            return <MessageCircleIcon />;
        case "Hospital":
            return <HospitalIcon />;
        case "History":
            return <HistoryIcon />;
        case "Profile":
            return <ProfileIcon />;
        case "Calendar":
            return <CalendarIcon />;
        case "Shield":
            return <ShieldIcon />;
        case "SpecialistChat":
            return (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                </svg>
            );
        case "Syringe":
            return <SyringeIcon />;
        case "Brain":
            return <BrainIcon />;
        case "Plus":
            return <PlusIcon />;
        case "Monitor":
            return <MonitorIcon />;
        case "HeartPulse":
            return <HeartPulseIcon />;
        case "Pill":
            return <PillIcon />;
        case "FileText":
            return <FileTextIcon />;
        case "Recovery":
            return (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                </svg>
            );
        case "User":
            return <UserIcon />;
        default:
            return null;
    }
}

export default function PatientSidebar({ patient, sidebarOpen, setSidebarOpen, activePage }) {
    const router = useRouter();
    const { t } = useLanguage();
    const [showEmergency, setShowEmergency] = useState(false);
    const [showLogoutParams, setShowLogoutParams] = useState(false);
    const [hasCancerPlan, setHasCancerPlan] = useState(false);
    const [hasMaternalPlan, setHasMaternalPlan] = useState(false);

    const checkMaternalPlan = useCallback(async (patientId) => {
        try {
            const res = await fetch(`/api/maternal-care?patientId=${patientId}`);
            if (res.ok) {
                const data = await res.json();
                if (data && data.deliveryDate) {
                    setHasMaternalPlan(true);
                }
            }
        } catch (error) {
            console.error("Failed to check maternal plan:", error);
        }
    }, []);

    const checkCancerPlan = useCallback(async (patientId) => {
        try {
            const res = await fetch(`/api/cancer-care?patientId=${patientId}`);
            if (res.ok) {
                const data = await res.json();
                if (data && data.diagnosis) {
                    setHasCancerPlan(true);
                }
            }
        } catch (error) {
            console.error("Failed to check cancer plan:", error);
        }
    }, []);

    useEffect(() => {
        if (!patient?.id) return;
        const pid = patient.id;
        const run = () => {
            checkCancerPlan(pid);
            checkMaternalPlan(pid);
        };
        let idleId;
        let timeoutId;
        if (typeof requestIdleCallback !== "undefined") {
            idleId = requestIdleCallback(run, { timeout: 4000 });
        } else {
            timeoutId = setTimeout(run, 1);
        }
        return () => {
            if (idleId != null && typeof cancelIdleCallback !== "undefined") {
                cancelIdleCallback(idleId);
            }
            if (timeoutId != null) clearTimeout(timeoutId);
        };
    }, [patient?.id, checkCancerPlan, checkMaternalPlan]);

    const handleLogout = () => {
        setShowLogoutParams(true);
    };

    const confirmLogout = async () => {
        localStorage.removeItem("patient");
        await signOut({ callbackUrl: "/" });
    };

    const goToOpenChat = () => {
        setSidebarOpen(false);
        router.push("/chat");
    };

    const goToVisitAssistant = () => {
        setSidebarOpen(false);
        router.push("/chat?triage=1");
    };

    /** Close mobile drawer before navigating so the new page is visible (rail is z-index 100). */
    const navigatePatient = (path) => {
        if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
            setSidebarOpen(false);
        }
        router.push(path);
    };

    return (
        <aside className={`sidebar patient-portal-sidebar flex flex-col ${sidebarOpen ? 'open' : ''}`}>
            {/* Same Sidebar Content */}
            <div className="sidebar-collapsed-actions">
                <button className="sidebar-icon-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
                    <MenuIcon />
                </button>
                <button type="button" className="sidebar-icon-btn" onClick={goToOpenChat} title={t("nav_open_chat")}>
                    <MessageCircleIcon />
                </button>
                <button type="button" className="sidebar-icon-btn" onClick={goToVisitAssistant} title={t("nav_visit_assistant")}>
                    <HospitalIcon />
                </button>
            </div>

            <div className="sidebar-header">
                <div className="sidebar-brand">
                    <div className="sidebar-brand-icon"><HeartPulseIcon /></div>
                    <span className="sidebar-brand-text">medbot</span>
                </div>
                <button className="sidebar-icon-btn" onClick={() => setSidebarOpen(!sidebarOpen)}>
                    <MenuIcon />
                </button>
            </div>

            <div className="sidebar-user-section">
                {patient ? (
                    <div className="sidebar-user-card">
                        <div className="sidebar-user-avatar">{patient.name?.charAt(0).toUpperCase()}</div>
                        <div className="sidebar-user-info">
                            <span className="sidebar-user-name">{patient.name}</span>
                            <span className="sidebar-user-status">Patient</span>
                        </div>
                    </div>
                ) : (
                    <div className="sidebar-user-card">
                        <div className="sidebar-user-avatar bg-gray-200 text-gray-500">?</div>
                        <div className="sidebar-user-info">
                            <span className="sidebar-user-name">Guest</span>
                            <span className="sidebar-user-status">Please Login</span>
                        </div>
                    </div>
                )}
            </div>

            <nav className="sidebar-nav min-h-0 flex-1 overflow-y-auto">
                {PATIENT_SIDEBAR_SECTIONS.map((section, sectionIndex) => (
                    <Fragment key={section.id}>
                        <div
                            className="sidebar-nav-label"
                            style={sectionIndex > 0 ? { marginTop: "16px" } : undefined}
                        >
                            {section.label}
                        </div>
                        {section.items.map((item) => {
                            const rowActive = patientSidebarItemMatchesActive(item, activePage);
                            const tealHighlight = patientSidebarItemHighlight(item, activePage);
                            const label = item.labelKey ? t(item.labelKey) : item.label;
                            const navClass = [
                                "sidebar-nav-item",
                                rowActive ? "active" : "",
                                tealHighlight ? "sidebar-nav-item-highlight active" : "",
                                item.className || "",
                            ]
                                .filter(Boolean)
                                .join(" ");

                            const onActivate = () => {
                                if (item.action === "open-chat") {
                                    goToOpenChat();
                                    return;
                                }
                                if (item.action === "visit-assistant") {
                                    goToVisitAssistant();
                                    return;
                                }
                                if (item.href) navigatePatient(item.href);
                            };

                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    className={navClass}
                                    onClick={onActivate}
                                    title={item.labelKey ? t(item.labelKey) : item.label}
                                >
                                    <SidebarNavIcon name={item.icon} /> {label}
                                </button>
                            );
                        })}
                    </Fragment>
                ))}

                {(hasCancerPlan || hasMaternalPlan) && (
                    <>
                        <div className="sidebar-nav-label" style={{ marginTop: "16px" }}>
                            Your programs
                        </div>
                        {hasCancerPlan && (
                            <button
                                type="button"
                                className={`sidebar-nav-item ${activePage === "cancer-care" ? "active" : ""} text-pink-600 font-medium`}
                                onClick={() => navigatePatient("/patient/cancer-care")}
                            >
                                <RibbonIcon />
                                Cancer care plan
                            </button>
                        )}
                        {hasMaternalPlan && (
                            <button
                                type="button"
                                className={`sidebar-nav-item ${activePage === "maternal-health" ? "active" : ""} text-purple-600 font-medium`}
                                onClick={() => navigatePatient("/patient/maternal-health")}
                            >
                                <BabyIcon />
                                Maternal health
                            </button>
                        )}
                    </>
                )}
            </nav>

            <div className="sidebar-footer mt-auto">
                {/* 🚨 SOS BUTTON */}
                <button
                    onClick={() => setShowEmergency(true)}
                    className="w-full mb-4 bg-red-100 hover:bg-red-200 text-red-700 border border-red-200 font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 animate-pulse transition-colors"
                >
                    <div className="w-2 h-2 bg-red-600 rounded-full animate-ping"></div>
                    SOS / Emergency
                </button>

                {patient ? (
                    <button className="w-full flex items-center justify-center gap-3 p-3 rounded-xl bg-white/10 hover:bg-red-500/20 text-white/80 hover:text-red-300 border border-white/10 hover:border-red-500/30 transition-all duration-200 mt-2 font-semibold text-sm" onClick={handleLogout}>
                        <LogOutIcon /> <span>Logout</span>
                    </button>
                ) : (
                    <button
                        type="button"
                        className="w-full btn btn-primary flex items-center justify-center gap-2"
                        onClick={() => navigatePatient("/patient/register")}
                    >
                        <LoginIcon /> <span>Login / Register</span>
                    </button>
                )}
            </div>

            {/* Emergency Modal */}
            <EmergencyModal
                isOpen={showEmergency}
                onClose={() => setShowEmergency(false)}
            />

            {/* Logout Confirmation Modal */}
            {showLogoutParams && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-6 text-center">
                            <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
                                <LogOutIcon className="w-8 h-8 text-red-500" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-800 mb-2">Sign Out?</h3>
                            <p className="text-slate-500 text-sm mb-6">Are you sure you want to log out of your account?</p>

                            <div className="flex gap-3">
                                <button
                                    onClick={() => setShowLogoutParams(false)}
                                    className="flex-1 px-4 py-2.5 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmLogout}
                                    className="flex-1 px-4 py-2.5 rounded-xl font-semibold bg-red-500 text-white hover:bg-red-600 shadow-lg shadow-red-500/30 transition-all"
                                >
                                    Logout
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </aside>
    );
}

