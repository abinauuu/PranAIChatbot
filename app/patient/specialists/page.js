"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PatientSidebar from "@/components/PatientSidebar";
import { MenuIcon } from "@/components/Icons";
import { usePatientFromSession } from "@/hooks/usePatientFromSession";
import { useSidebarOpenDefault } from "@/hooks/useSidebarOpenDefault";
import { Heart, Droplets, Brain, Bone, Flower2, Activity, Baby, Stethoscope, Search } from "lucide-react";

const specialties = [
    { id: "cardiologist", name: "Cardiologist", Icon: Heart, desc: "Heart & Cardiovascular", color: "bg-red-50 text-red-600" },
    { id: "dermatologist", name: "Dermatologist", Icon: Droplets, desc: "Skin, Hair & Nails", color: "bg-orange-50 text-orange-600" },
    { id: "neurologist", name: "Neurologist", Icon: Brain, desc: "Brain & Nerves", color: "bg-purple-50 text-purple-600" },
    { id: "orthopedic", name: "Orthopedic", Icon: Bone, desc: "Bones & Joints", color: "bg-blue-50 text-blue-600" },
    { id: "gynecologist", name: "Gynecologist", Icon: Flower2, desc: "Women's Health", color: "bg-pink-50 text-pink-600" },
    { id: "psychiatrist", name: "Psychiatrist", Icon: Activity, desc: "Mental Health", color: "bg-teal-50 text-teal-600" },
    { id: "pediatrician", name: "Pediatrician", Icon: Baby, desc: "Child Specialist", color: "bg-yellow-50 text-yellow-600" },
    { id: "general-physician", name: "General Physician", Icon: Stethoscope, desc: "General Health", color: "bg-green-50 text-green-600" },
];

function humanizeSpecialtySlug(slug) {
    if (!slug) return "";
    return String(slug).replace(/-/g, " ");
}

function specialtyMatchesQuery(spec, q) {
    const n = q.trim().toLowerCase();
    if (!n) return true;
    return (
        spec.name.toLowerCase().includes(n) ||
        spec.desc.toLowerCase().includes(n) ||
        spec.id.toLowerCase().includes(n)
    );
}

const DOCTORS_PAGE_SIZE = 10;

export default function SpecialistDirectory() {
    const router = useRouter();
    const { patient } = usePatientFromSession();
    const [sidebarOpen, setSidebarOpen] = useSidebarOpenDefault();
    const [searchQuery, setSearchQuery] = useState("");
    const [debouncedDoctorQ, setDebouncedDoctorQ] = useState("");
    const [accumulatedDoctors, setAccumulatedDoctors] = useState([]);
    const [doctorsTotal, setDoctorsTotal] = useState(0);
    const [hasMoreDoctorPages, setHasMoreDoctorPages] = useState(false);
    const [doctorsLoading, setDoctorsLoading] = useState(false);
    const [doctorsError, setDoctorsError] = useState(null);
    const [doctorsListStarted, setDoctorsListStarted] = useState(false);
    const nextDoctorPageRef = useRef(1);
    const debouncedQRef = useRef(debouncedDoctorQ);

    useEffect(() => {
        debouncedQRef.current = debouncedDoctorQ;
    }, [debouncedDoctorQ]);

    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedDoctorQ(searchQuery.trim());
        }, 350);
        return () => clearTimeout(t);
    }, [searchQuery]);

    useEffect(() => {
        nextDoctorPageRef.current = 1;
        setAccumulatedDoctors([]);
        setDoctorsTotal(0);
        setHasMoreDoctorPages(false);
        setDoctorsListStarted(false);
        setDoctorsError(null);
    }, [debouncedDoctorQ]);

    const loadDoctorBatch = useCallback(async () => {
        const q = debouncedQRef.current;
        const page = nextDoctorPageRef.current;
        setDoctorsLoading(true);
        setDoctorsError(null);
        try {
            const params = new URLSearchParams({
                directory: "1",
                page: String(page),
                pageSize: String(DOCTORS_PAGE_SIZE),
                q,
            });
            const res = await fetch(`/api/doctors?${params.toString()}`, { credentials: "include" });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(typeof data.error === "string" ? data.error : "Failed to load doctors");
            }
            const batch = Array.isArray(data.doctors) ? data.doctors : [];
            const total = typeof data.total === "number" ? data.total : 0;
            const totalPages =
                typeof data.totalPages === "number" && data.totalPages >= 1 ? data.totalPages : 1;

            if (debouncedQRef.current !== q) return;

            setAccumulatedDoctors((prev) => (page === 1 ? batch : [...prev, ...batch]));
            setDoctorsTotal(total);
            setDoctorsListStarted(true);
            setHasMoreDoctorPages(page < totalPages);
            nextDoctorPageRef.current = page + 1;
        } catch (e) {
            setDoctorsError(e instanceof Error ? e.message : "Failed to load doctors");
            if (page === 1) {
                setAccumulatedDoctors([]);
                setDoctorsTotal(0);
                setHasMoreDoctorPages(false);
                setDoctorsListStarted(false);
            }
        } finally {
            setDoctorsLoading(false);
        }
    }, []);

    const filteredSpecialties = useMemo(
        () => specialties.filter((s) => specialtyMatchesQuery(s, searchQuery)),
        [searchQuery]
    );

    const handleSelectSpecialty = (specialtyId) => {
        router.push(`/patient/appointments/book?specialty=${specialtyId}`);
    };

    const hasSearch = searchQuery.trim().length > 0;
    const noSpecialtyMatches = hasSearch && filteredSpecialties.length === 0;
    const doctorQActive = debouncedDoctorQ.length > 0;
    const noDoctorMatches =
        doctorsListStarted && !doctorsLoading && accumulatedDoctors.length === 0 && doctorsTotal === 0;

    return (
        <div className="flex min-h-screen w-full bg-gray-50">
            <PatientSidebar
                patient={patient}
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
                activePage="specialists"
            />

            <div className="flex-1 min-w-0 overflow-y-auto transition-all duration-300">
                <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    className="md:hidden fixed top-4 left-4 z-50 p-2 bg-teal-600 text-white rounded-lg shadow-lg"
                    aria-label="Open menu"
                >
                    <MenuIcon />
                </button>
                <div className="p-8 pt-16 md:pt-8 w-full max-w-none">
                    <header className="mb-6">
                        <h1 className="text-3xl font-bold text-gray-900">Find a Specialist</h1>
                        <p className="text-gray-500 mt-2">
                            Search by name, clinic, or specialty—then use the grid or load the doctor list when
                            you are ready (10 at a time).
                        </p>
                    </header>

                    <div className="relative mb-8">
                        <Search
                            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none"
                            strokeWidth={2}
                            aria-hidden
                        />
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search specialties, doctors, hospitals, or locations…"
                            className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-gray-200 bg-white shadow-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                            aria-label="Search specialists and doctors"
                        />
                    </div>

                    <div className="flex flex-col gap-10 w-full">
                        <section className="w-full" aria-labelledby="specialties-heading">
                            <h2 id="specialties-heading" className="text-lg font-bold text-gray-900 mb-3">
                                Specialties
                            </h2>
                            {noSpecialtyMatches ? (
                                <p className="text-sm text-gray-500 bg-white border border-gray-100 rounded-xl p-4 mb-4">
                                    No specialties match your search. Try doctor or location keywords in the doctor
                                    list, or clear the search.
                                </p>
                            ) : null}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {filteredSpecialties.map((spec) => {
                                    const SpecIcon = spec.Icon;
                                    return (
                                        <button
                                            key={spec.id}
                                            type="button"
                                            onClick={() => handleSelectSpecialty(spec.id)}
                                            className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-lg transition-all duration-300 group text-left flex flex-col items-start h-full"
                                        >
                                            <div
                                                className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 group-hover:scale-110 transition-transform ${spec.color}`}
                                            >
                                                <SpecIcon className="w-7 h-7" strokeWidth={1.75} aria-hidden />
                                            </div>
                                            <h3 className="text-base font-bold text-gray-900 group-hover:text-teal-600 transition-colors">
                                                {spec.name}
                                            </h3>
                                            <p className="text-sm text-gray-500 mt-1">{spec.desc}</p>

                                            <div className="mt-auto pt-3 flex items-center text-teal-600 text-sm font-bold border-t border-gray-100 w-full">
                                                View doctors <span className="ml-1" aria-hidden>→</span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        <section className="w-full" aria-labelledby="doctors-heading">
                            <h2 id="doctors-heading" className="text-lg font-bold text-gray-900 mb-3">
                                Doctors
                                {doctorsListStarted && !doctorsLoading ? (
                                    <span className="text-sm font-normal text-gray-500 ml-2">
                                        ({doctorsTotal}
                                        {doctorQActive ? ` match${doctorsTotal === 1 ? "" : "es"}` : " listed"})
                                    </span>
                                ) : null}
                                {doctorsLoading ? (
                                    <span className="text-sm font-normal text-gray-500 ml-2">Loading…</span>
                                ) : null}
                            </h2>

                            {!doctorsListStarted ? (
                                <div className="bg-white border border-gray-100 rounded-xl p-6 shadow-sm">
                                    <p className="text-sm text-gray-600 mb-4">
                                        Doctor profiles are not loaded automatically. Use the search box to narrow
                                        results, then load the directory in batches of {DOCTORS_PAGE_SIZE}.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => loadDoctorBatch()}
                                        disabled={doctorsLoading}
                                        className="bg-teal-600 text-white px-5 py-2.5 rounded-lg text-sm font-bold hover:bg-teal-700 transition-colors disabled:opacity-50 disabled:pointer-events-none"
                                    >
                                        Load doctors
                                    </button>
                                </div>
                            ) : null}

                            {doctorsListStarted && accumulatedDoctors.length > 0 ? (
                                <p className="text-sm text-gray-500 mb-3">
                                    Loaded {accumulatedDoctors.length} of {doctorsTotal}
                                    {doctorQActive ? " for your search" : ""}
                                    {hasMoreDoctorPages ? " — more available below." : ""}
                                </p>
                            ) : null}

                            {doctorsError ? (
                                <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-4 mt-3">
                                    {doctorsError}
                                </p>
                            ) : null}

                            {doctorsListStarted &&
                            !doctorsLoading &&
                            accumulatedDoctors.length === 0 &&
                            !doctorsError ? (
                                <p className="text-sm text-gray-500 bg-white border border-gray-100 rounded-xl p-4">
                                    {noDoctorMatches
                                        ? "No doctors match your search. Try different keywords or clear the search."
                                        : "No doctors are listed in the directory yet."}
                                </p>
                            ) : null}

                            {accumulatedDoctors.length > 0 ? (
                                <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 list-none p-0 m-0">
                                    {accumulatedDoctors.map((d) => (
                                        <li
                                            key={d.id}
                                            className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-h-full"
                                        >
                                            <div className="min-w-0">
                                                <p className="font-bold text-gray-900">{d.name}</p>
                                                <p className="text-sm text-teal-700 mt-0.5">
                                                    {d.specialization || humanizeSpecialtySlug(d.specialtySlug)}
                                                </p>
                                                {d.hospital ? (
                                                    <p className="text-sm text-gray-600 mt-1">{d.hospital}</p>
                                                ) : null}
                                                {d.location ? (
                                                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                                                        {d.location}
                                                    </p>
                                                ) : null}
                                            </div>
                                            {d.specialtySlug ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.push(
                                                            `/patient/appointments/book?specialty=${encodeURIComponent(d.specialtySlug)}`
                                                        )
                                                    }
                                                    className="shrink-0 bg-teal-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-teal-700 transition-colors"
                                                >
                                                    Book
                                                </button>
                                            ) : null}
                                        </li>
                                    ))}
                                </ul>
                            ) : null}

                            {doctorsListStarted && hasMoreDoctorPages ? (
                                <div className="mt-4">
                                    <button
                                        type="button"
                                        onClick={() => loadDoctorBatch()}
                                        disabled={doctorsLoading}
                                        className="px-5 py-2.5 rounded-lg text-sm font-bold border border-gray-200 bg-white text-gray-800 hover:bg-gray-50 disabled:opacity-50 disabled:pointer-events-none"
                                    >
                                        {doctorsLoading ? "Loading…" : "Load next"}
                                    </button>
                                </div>
                            ) : null}
                        </section>
                    </div>

                    <div className="mt-12 bg-indigo-50 rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border border-indigo-100">
                        <div>
                            <h2 className="text-xl font-bold text-indigo-900 mb-2">Not sure who to consult?</h2>
                            <p className="text-indigo-700 max-w-xl">
                                Use our AI Symptom Checker to get a recommendation based on your symptoms.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => router.push("/patient/appointments/book")}
                            className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200"
                        >
                            Use Symptom Checker
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
