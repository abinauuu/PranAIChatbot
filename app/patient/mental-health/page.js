"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PatientPortalLayout from "@/components/PatientPortalLayout";
import { ArrowLeftIcon } from "@/components/Icons";
import MiniTrendChart from "@/components/MiniTrendChart";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { interpretPhq9Total, interpretGad7Total } from "@/lib/mentalHealth/scoring";
import {
    hasEntryOnLocalDay,
    filterEntriesByLocalDayRange,
    dailyLastPoints,
} from "@/lib/moodCheckIns";

const cred = { credentials: "include" };

// Icons
const BrainIcon = () => (
    <svg className="icon-lg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z" />
        <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z" />
    </svg>
);

const ChevronRightIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="9 18 15 12 9 6" />
    </svg>
);



const CloudRainIcon = () => (
    <svg className="icon-xl" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
        <path d="M16 14v6" />
        <path d="M8 14v6" />
        <path d="M12 16v6" />
    </svg>
);

const ZapIcon = () => (
    <svg className="icon-xl" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
);

const InfoIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 16v-4" />
        <path d="M12 8h.01" />
    </svg>
);

const AlertTriangleIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
);

const HistoryIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l4 2" />
    </svg>
);

const PhoneIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
);

const HeartIcon = () => (
    <svg className="icon-md" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
);

const TrendUpIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
        <polyline points="17 6 23 6 23 12" />
    </svg>
);

const TrendDownIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="23 18 13.5 8.5 8.5 13.5 1 6" />
        <polyline points="17 18 23 18 23 12" />
    </svg>
);

// Self-Help Icons
const MeditationIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="5" r="3" />
        <path d="M12 8v4" />
        <path d="M8 14c-2 1-3.5 3-3.5 5h15c0-2-1.5-4-3.5-5" />
        <path d="M6 19c0 1 2.5 2 6 2s6-1 6-2" />
    </svg>
);

const WalkIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="14" cy="4" r="2" />
        <path d="M9 20l3-6" />
        <path d="M5 20l5-12 4 4" />
        <path d="M18 8l-2 4h-5" />
    </svg>
);

const SleepIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
);

const ChatIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
);

const JournalIcon = () => (
    <svg className="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19V5a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2Z" />
        <path d="M8 7h8" />
        <path d="M8 11h8" />
        <path d="M8 15h4" />
    </svg>
);

// Questionnaire Data
const PHQ9 = {
    title: "Depression Check (PHQ-9)",
    description: "Over the last 2 weeks, how often have you been bothered by any of the following problems?",
    questions: [
        "Little interest or pleasure in doing things",
        "Feeling down, depressed, or hopeless",
        "Trouble falling or staying asleep, or sleeping too much",
        "Feeling tired or having little energy",
        "Poor appetite or overeating",
        "Feeling bad about yourself — or that you are a failure or have let yourself or your family down",
        "Trouble concentrating on things, such as reading the newspaper or watching television",
        "Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual",
        "Thoughts that you would be better off dead or of hurting yourself in some way"
    ],
    scoring: {
        0: "Not at all",
        1: "Several days",
        2: "More than half the days",
        3: "Nearly every day"
    },
};

const GAD7 = {
    title: "Anxiety Check (GAD-7)",
    description: "Over the last 2 weeks, how often have you been bothered by the following problems?",
    questions: [
        "Feeling nervous, anxious, or on edge",
        "Not being able to stop or control worrying",
        "Worrying too much about different things",
        "Trouble relaxing",
        "Being so restless that it is hard to sit still",
        "Becoming easily annoyed or irritable",
        "Feeling afraid as if something awful might happen"
    ],
    scoring: {
        0: "Not at all",
        1: "Several days",
        2: "More than half the days",
        3: "Nearly every day"
    },
};

// Crisis Resources
const CRISIS_RESOURCES = [
    { name: "NIMHANS Helpline", phone: "080-46110007", description: "National mental health resource" },
    { name: "iCall", phone: "9152987821", description: "Psychosocial support Mon-Sat 8am-10pm" },
    { name: "Vandrevala Foundation", phone: "1860-2662-345", description: "24/7 multilingual support" },
    { name: "AASRA", phone: "91-22-27546669", description: "24/7 crisis intervention" }
];

const MOOD_OPTIONS = [
    { value: 1, emoji: "\u{1F62D}", label: "Very low" },
    { value: 2, emoji: "\u{1F641}", label: "Low" },
    { value: 3, emoji: "\u{1F610}", label: "Okay" },
    { value: 4, emoji: "\u{1F642}", label: "Good" },
    { value: 5, emoji: "\u{1F604}", label: "Great" },
];

export default function MentalHealthScreening() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const showHistoryPanel = searchParams.get("view") === "history";
    const { patient, status } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();

    // Test State
    const [activeTest, setActiveTest] = useState(null);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [answers, setAnswers] = useState({});
    const [result, setResult] = useState(null);
    const [saving, setSaving] = useState(false);

    // History State
    const [assessmentHistory, setAssessmentHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(true);
    const [showResources, setShowResources] = useState(false);
    const [showPhq9CrisisModal, setShowPhq9CrisisModal] = useState(false);

    const [moodLogs, setMoodLogs] = useState([]);
    const [logMood, setLogMood] = useState(null);
    const [logStress, setLogStress] = useState(null);
    const [moodPosting, setMoodPosting] = useState(false);
    const [moodJustSaved, setMoodJustSaved] = useState(false);
    const [trendRange, setTrendRange] = useState(30);

    useEffect(() => {
        if (status === "loading") return;
        if (!patient?.id) {
            setLoadingHistory(false);
            setMoodLogs([]);
            return;
        }
        void loadDashboardData(patient.id);
    }, [status, patient?.id]);

    const loadDashboardData = async (patientId) => {
        setLoadingHistory(true);
        const from = new Date();
        from.setDate(from.getDate() - 90);
        try {
            const [aRes, mRes] = await Promise.all([
                fetch(
                    `/api/mental-health-assessments?patientId=${encodeURIComponent(patientId)}`,
                    cred
                ),
                fetch(
                    `/api/mood-check-ins?patientId=${encodeURIComponent(patientId)}&from=${encodeURIComponent(from.toISOString())}`,
                    cred
                ),
            ]);
            if (aRes.ok) {
                const data = await aRes.json();
                setAssessmentHistory(Array.isArray(data) ? data : []);
            }
            if (mRes.ok) {
                const data = await mRes.json();
                setMoodLogs(Array.isArray(data) ? data : []);
            }
        } catch (error) {
            console.error("Failed to fetch mental health dashboard data:", error);
        } finally {
            setLoadingHistory(false);
        }
    };

    const submitMoodLog = async () => {
        if (logMood == null || !patient?.id) return;
        setMoodPosting(true);
        try {
            const body = { patientId: patient.id, mood: logMood };
            if (logStress != null) body.stress = logStress;
            const res = await fetch("/api/mood-check-ins", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            if (res.ok) {
                const entry = await res.json();
                setMoodLogs((prev) => [entry, ...prev]);
                setLogMood(null);
                setLogStress(null);
                setMoodJustSaved(true);
                window.setTimeout(() => setMoodJustSaved(false), 2500);
            }
        } catch (error) {
            console.error("Failed to save mood check-in:", error);
        } finally {
            setMoodPosting(false);
        }
    };

    const loggedMoodToday = useMemo(() => {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return hasEntryOnLocalDay(moodLogs, d);
    }, [moodLogs]);

    const lastPhq9 = useMemo(
        () => assessmentHistory.find((a) => a.type === "PHQ9"),
        [assessmentHistory]
    );
    const lastGad7 = useMemo(
        () => assessmentHistory.find((a) => a.type === "GAD7"),
        [assessmentHistory]
    );

    const trendSeries = useMemo(() => {
        const rangeEnd = new Date();
        rangeEnd.setHours(0, 0, 0, 0);
        rangeEnd.setDate(rangeEnd.getDate() + 1);
        const rangeStart = new Date(rangeEnd);
        rangeStart.setDate(rangeStart.getDate() - trendRange);

        const moodsInRange = filterEntriesByLocalDayRange(moodLogs, rangeStart, rangeEnd);
        const moodDaily = dailyLastPoints(moodsInRange);
        const moodValues = moodDaily.map((d) => d.mood);
        const stressDaily = moodDaily.filter((d) => d.stress != null);
        const stressValues = stressDaily.map((d) => d.stress);

        const inRange = (iso) => {
            const t = new Date(iso).getTime();
            return t >= rangeStart.getTime() && t < rangeEnd.getTime();
        };

        const phqSorted = assessmentHistory
            .filter((a) => a.type === "PHQ9" && inRange(a.date))
            .sort((a, b) => new Date(a.date) - new Date(b.date));
        const phqValues = phqSorted.map((a) => a.score);

        const gadSorted = assessmentHistory
            .filter((a) => a.type === "GAD7" && inRange(a.date))
            .sort((a, b) => new Date(a.date) - new Date(b.date));
        const gadValues = gadSorted.map((a) => a.score);

        return {
            moodValues,
            stressValues,
            phqValues,
            gadValues,
        };
    }, [moodLogs, assessmentHistory, trendRange]);

    const startTest = (testType) => {
        setActiveTest(testType);
        setCurrentQuestionIndex(0);
        setAnswers({});
        setResult(null);
    };

    const handleAnswer = async (score) => {
        const newAnswers = { ...answers, [currentQuestionIndex]: score };
        setAnswers(newAnswers);

        const currentTest = activeTest === 'PHQ9' ? PHQ9 : GAD7;

        if (currentQuestionIndex < currentTest.questions.length - 1) {
            setCurrentQuestionIndex(currentQuestionIndex + 1);
        } else {
            // Calculate Result
            const totalScore = Object.values(newAnswers).reduce((a, b) => a + b, 0);
            const interpretation =
                activeTest === "PHQ9"
                    ? interpretPhq9Total(totalScore)
                    : interpretGad7Total(totalScore);
            const resultData = { score: totalScore, ...interpretation };
            setResult(resultData);

            const phq9Item9Index = currentTest.questions.length - 1;
            const selfHarmAnswer = Number(newAnswers[phq9Item9Index]);
            if (activeTest === "PHQ9" && selfHarmAnswer >= 1) {
                setShowPhq9CrisisModal(true);
            }

            // Save to API if patient is logged in
            if (patient) {
                await saveAssessment(resultData, Object.values(newAnswers));
            }
        }
    };

    const saveAssessment = async (resultData, answerArray) => {
        setSaving(true);
        try {
            const res = await fetch('/api/mental-health-assessments', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    patientId: patient.id,
                    type: activeTest,
                    score: resultData.score,
                    level: resultData.level,
                    severity: resultData.severity,
                    answers: answerArray
                })
            });

            if (res.ok) {
                const newAssessment = await res.json();
                setAssessmentHistory(prev => [newAssessment, ...prev]);
            }
        } catch (error) {
            console.error("Failed to save assessment:", error);
        } finally {
            setSaving(false);
        }
    };

    const resetTest = () => {
        setActiveTest(null);
        setResult(null);
        setAnswers({});
        setCurrentQuestionIndex(0);
        setShowPhq9CrisisModal(false);
    };

    const getTrend = (type) => {
        const typeAssessments = assessmentHistory.filter(a => a.type === type);
        if (typeAssessments.length < 2) return null;

        const latest = typeAssessments[0].score;
        const previous = typeAssessments[1].score;

        if (latest < previous) return 'improving';
        if (latest > previous) return 'worsening';
        return 'stable';
    };

    const formatDate = (dateString) => {
        return new Date(dateString).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    };

    const screeningTestCards = (stack) => (
        <div className={`mh-test-cards${stack ? " mh-test-cards--stack" : ""}`}>
            <button type="button" className="mh-test-card" onClick={() => startTest("PHQ9")}>
                <div className="mh-test-icon phq9"><CloudRainIcon /></div>
                <div className="mh-test-info">
                    <h3>Depression Check (PHQ-9)</h3>
                    <p>Standard screening tool for depression severity.</p>
                    {getTrend("PHQ9") && (
                        <span className={`mh-trend ${getTrend("PHQ9")}`}>
                            {getTrend("PHQ9") === "improving" ? <TrendDownIcon /> : <TrendUpIcon />}
                            {getTrend("PHQ9") === "improving"
                                ? "Improving"
                                : getTrend("PHQ9") === "worsening"
                                  ? "Needs attention"
                                  : "Stable"}
                        </span>
                    )}
                </div>
                <ChevronRightIcon />
            </button>

            <button type="button" className="mh-test-card" onClick={() => startTest("GAD7")}>
                <div className="mh-test-icon gad7"><ZapIcon /></div>
                <div className="mh-test-info">
                    <h3>Anxiety Check (GAD-7)</h3>
                    <p>Standard screening tool for anxiety severity.</p>
                    {getTrend("GAD7") && (
                        <span className={`mh-trend ${getTrend("GAD7")}`}>
                            {getTrend("GAD7") === "improving" ? <TrendDownIcon /> : <TrendUpIcon />}
                            {getTrend("GAD7") === "improving"
                                ? "Improving"
                                : getTrend("GAD7") === "worsening"
                                  ? "Needs attention"
                                  : "Stable"}
                        </span>
                    )}
                </div>
                <ChevronRightIcon />
            </button>
        </div>
    );

    return (
        <PatientPortalLayout
            patient={patient}
            activePage={showHistoryPanel ? "mental-health-records" : "mental-health"}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
        >
            <main className="appointments-content-area pt-14 md:pt-6 mh-page-shell">
                <div className="mh-page-inner">
                    <div className="appointments-header">
                        <button onClick={() => activeTest ? resetTest() : router.push("/")} className="appointments-back-btn">
                            <ArrowLeftIcon />
                            <span>{activeTest ? "Exit Test" : "Back"}</span>
                        </button>
                        <h1 className="min-w-0 text-center flex-1 px-2">Mental Health Check</h1>
                        <div className="hidden sm:block w-20 shrink-0" aria-hidden />
                    </div>

                    {/* Dashboard View */}
                    {!activeTest && !showHistoryPanel && !showResources && (
                        <div className="mental-health-dashboard">
                            <div className="mh-welcome-card">
                                <div className="mh-welcome-icon">
                                    <BrainIcon />
                                </div>
                                <div className="mh-welcome-text">
                                    <h2>How are you feeling today?</h2>
                                    <p>Mental health is just as important as physical health. Log a quick mood check-in, review trends, or take a confidential screening when you are ready.</p>
                                </div>
                            </div>

                            {patient && (
                                <div className="mh-today-summary" aria-label="Today summary">
                                    <div className="mh-today-pill">
                                        <span className="mh-today-label">Mood log</span>
                                        <span className={`mh-today-value ${loggedMoodToday ? "done" : "pending"}`}>
                                            {loggedMoodToday ? "Logged today" : "Not yet"}
                                        </span>
                                    </div>
                                    <div className="mh-today-pill">
                                        <span className="mh-today-label">Last PHQ-9</span>
                                        <span className="mh-today-value muted">
                                            {lastPhq9 ? formatDate(lastPhq9.date) : "—"}
                                        </span>
                                    </div>
                                    <div className="mh-today-pill">
                                        <span className="mh-today-label">Last GAD-7</span>
                                        <span className="mh-today-value muted">
                                            {lastGad7 ? formatDate(lastGad7.date) : "—"}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {patient ? (
                                <div className="mh-main-split">
                                    <div className="mh-main-split__checkin">
                                        <div className="mh-mood-log-card">
                                            <div className="mh-mood-log-header">
                                                <h3>Daily check-in</h3>
                                                {moodJustSaved && (
                                                    <span className="mh-mood-saved" role="status">
                                                        Saved
                                                    </span>
                                                )}
                                            </div>
                                            <p className="mh-mood-log-hint">How is your mood right now? (1–5)</p>
                                            <div className="mh-mood-chips" role="group" aria-label="Mood level">
                                                {MOOD_OPTIONS.map((opt) => (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        className={`mh-mood-chip ${logMood === opt.value ? "selected" : ""}`}
                                                        onClick={() => setLogMood(opt.value)}
                                                        aria-pressed={logMood === opt.value}
                                                    >
                                                        <span className="mh-mood-emoji" aria-hidden>
                                                            {opt.emoji}
                                                        </span>
                                                        <span className="mh-mood-chip-label">{opt.label}</span>
                                                    </button>
                                                ))}
                                            </div>
                                            <p className="mh-mood-log-hint mh-stress-hint">Stress level (optional)</p>
                                            <div className="mh-stress-row" role="group" aria-label="Stress level">
                                                {[1, 2, 3, 4, 5].map((n) => (
                                                    <button
                                                        key={n}
                                                        type="button"
                                                        className={`mh-stress-chip ${logStress === n ? "selected" : ""}`}
                                                        onClick={() => setLogStress((prev) => (prev === n ? null : n))}
                                                        aria-pressed={logStress === n}
                                                    >
                                                        {n}
                                                    </button>
                                                ))}
                                            </div>
                                            <button
                                                type="button"
                                                className="btn btn-primary mh-mood-submit"
                                                disabled={logMood == null || moodPosting}
                                                onClick={() => void submitMoodLog()}
                                            >
                                                {moodPosting ? "Saving…" : "Log check-in"}
                                            </button>
                                        </div>
                                    </div>
                                    <div className="mh-main-split__screenings">
                                        {screeningTestCards(true)}
                                    </div>
                                </div>
                            ) : (
                                screeningTestCards(false)
                            )}

                            {patient && (
                                <div className="mh-trends-section">
                                    <div className="mh-trends-head">
                                        <h3>Trends</h3>
                                        <div className="mh-range-segments" role="tablist" aria-label="Chart range">
                                            {[
                                                { days: 7, label: "7d" },
                                                { days: 30, label: "30d" },
                                                { days: 90, label: "90d" },
                                            ].map(({ days, label }) => (
                                                <button
                                                    key={days}
                                                    type="button"
                                                    role="tab"
                                                    aria-selected={trendRange === days}
                                                    className={`mh-range-btn ${trendRange === days ? "active" : ""}`}
                                                    onClick={() => setTrendRange(days)}
                                                >
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="mh-trend-charts">
                                        <div className="mh-chart-card">
                                            <h4>Mood</h4>
                                            <MiniTrendChart
                                                values={trendSeries.moodValues}
                                                yMin={1}
                                                yMax={5}
                                                color="#8b5cf6"
                                                emptyMessage={
                                                    trendSeries.moodValues.length < 2
                                                        ? "Log mood on two or more days to see a trend"
                                                        : "Not enough data yet"
                                                }
                                            />
                                        </div>
                                        {trendSeries.stressValues.length >= 2 && (
                                            <div className="mh-chart-card">
                                                <h4>Stress</h4>
                                                <MiniTrendChart
                                                    values={trendSeries.stressValues}
                                                    yMin={1}
                                                    yMax={5}
                                                    color="#f59e0b"
                                                    emptyMessage="Add stress on two or more days to see a trend"
                                                />
                                            </div>
                                        )}
                                        <div className="mh-chart-card">
                                            <h4>PHQ-9 score</h4>
                                            <MiniTrendChart
                                                values={trendSeries.phqValues}
                                                yMin={0}
                                                yMax={27}
                                                color="#6366f1"
                                                emptyMessage="Complete PHQ-9 twice in this range to see a trend"
                                            />
                                        </div>
                                        <div className="mh-chart-card">
                                            <h4>GAD-7 score</h4>
                                            <MiniTrendChart
                                                values={trendSeries.gadValues}
                                                yMin={0}
                                                yMax={21}
                                                color="#0ea5e9"
                                                emptyMessage="Complete GAD-7 twice in this range to see a trend"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Quick Actions */}
                            <div className="mh-quick-actions">
                                {patient && assessmentHistory.length > 0 && (
                                    <button
                                        type="button"
                                        className="mh-action-btn"
                                        onClick={() => router.replace("/patient/mental-health?view=history")}
                                    >
                                        <HistoryIcon />
                                        <span>View History ({assessmentHistory.length})</span>
                                    </button>
                                )}
                                <button className="mh-action-btn resources" onClick={() => setShowResources(true)}>
                                    <HeartIcon />
                                    <span>Crisis Resources</span>
                                </button>
                            </div>

                            <div className="mh-disclaimer">
                                <InfoIcon />
                                <p><strong>Note:</strong> These screenings are not a diagnosis. They are tools to help you understand your mental health. If you are in crisis, please call 112 or visit the nearest emergency room.</p>
                            </div>
                        </div>
                    )}

                    {/* History View */}
                    {showHistoryPanel && (
                        <div className="appointments-card mh-surface-fill">
                            <div className="mh-history-header">
                                <h2 className="appointments-card-title">
                                    <HistoryIcon /> Assessment History
                                </h2>
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => router.replace("/patient/mental-health")}
                                >
                                    Back
                                </button>
                            </div>

                            {loadingHistory ? (
                                <p className="mh-loading">Loading history...</p>
                            ) : assessmentHistory.length === 0 ? (
                                <div className="mh-empty-history">
                                    <p>
                                        {patient
                                            ? "No assessments yet. Take your first screening to start tracking your mental health journey."
                                            : "Sign in to save and view your screening history."}
                                    </p>
                                </div>
                            ) : (
                                <div className="mh-history-list">
                                    {assessmentHistory.map((assessment) => (
                                        <div key={assessment.id} className="mh-history-item">
                                            <div className="mh-history-icon" style={{ background: `${assessment.type === 'PHQ9' ? '#818cf820' : '#f59e0b20'} ` }}>
                                                {assessment.type === 'PHQ9' ? <CloudRainIcon /> : <ZapIcon />}
                                            </div>
                                            <div className="mh-history-info">
                                                <span className="mh-history-type">
                                                    {assessment.type === 'PHQ9' ? 'Depression (PHQ-9)' : 'Anxiety (GAD-7)'}
                                                </span>
                                                <span className="mh-history-date">{formatDate(assessment.date)}</span>
                                            </div>
                                            <div className="mh-history-score">
                                                <span className="mh-score-value" style={{
                                                    color: assessment.severity === 'low' ? '#10b981' :
                                                        assessment.severity === 'medium' ? '#f59e0b' : '#dc2626'
                                                }}>
                                                    {assessment.score}
                                                </span>
                                                <span className="mh-score-level">{assessment.level}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Resources View */}
                    {showResources && (
                        <div className="appointments-card mh-surface-fill">
                            <div className="mh-history-header">
                                <h2 className="appointments-card-title">
                                    <HeartIcon /> Crisis Resources
                                </h2>
                                <button className="btn btn-secondary btn-sm" onClick={() => setShowResources(false)}>
                                    Back
                                </button>
                            </div>

                            <div className="mh-crisis-banner">
                                <AlertTriangleIcon />
                                <p>If you or someone you know is in immediate danger, please call <strong>112</strong> (National Emergency) or go to your nearest emergency room.</p>
                            </div>

                            <div className="mh-resources-list">
                                {CRISIS_RESOURCES.map((resource, idx) => (
                                    <a key={idx} href={`tel:${resource.phone.replace(/[^0-9+]/g, "")}`} className="mh-resource-item">
                                        <div className="mh-resource-icon">
                                            <PhoneIcon />
                                        </div>
                                        <div className="mh-resource-info">
                                            <span className="mh-resource-name">{resource.name}</span>
                                            <span className="mh-resource-desc">{resource.description}</span>
                                        </div>
                                        <span className="mh-resource-phone">{resource.phone}</span>
                                    </a>
                                ))}
                            </div>

                            <div className="mh-self-help">
                                <h3>Self-Help Tips</h3>
                                <ul>
                                    <li><MeditationIcon /> Practice deep breathing or meditation for 5-10 minutes daily</li>
                                    <li><WalkIcon /> Take short walks or engage in light physical activity</li>
                                    <li><SleepIcon /> Maintain a regular sleep schedule</li>
                                    <li><ChatIcon /> Talk to someone you trust about how you&apos;re feeling</li>
                                    <li><JournalIcon /> Keep a journal to track your thoughts and feelings</li>
                                </ul>
                            </div>
                        </div>
                    )}

                    {/* Test in Progress */}
                    {activeTest && !result && (
                        <div className="appointments-card mh-surface-fill">
                            <h2 className="appointments-card-title">
                                {activeTest === 'PHQ9' ? 'Depression Screening' : 'Anxiety Screening'}
                            </h2>
                            <div className="mh-progress-bar">
                                <div
                                    className="mh-progress-fill"
                                    style={{ width: `${((currentQuestionIndex + 1) / (activeTest === 'PHQ9' ? PHQ9.questions.length : GAD7.questions.length)) * 100}% ` }}
                                ></div>
                            </div>
                            <p className="mh-question-counter">
                                Question {currentQuestionIndex + 1} of {activeTest === 'PHQ9' ? PHQ9.questions.length : GAD7.questions.length}
                            </p>

                            <h3 className="mh-question-text">
                                {activeTest === 'PHQ9' ? PHQ9.questions[currentQuestionIndex] : GAD7.questions[currentQuestionIndex]}
                            </h3>

                            <div className="mh-options-grid">
                                {Object.entries(activeTest === 'PHQ9' ? PHQ9.scoring : GAD7.scoring).map(([score, label]) => (
                                    <button
                                        key={score}
                                        className="mh-option-btn"
                                        onClick={() => handleAnswer(parseInt(score))}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {showPhq9CrisisModal && (
                        <div
                            className="fixed inset-0 z-10000 flex items-center justify-center bg-slate-900/80 p-4"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="phq9-crisis-title"
                        >
                            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto border-2 border-red-600">
                                <div className="bg-red-600 text-white p-5 rounded-t-xl">
                                    <h2 id="phq9-crisis-title" className="text-xl font-bold flex items-center gap-2">
                                        <AlertTriangleIcon /> Immediate support
                                    </h2>
                                    <p className="text-red-100 text-sm mt-2">
                                        You indicated thoughts of self-harm. Please reach out for help right away — this tool is not a crisis service.
                                    </p>
                                </div>
                                <div className="p-5 space-y-3">
                                    <p className="text-sm text-gray-700">
                                        If you or someone else is in immediate danger, call <strong>112</strong> or go to the nearest emergency department.
                                    </p>
                                    <ul className="space-y-2">
                                        {CRISIS_RESOURCES.map((resource, idx) => (
                                            <li key={idx}>
                                                <a
                                                    href={`tel:${resource.phone.replace(/[^0-9+]/g, "")}`}
                                                    className="flex flex-col rounded-lg border border-gray-200 p-3 hover:bg-gray-50"
                                                >
                                                    <span className="font-semibold text-gray-900">{resource.name}</span>
                                                    <span className="text-sm text-gray-600">{resource.description}</span>
                                                    <span className="text-teal-700 font-medium mt-1">{resource.phone}</span>
                                                </a>
                                            </li>
                                        ))}
                                    </ul>
                                    <button
                                        type="button"
                                        className="btn btn-secondary w-full"
                                        onClick={() => setShowPhq9CrisisModal(false)}
                                    >
                                        I have noted these resources
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Result View */}
                    {result && (
                        <div className="appointments-card mh-result-card mh-surface-fill">
                            <div className="mh-result-header" style={{ background: `${result.color} 20`, color: result.color }}>
                                <BrainIcon />
                                <h2>Your Result: {result.level}</h2>
                                {saving && <span className="mh-saving">Saving...</span>}
                            </div>

                            <div className="mh-result-body">
                                <div className="mh-score-circle" style={{ borderColor: result.color, color: result.color }}>
                                    <span className="score-value">{result.score}</span>
                                    <span className="score-label">Score</span>
                                </div>

                                <div className="mh-result-text">
                                    <p>Based on your answers, your symptoms suggest a <strong>{result.level} level of {activeTest === 'PHQ9' ? 'depression' : 'anxiety'}</strong>.</p>

                                    {result.severity === 'medium' || result.severity === 'high' || result.severity === 'critical' ? (
                                        <div className="mh-recommendation warning">
                                            <h3><AlertTriangleIcon /> Recommendation</h3>
                                            <p>We recommend scheduling a consultation with a mental health professional for a full assessment.</p>
                                            <button
                                                className="btn btn-primary"
                                                onClick={() => router.push("/patient/appointments/book")}
                                            >
                                                Book Appointment
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="mh-recommendation info">
                                            <h3><InfoIcon /> Recommendation</h3>
                                            <p>Your symptoms appear to be minimal. Continue monitoring your well-being and practice self-care.</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="mh-result-actions">
                                <button className="btn btn-secondary" onClick={resetTest}>
                                    Back to Screenings
                                </button>
                                <button className="btn btn-outline" onClick={() => { resetTest(); setShowResources(true); }}>
                                    View Resources
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </PatientPortalLayout>
    );
}
