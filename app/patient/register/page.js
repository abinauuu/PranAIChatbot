"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { getRequiredTermsVersion } from "@/lib/termsConsent";
import TermsAndPrivacyModal from "@/components/TermsAndPrivacyModal";

// --- Icons ---
const UserPlusIcon = () => (
    <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <line x1="19" y1="8" x2="19" y2="14" />
        <line x1="22" y1="11" x2="16" y2="11" />
    </svg>
);

const LoaderIcon = () => (
    <svg className="icon-md animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
);

const ArrowRightIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14" />
        <path d="m12 5 7 7-7 7" />
    </svg>
);

const ArrowLeftIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5" />
        <path d="m12 19-7-7 7-7" />
    </svg>
);

const AlertCircleIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
);

// --- Steps Checklist ---
const STEPS = [
    { id: 1, label: "Personal Details" },
    { id: 2, label: "Medical History" },
    { id: 3, label: "Terms & Consent" }
];

/** Internal path only — avoids open redirects */
function safePostAuthPath(redirect) {
    if (!redirect || typeof redirect !== "string") return null;
    const t = redirect.trim();
    if (!t.startsWith("/") || t.startsWith("//")) return null;
    return t;
}

function PatientRegisterContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirect = searchParams.get("redirect");

    // Views: 'roles' | 'auth'
    const [view, setView] = useState("roles");
    // Auth Mode: 'register' | 'login'
    const [authMode, setAuthMode] = useState("register");

    // Registration States
    const [step, setStep] = useState(1);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [pendingBooking, setPendingBooking] = useState(null);
    const [showTermsModal, setShowTermsModal] = useState(false);

    // Login State
    const [loginMobile, setLoginMobile] = useState("");
    const [loginPassword, setLoginPassword] = useState("");
    const [loginError, setLoginError] = useState("");

    // Registration Form Stats
    const [formData, setFormData] = useState({
        // Step 1
        name: "",
        age: "",
        mobile: "",
        password: "", // 🔒 New Password Field
        email: "",
        // Step 2 (Medical History)
        conditions: [],
        allergies: "", // comma separated string
        surgeries: "", // comma separated string
        // Step 3 (Consent)
        consentAccepted: false,
        consentTreatment: false,
        consentRecordsUse: false,
        consentCommunicationsOptIn: false,
        signature: ""
    });

    useEffect(() => {
        const auth = searchParams.get("auth");
        if (auth === "login" || auth === "register") {
            setView("auth");
            setAuthMode(auth === "login" ? "login" : "register");
        }
    }, [searchParams]);

    useEffect(() => {
        const stored = localStorage.getItem("pendingBooking");
        if (stored) {
            setPendingBooking(JSON.parse(stored));
        }
    }, []);

    useEffect(() => {
        try {
            const raw = sessionStorage.getItem("careAgentPrefill");
            if (!raw) return;
            const o = JSON.parse(raw);
            if (o && typeof o === "object") {
                setFormData((prev) => ({
                    ...prev,
                    ...(typeof o.name === "string" && o.name.trim() ? { name: o.name.trim() } : {}),
                    ...(typeof o.mobile === "string" && o.mobile.trim() ? { mobile: o.mobile.trim() } : {}),
                    ...(typeof o.email === "string" && o.email.trim() ? { email: o.email.trim() } : {}),
                }));
            }
            sessionStorage.removeItem("careAgentPrefill");
        } catch {
            /* ignore */
        }
    }, []);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value
        }));
    };

    const toggleCondition = (condition) => {
        setFormData(prev => {
            const current = prev.conditions || [];
            if (current.includes(condition)) {
                return { ...prev, conditions: current.filter(c => c !== condition) };
            } else {
                return { ...prev, conditions: [...current, condition] };
            }
        });
    };

    const validateStep = (currentStep) => {
        setError("");
        if (currentStep === 1) {
            if (!formData.name.trim() || !formData.mobile.trim() || !formData.password.trim()) {
                setError("Name, Mobile Number, and Password are required.");
                return false;
            }
            if (formData.password.length < 6) {
                setError("Password must be at least 6 characters.");
                return false;
            }
        }
        if (currentStep === 3) {
            if (!formData.consentAccepted) {
                setError("You must agree to the Terms of Service.");
                return false;
            }
            if (!formData.consentTreatment || !formData.consentRecordsUse) {
                setError("Treatment and health information consents are required.");
                return false;
            }
            if (!formData.signature.trim()) {
                setError("Please sign by typing your full name.");
                return false;
            }
            if (formData.signature.toLowerCase() !== formData.name.toLowerCase()) {
                setError("Signature must match your full name.");
                return false;
            }
        }
        return true;
    };

    const handleNext = () => {
        if (validateStep(step)) {
            setStep(prev => prev + 1);
        }
    };

    const handleBack = () => {
        setStep(prev => prev - 1);
        setError("");
    };

    const handleSubmit = async () => {
        if (!validateStep(3)) return;
        setIsLoading(true);

        try {
            // Prepare payload
            const payload = {
                name: formData.name,
                age: formData.age,
                mobile: formData.mobile,
                password: formData.password, // 🔒 Send Password
                email: formData.email,
                medicalHistory: {
                    chronicConditions: formData.conditions,
                    allergies: formData.allergies ? formData.allergies.split(",").map(s => s.trim()) : [],
                    surgeries: formData.surgeries ? formData.surgeries.split(",").map(s => ({ name: s.trim(), type: "Reported during onboarding" })) : []
                },
                consent: {
                    accepted: true,
                    treatmentAccepted: true,
                    recordsUseAccepted: true,
                    communicationsOptIn: formData.consentCommunicationsOptIn === true,
                    signedBy: formData.signature,
                    version: getRequiredTermsVersion(),
                    timestamp: new Date().toISOString()
                }
            };

            const response = await fetch("/api/patients", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                const msg = errData.error || "Registration failed";
                if (response.status === 409) {
                    setAuthMode("login");
                    setLoginMobile(formData.mobile.trim());
                    setLoginPassword("");
                    setLoginError(msg);
                    setError("");
                    setIsLoading(false);
                    return;
                }
                throw new Error(msg);
            }

            // Automatically sign in the user after successful registration
            const res = await signIn("credentials", {
                mobile: formData.mobile,
                password: formData.password,
                redirect: false
            });

            if (res?.error) {
                throw new Error("Login after registration failed");
            }

            await router.refresh();

            // Handle Redirect (preserve ?redirect=/patient/history etc.)
            if (redirect === "booking" && pendingBooking) {
                localStorage.removeItem("pendingBooking");
                router.push(`/register?type=${pendingBooking.type}`);
            } else {
                const dest = safePostAuthPath(redirect) || "/";
                router.push(dest);
            }

        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to create account. Please try again.");
            setIsLoading(false);
        }
    };

    const handleLogin = async () => {
        if (!loginMobile.trim() || !loginPassword.trim()) {
            setLoginError("Please enter mobile number and password.");
            return;
        }
        setIsLoading(true);
        setLoginError("");

        try {
            const res = await signIn("credentials", {
                mobile: loginMobile,
                password: loginPassword,
                redirect: false
            });

            if (res?.error) {
                setLoginError("Invalid mobile number or password.");
            } else {
                await router.refresh();
                const dest = safePostAuthPath(redirect) || "/";
                router.push(dest);
            }
        } catch (err) {
            setLoginError("Login failed. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    // --- Forgot Password Logic ---
    const [showForgot, setShowForgot] = useState(false);
    const [forgotStep, setForgotStep] = useState(1);
    const [forgotMobile, setForgotMobile] = useState("");
    const [forgotOtp, setForgotOtp] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [forgotBusy, setForgotBusy] = useState(false);

    const closeForgotModal = () => {
        setShowForgot(false);
        setForgotStep(1);
        setForgotMobile("");
        setForgotOtp("");
        setNewPassword("");
    };

    const requestOtp = async () => {
        const m = forgotMobile.trim();
        if (m.length < 10) return alert("Please enter valid mobile number");
        setForgotBusy(true);
        try {
            const res = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mobile: m }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Request failed");
            let msg = data.message || "If an account exists, a verification code was issued.";
            if (data.devCode) msg += ` (Dev code: ${data.devCode})`;
            alert(msg);
            setForgotStep(2);
        } catch (err) {
            alert(err.message || "Could not send code.");
        } finally {
            setForgotBusy(false);
        }
    };

    const resetPassword = async () => {
        const m = forgotMobile.trim();
        if (forgotOtp.trim().length < 6) return alert("Enter the 6-digit verification code");
        if (newPassword.length < 6) return alert("Password must be at least 6 characters");

        setForgotBusy(true);
        try {
            const res = await fetch("/api/auth/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mobile: m,
                    otp: forgotOtp.trim(),
                    newPassword,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Reset failed");
            alert("Password updated successfully! Please login.");
            closeForgotModal();
        } catch (err) {
            alert(err.message || "Error updating password.");
        } finally {
            setForgotBusy(false);
        }
    };

    // 🌟 VIEW: ROLE SELECTION
    if (view === "roles") {
        return (
            <div className="min-h-screen flex w-full bg-[#f8fafc]">
                {/* Left Side - Visual & Branding (Consistent with Register Page) */}
                <div className="hidden lg:flex w-5/12 relative overflow-hidden bg-teal-900 text-white flex-col justify-between p-12">
                    <div className="absolute inset-0 z-0 opacity-20">
                        <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                            <path d="M0 0 L100 0 L100 100 L0 100 Z" fill="url(#grad2)" />
                            <defs>
                                <linearGradient id="grad2" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stopColor="#134e4a" />
                                    <stop offset="100%" stopColor="#115e59" />
                                </linearGradient>
                            </defs>
                            <circle cx="10" cy="10" r="40" fill="#2dd4bf" filter="blur(80px)" />
                            <circle cx="90" cy="90" r="60" fill="#0f766e" filter="blur(80px)" />
                        </svg>
                    </div>

                    <div className="relative z-10">
                        <div className="flex items-center gap-3 mb-8">
                            <div className="w-10 h-10 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center border border-white/20">
                                <span className="text-2xl">✚</span>
                            </div>
                            <span className="text-xl font-bold tracking-wide">medbot</span>
                        </div>
                    </div>

                    <div className="relative z-10 space-y-6">
                        <h1 className="text-5xl font-bold leading-tight text-white tracking-tight">
                            Welcome to the <br />
                            <span className="text-teal-300">Future of Care.</span>
                        </h1>
                        <p className="text-teal-100 text-lg max-w-sm leading-relaxed opacity-90">
                            Whether you are here to receive care or provide it, we have streamlined the experience for you.
                        </p>
                    </div>

                    <div className="relative z-10 text-sm text-teal-200/60 font-medium tracking-wide">
                        EST. 2026 • medbot AI
                    </div>
                </div>

                {/* Right Side - Selection Cards */}
                <div className="flex-1 flex flex-col justify-center items-center p-6 lg:p-12 relative bg-slate-50">
                    <div className="w-full max-w-2xl">
                        <div className="text-center mb-12">
                            <h2 className="text-3xl font-bold text-slate-800 mb-3">Which best describes you?</h2>
                            <p className="text-slate-500 text-lg">Choose your portal to get started.</p>
                        </div>

                        <div className="grid md:grid-cols-2 gap-6">
                            {/* Patient Card */}
                            <button
                                onClick={() => setView("auth")}
                                className="group relative bg-white p-8 rounded-3xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 border border-slate-100 text-left flex flex-col h-full"
                            >
                                <div className="w-16 h-16 bg-teal-50 rounded-2xl flex items-center justify-center mb-6 text-teal-600 group-hover:bg-teal-600 group-hover:text-white transition-colors duration-300">
                                    <UserPlusIcon />
                                </div>
                                <h3 className="text-2xl font-bold text-slate-800 mb-2 group-hover:text-teal-700 transition-colors">I am a Patient</h3>
                                <p className="text-slate-500 mb-8 leading-relaxed text-sm">
                                    Book appointments, access your medical history, and get instant AI-powered health advice.
                                </p>
                                <div className="mt-auto flex items-center text-teal-600 font-bold group-hover:gap-2 transition-all">
                                    Patient Portal <ArrowRightIcon />
                                </div>
                            </button>

                            {/* Doctor Card */}
                            <button
                                onClick={() => router.push("/doctor/login")}
                                className="group relative bg-white p-8 rounded-3xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 border border-slate-100 text-left flex flex-col h-full"
                            >
                                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-6 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors duration-300">
                                    <svg className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 4v16a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2Z" /><path d="M10 14h4" /><path d="M12 11v6" /></svg>
                                </div>
                                <h3 className="text-2xl font-bold text-slate-800 mb-2 group-hover:text-blue-700 transition-colors">I am a Doctor</h3>
                                <p className="text-slate-500 mb-8 leading-relaxed text-sm">
                                    Manage your schedule, view patient records, and conduct digital consultations efficiently.
                                </p>
                                <div className="mt-auto flex items-center text-blue-600 font-bold group-hover:gap-2 transition-all">
                                    Doctor Portal <ArrowRightIcon />
                                </div>
                            </button>
                        </div>

                        <div className="mt-12 text-center lg:hidden">
                            <span className="text-slate-400 text-sm">© 2026 medbot AI</span>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // 🌟 VIEW: PATIENT AUTH (Login/Register)
    return (
        <div className="min-h-screen flex w-full bg-[#f8fafc]">
            {/* Left Side - Visual & Branding (Desktop Only) */}
            <div className="hidden lg:flex w-5/12 relative overflow-hidden bg-teal-900 text-white flex-col justify-between p-12">
                <div className="absolute inset-0 z-0 opacity-20">
                    <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <path d="M0 0 L100 0 L100 100 L0 100 Z" fill="url(#grad1)" />
                        <defs>
                            <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor="#115e59" />
                                <stop offset="100%" stopColor="#0f766e" />
                            </linearGradient>
                        </defs>
                        <circle cx="90" cy="10" r="40" fill="#2dd4bf" filter="blur(60px)" />
                        <circle cx="10" cy="90" r="40" fill="#134e4a" filter="blur(60px)" />
                    </svg>
                </div>

                <div className="relative z-10">
                    <button onClick={() => setView("roles")} className="flex items-center gap-3 mb-8 hover:opacity-80 transition-opacity">
                        <div className="w-10 h-10 bg-white/10 backdrop-blur-md rounded-xl flex items-center justify-center border border-white/20">
                            <span className="text-2xl">✚</span>
                        </div>
                        <span className="text-xl font-bold tracking-wide">medbot</span>
                    </button>
                </div>

                <div className="relative z-10 space-y-6">
                    <h1 className="text-4xl font-bold leading-tight text-white">
                        Your Journey to <br />
                        <span className="text-teal-300">Better Health</span> Starts Here.
                    </h1>
                    <p className="text-teal-100 text-lg max-w-sm leading-relaxed">
                        Join thousands of patients who trust medbot for instant AI triage, secure records, and easy appointments.
                    </p>
                </div>

                <div className="relative z-10 text-sm text-teal-200/60">
                    © 2026 medbot AI. Secure & Private.
                </div>
            </div>

            {/* Right Side - Form Wizard */}
            <div className="flex-1 flex flex-col justify-center items-center p-6 lg:p-12 relative">
                {/* Mobile Header */}
                <div className="lg:hidden w-full max-w-md mb-8 flex items-center justify-between text-teal-700">
                    <button onClick={() => setView("roles")} className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-teal-600 rounded-lg flex items-center justify-center text-white font-bold">✚</div>
                        <span className="text-xl font-bold">medbot</span>
                    </button>
                </div>

                <div className="w-full max-w-md">

                    {/* AUTH TOGGLE */}
                    <div className="flex bg-slate-100 p-1 rounded-xl mb-8">
                        <button
                            onClick={() => setAuthMode("register")}
                            className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all ${authMode === "register" ? "bg-white text-teal-700 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
                        >
                            New User? Register
                        </button>
                        <button
                            onClick={() => setAuthMode("login")}
                            className={`flex-1 py-2.5 text-sm font-bold rounded-lg transition-all ${authMode === "login" ? "bg-white text-teal-700 shadow-sm" : "text-slate-400 hover:text-slate-600"}`}
                        >
                            Existing User? Login
                        </button>
                    </div>

                    {/* LOGIN FORM */}
                    {authMode === "login" && (
                        <div className="bg-white p-8 rounded-2xl shadow-xl shadow-slate-200/60 border border-slate-100 min-h-[300px] flex flex-col animate-in fade-in slide-in-from-right-4 duration-300">
                            <h2 className="text-2xl font-bold text-slate-800 mb-2">Welcome Back</h2>
                            <p className="text-slate-500 text-sm mb-6">Enter your registered mobile number to access your account.</p>

                            {loginError && (
                                <div className="mb-4 bg-red-50 border-l-4 border-red-500 text-red-700 p-3 rounded-r-lg text-sm">
                                    {loginError}
                                </div>
                            )}

                            <div>
                                <label className="text-sm font-semibold text-slate-700 ml-1">Mobile Number</label>
                                <input
                                    type="tel"
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                    placeholder="e.g. 9876543210"
                                    value={loginMobile}
                                    onChange={(e) => setLoginMobile(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="text-sm font-semibold text-slate-700 ml-1">Password</label>
                                <input
                                    type="password"
                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                    placeholder="Enter your password"
                                    value={loginPassword}
                                    onChange={(e) => setLoginPassword(e.target.value)}
                                />
                            </div>

                            <button
                                type="button"
                                onClick={() =>
                                    signIn("google", {
                                        callbackUrl: safePostAuthPath(redirect) || "/",
                                    })
                                }
                                className="w-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-6 py-3 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-3 mb-4 mt-2"
                            >
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                                </svg>
                                Continue with Google
                            </button>

                            <div className="flex items-center gap-4 mb-4">
                                <div className="flex-1 h-px bg-slate-200"></div>
                                <span className="text-xs text-slate-400 font-medium">OR</span>
                                <div className="flex-1 h-px bg-slate-200"></div>
                            </div>

                            <button
                                onClick={handleLogin}
                                disabled={isLoading}
                                className="w-full bg-teal-600 hover:bg-teal-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-teal-500/30 hover:shadow-teal-600/40 transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
                            >
                                {isLoading ? <span className="flex items-center justify-center gap-2"><LoaderIcon /> Logging in...</span> : "Login"}
                            </button>

                            <div className="text-center mt-4">
                                <button
                                    onClick={() => setShowForgot(true)}
                                    className="text-sm text-teal-600 hover:text-teal-800 font-semibold"
                                >
                                    Forgot Password?
                                </button>
                            </div>
                        </div>
                    )}

                    {/* FORGOT PASSWORD MODAL */}
                    {showForgot && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 p-4 overflow-y-auto">
                            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm max-h-[min(90dvh,640px)] overflow-y-auto mx-auto my-auto animate-in zoom-in-95 duration-200">
                                <div className="p-6">
                                    <h3 className="text-xl font-bold text-slate-800 mb-2">Reset Password</h3>

                                    {forgotStep === 1 && (
                                        <>
                                            <p className="text-slate-500 text-sm mb-4">Enter your mobile number to receive an OTP.</p>
                                            <input
                                                type="tel"
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 mb-4 focus:ring-2 focus:ring-teal-500/20 outline-none"
                                                placeholder="Mobile Number"
                                                value={forgotMobile}
                                                onChange={(e) => setForgotMobile(e.target.value)}
                                            />
                                            <button
                                                onClick={requestOtp}
                                                disabled={forgotBusy}
                                                className="w-full bg-teal-600 text-white py-3 rounded-xl font-bold hover:bg-teal-700 transition-colors disabled:opacity-60"
                                            >
                                                {forgotBusy ? "Sending…" : "Send code"}
                                            </button>
                                        </>
                                    )}

                                    {forgotStep === 2 && (
                                        <>
                                            <p className="text-slate-500 text-sm mb-4">
                                                Enter the 6-digit code sent for {forgotMobile}. In development, the server may return the code in the alert from the previous step.
                                            </p>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={6}
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 mb-3 focus:ring-2 focus:ring-teal-500/20 outline-none"
                                                placeholder="6-digit code"
                                                value={forgotOtp}
                                                onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                            />
                                            <input
                                                type="password"
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 mb-4 focus:ring-2 focus:ring-teal-500/20 outline-none"
                                                placeholder="New password"
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                            />
                                            <button
                                                onClick={resetPassword}
                                                disabled={forgotBusy}
                                                className="w-full bg-teal-600 text-white py-3 rounded-xl font-bold hover:bg-teal-700 transition-colors disabled:opacity-60"
                                            >
                                                {forgotBusy ? "Updating…" : "Update password"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setForgotStep(1);
                                                    setForgotOtp("");
                                                    setNewPassword("");
                                                }}
                                                className="w-full mt-2 text-slate-500 text-sm hover:text-slate-700"
                                            >
                                                Back
                                            </button>
                                        </>
                                    )}

                                    <button
                                        onClick={closeForgotModal}
                                        className="w-full mt-3 text-slate-500 text-sm hover:text-slate-700"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                    {/* REGISTER FORM */}
                    {authMode === "register" && (
                        <>
                            {/* Progress Bar & Steps */}
                            <div className="mb-10">
                                <div className="flex justify-between mb-4 relative">
                                    {/* Connecting Line */}
                                    <div className="absolute top-1/2 left-0 w-full h-0.5 bg-gray-200 -z-10 -translate-y-1/2 rounded-full"></div>
                                    <div
                                        className="absolute top-1/2 left-0 h-0.5 bg-teal-500 -z-10 -translate-y-1/2 rounded-full transition-all duration-500 ease-out"
                                        style={{ width: `${((step - 1) / (STEPS.length - 1)) * 100}%` }}
                                    ></div>

                                    {STEPS.map((s) => {
                                        const isActive = step >= s.id;
                                        const isCurrent = step === s.id;
                                        return (
                                            <div key={s.id} className="flex flex-col items-center gap-2 bg-[#f8fafc] px-2">
                                                <div
                                                    className={`
                                                        w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold border-2 transition-all duration-300
                                                        ${isActive ? 'bg-teal-600 border-teal-600 text-white shadow-lg shadow-teal-500/30 scale-110' : 'bg-white border-gray-300 text-gray-400'}
                                                    `}
                                                >
                                                    {step > s.id ? "✓" : s.id}
                                                </div>
                                                <span className={`text-xs font-semibold transition-colors duration-300 ${isActive ? 'text-teal-700' : 'text-gray-400'}`}>
                                                    {s.label}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                                <h2 className="text-2xl font-bold text-slate-800">{STEPS[step - 1].label}</h2>
                                <p className="text-slate-500 text-sm mt-1">Please fill in the details below to proceed.</p>
                            </div>

                            {error && (
                                <div className="mb-6 bg-red-50 border-l-4 border-red-500 text-red-700 p-4 rounded-r-lg shadow-sm animate-in slide-in-from-top-2">
                                    <div className="flex items-center gap-2">
                                        <AlertCircleIcon />
                                        <span className="font-medium">{error}</span>
                                    </div>
                                </div>
                            )}

                            <div className="bg-white p-8 rounded-2xl shadow-xl shadow-slate-200/60 border border-slate-100 min-h-[420px] flex flex-col relative overflow-hidden animate-in fade-in slide-in-from-right-4 duration-300">

                                {/* STEP 1: Personal Details */}
                                {step === 1 && (
                                    <div className="space-y-5 animate-in fade-in slide-in-from-right-8 duration-500">
                                        <div className="space-y-1.5">
                                            <label className="text-sm font-semibold text-slate-700 ml-1">Full Name <span className="text-red-500">*</span></label>
                                            <input
                                                type="text"
                                                name="name"
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                placeholder="e.g. John Doe"
                                                value={formData.name}
                                                onChange={handleChange}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-sm font-semibold text-slate-700 ml-1">Mobile Number <span className="text-red-500">*</span></label>
                                            <input
                                                type="tel"
                                                name="mobile"
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                placeholder="e.g. 9876543210"
                                                value={formData.mobile}
                                                onChange={handleChange}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-sm font-semibold text-slate-700 ml-1">Create Password <span className="text-red-500">*</span></label>
                                            <input
                                                type="password"
                                                name="password"
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                placeholder="Minimum 6 characters"
                                                value={formData.password}
                                                onChange={handleChange}
                                            />
                                        </div>

                                        <div className="grid grid-cols-2 gap-5">
                                            <div className="space-y-1.5">
                                                <label className="text-sm font-semibold text-slate-700 ml-1">Age</label>
                                                <input
                                                    type="number"
                                                    name="age"
                                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                    placeholder="30"
                                                    value={formData.age}
                                                    onChange={handleChange}
                                                />
                                            </div>
                                            <div className="space-y-1.5">
                                                <label className="text-sm font-semibold text-slate-700 ml-1">Email <span className="text-gray-400 font-normal">(Optional)</span></label>
                                                <input
                                                    type="email"
                                                    name="email"
                                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                    placeholder="john@example.com"
                                                    value={formData.email}
                                                    onChange={handleChange}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* STEP 2: Medical History */}
                                {step === 2 && (
                                    <div className="space-y-6 animate-in fade-in slide-in-from-right-8 duration-500">
                                        <div className="space-y-3">
                                            <label className="text-sm font-semibold text-slate-700 ml-1">Chronic Conditions</label>
                                            <div className="grid grid-cols-2 gap-3">
                                                {["Diabetes", "Hypertension", "Asthma", "Thyroid", "Heart Disease", "None"].map(cond => {
                                                    const isSelected = formData.conditions.includes(cond);
                                                    return (
                                                        <button
                                                            key={cond}
                                                            type="button"
                                                            onClick={() => toggleCondition(cond)}
                                                            className={`
                                                                px-4 py-3 text-sm font-medium rounded-xl border text-left transition-all duration-200 flex items-center justify-between group
                                                                ${isSelected
                                                                    ? 'bg-teal-50 border-teal-500 text-teal-700 shadow-sm'
                                                                    : 'bg-white border-slate-200 text-slate-600 hover:border-teal-300 hover:bg-slate-50'
                                                                }
                                                            `}
                                                        >
                                                            {cond}
                                                            <div className={`
                                                                w-4 h-4 rounded-full border flex items-center justify-center transition-all
                                                                ${isSelected ? 'bg-teal-500 border-teal-500' : 'border-slate-300 group-hover:border-teal-400'}
                                                            `}>
                                                                {isSelected && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path d="M5 13l4 4L19 7" /></svg>}
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-sm font-semibold text-slate-700 ml-1">Known Allergies</label>
                                            <input
                                                type="text"
                                                name="allergies"
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                placeholder="e.g. Peanuts, Penicillin (Optional)"
                                                value={formData.allergies}
                                                onChange={handleChange}
                                            />
                                        </div>

                                        <div className="space-y-1.5">
                                            <label className="text-sm font-semibold text-slate-700 ml-1">Past Surgeries</label>
                                            <input
                                                type="text"
                                                name="surgeries"
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                placeholder="e.g. Appendectomy 2020 (Optional)"
                                                value={formData.surgeries}
                                                onChange={handleChange}
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* STEP 3: Terms & Consent */}
                                {step === 3 && (
                                    <div className="space-y-5 animate-in fade-in slide-in-from-right-8 duration-500 flex flex-col flex-1 min-h-0">
                                        <p className="text-sm text-slate-600 leading-relaxed">
                                            Confirm each statement, then open the full{" "}
                                            <strong className="text-slate-800">Terms of Service &amp; Privacy Policy</strong>{" "}
                                            with the button before signing. Terms version:{" "}
                                            <strong>{getRequiredTermsVersion()}</strong>.
                                        </p>

                                        <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-transparent hover:bg-slate-50 hover:border-slate-200 transition-all group">
                                            <div className="relative flex items-center">
                                                <input
                                                    type="checkbox"
                                                    name="consentAccepted"
                                                    checked={formData.consentAccepted}
                                                    onChange={handleChange}
                                                    className="peer h-5 w-5 cursor-pointer appearance-none rounded-md border border-slate-300 transition-all checked:border-teal-500 checked:bg-teal-500 hover:border-teal-400 group-hover:border-teal-400"
                                                />
                                                <svg className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none opacity-0 peer-checked:opacity-100 text-white transition-opacity" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12"></polyline>
                                                </svg>
                                            </div>
                                            <span className="text-sm text-slate-600 leading-relaxed select-none group-hover:text-slate-900 transition-colors">
                                                I have read and agree to the <strong>Terms of Service</strong> and <strong>Privacy Policy</strong>.
                                            </span>
                                        </label>

                                        <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-slate-200">
                                            <input
                                                type="checkbox"
                                                name="consentTreatment"
                                                checked={formData.consentTreatment}
                                                onChange={handleChange}
                                                className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-600"
                                            />
                                            <span className="text-sm text-slate-600">
                                                I consent to <strong>treatment / telehealth services</strong> through this platform (non-emergency).
                                            </span>
                                        </label>
                                        <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-slate-200">
                                            <input
                                                type="checkbox"
                                                name="consentRecordsUse"
                                                checked={formData.consentRecordsUse}
                                                onChange={handleChange}
                                                className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-600"
                                            />
                                            <span className="text-sm text-slate-600">
                                                I consent to the <strong>use of my health information</strong> as described in the Privacy Policy.
                                            </span>
                                        </label>
                                        <label className="flex items-start gap-3 cursor-pointer p-4 rounded-xl border border-dashed border-slate-200">
                                            <input
                                                type="checkbox"
                                                name="consentCommunicationsOptIn"
                                                checked={formData.consentCommunicationsOptIn}
                                                onChange={handleChange}
                                                className="mt-1 h-5 w-5 rounded border-slate-300 text-teal-600"
                                            />
                                            <span className="text-sm text-slate-600">
                                                <strong>Optional:</strong> wellness tips and product updates (email/SMS where enabled).
                                            </span>
                                        </label>

                                        <button
                                            type="button"
                                            onClick={() => setShowTermsModal(true)}
                                            className="w-full py-3 px-4 rounded-xl border-2 border-slate-200 bg-white text-slate-800 font-semibold text-sm hover:border-teal-400 hover:bg-teal-50/50 transition-colors"
                                        >
                                            View full Terms of Service &amp; Privacy Policy
                                        </button>

                                        <div className="space-y-2 mt-auto">
                                            <label className="text-sm font-semibold text-slate-700 ml-1">Digital Signature</label>
                                            <div className="relative">
                                                <input
                                                    type="text"
                                                    name="signature"
                                                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-slate-800 placeholder-slate-400 focus:bg-white focus:border-teal-500 focus:ring-4 focus:ring-teal-500/10 transition-all outline-none"
                                                    placeholder="Type your full name to sign"
                                                    value={formData.signature}
                                                    onChange={handleChange}
                                                />
                                                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 bg-slate-100 px-2 py-1 rounded">
                                                    Signed by: {formData.signature || "..."}
                                                </div>
                                            </div>
                                            <p className="text-xs text-slate-500 ml-1">Please type <strong>&quot;{formData.name}&quot;</strong> exactly.</p>
                                        </div>
                                    </div>
                                )}

                                {/* Footer Buttons */}
                                <div className="mt-auto pt-8 flex gap-4">
                                    {step > 1 && (
                                        <button
                                            type="button"
                                            onClick={handleBack}
                                            className="px-6 py-3 rounded-xl font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-all active:scale-95"
                                            disabled={isLoading}
                                        >
                                            Back
                                        </button>
                                    )}

                                    {step < 3 ? (
                                        <button
                                            type="button"
                                            onClick={handleNext}
                                            className="flex-1 bg-teal-600 hover:bg-teal-700 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-teal-500/30 hover:shadow-teal-600/40 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
                                        >
                                            Next <ArrowRightIcon />
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={handleSubmit}
                                            disabled={isLoading}
                                            className="flex-1 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-teal-500/30 hover:shadow-teal-600/40 transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
                                        >
                                            {isLoading ? (
                                                <>
                                                    <LoaderIcon /> Creating Profile...
                                                </>
                                            ) : (
                                                "Complete Registration"
                                            )}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </>
                    )}

                    <div className="mt-8 text-center">
                        <Link href="/" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-teal-600 transition-colors">
                            <ArrowLeftIcon /> Back to Home
                        </Link>
                    </div>
                </div>
            </div>

            <TermsAndPrivacyModal
                open={showTermsModal}
                onClose={() => setShowTermsModal(false)}
                version={getRequiredTermsVersion()}
            />
        </div>
    );
}

export default function PatientRegister() {
    return (
        <Suspense fallback={
            <div className="auth-wrapper">
                <div className="auth-card">
                    <div className="empty-state">
                        <LoaderIcon />
                        <p>Loading...</p>
                    </div>
                </div>
            </div>
        }>
            <PatientRegisterContent />
        </Suspense>
    );
}
