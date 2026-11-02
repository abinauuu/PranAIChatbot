"use client";

import { Ambulance, Phone, Building2, X } from "lucide-react";
import { ESCALATION_UI_LINES } from "@/lib/escalation/playbooks";
import { getEmergencyPrimaryTelDigits, getEmergencyAltTelDigits, telHref } from "@/lib/escalation/dialConfig";

export default function EmergencyModal({ isOpen, onClose, triggerSource = "manual" }) {
    if (!isOpen) return null;

    const primaryTel = getEmergencyPrimaryTelDigits();
    const altTel = getEmergencyAltTelDigits();

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-red-900/90 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border-4 border-red-600 animate-in zoom-in-95 duration-300 relative">

                <div className="bg-red-600 p-6 text-center animate-pulse">
                    <div className="mx-auto w-16 h-16 bg-white rounded-full flex items-center justify-center mb-2 shadow-lg">
                        <svg className="w-10 h-10 text-red-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                            <line x1="12" y1="9" x2="12" y2="13" />
                            <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                    </div>
                    <h2 className="text-3xl font-black text-white uppercase tracking-wider">Emergency Alert</h2>
                    <p className="text-red-100 font-medium mt-1">
                        {triggerSource === "triage" ? "CRITICAL SYMPTOMS DETECTED" : "EMERGENCY ASSISTANCE"}
                    </p>
                </div>

                <div className="p-8 space-y-6">
                    <div className="text-center space-y-2">
                        <p className="text-gray-900 font-bold text-lg">
                            Do not use this app for emergencies.
                        </p>
                        <p className="text-gray-600">
                            {ESCALATION_UI_LINES.emergencyFirst} Use your local emergency number or ambulance line; seek immediate in-person care for chest pain, trouble breathing, or severe injury.
                        </p>
                    </div>

                    <div className="space-y-4">
                        <button
                            type="button"
                            onClick={() => { window.location.href = telHref(primaryTel); }}
                            className="w-full bg-red-600 hover:bg-red-700 text-white p-5 rounded-xl flex items-center justify-between group transition-all shadow-lg hover:shadow-red-200 transform hover:-translate-y-1"
                        >
                            <div className="text-left flex items-center gap-3">
                                <Ambulance className="w-8 h-8 shrink-0 text-white opacity-95" strokeWidth={2} aria-hidden />
                                <div>
                                    <span className="block text-xl font-bold">Call ambulance / emergency ({primaryTel})</span>
                                    <span className="text-red-100 text-sm">Tap to call immediately</span>
                                </div>
                            </div>
                            <svg className="w-8 h-8 opacity-80 group-hover:scale-110 transition-transform shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                            </svg>
                        </button>

                        <div className="grid grid-cols-2 gap-4">
                            <button
                                type="button"
                                onClick={() => { window.location.href = telHref(altTel); }}
                                className="bg-gray-100 hover:bg-gray-200 text-gray-800 p-4 rounded-xl font-bold flex flex-col items-center justify-center gap-2 transition-colors border-2 border-transparent hover:border-gray-300"
                            >
                                <Phone className="w-7 h-7 text-gray-700" strokeWidth={2} aria-hidden />
                                Call {altTel}
                            </button>

                            <button
                                type="button"
                                onClick={() => { window.open("https://www.google.com/maps/search/hospitals+near+me", "_blank"); }}
                                className="bg-blue-50 hover:bg-blue-100 text-blue-700 p-4 rounded-xl font-bold flex flex-col items-center justify-center gap-2 transition-colors border-2 border-transparent hover:border-blue-200"
                            >
                                <Building2 className="w-7 h-7 text-blue-700" strokeWidth={2} aria-hidden />
                                Nearest Hospital
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-col gap-2 pt-2 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl border-2 border-gray-200 bg-white text-gray-800 font-semibold text-sm hover:bg-gray-50 hover:border-gray-300 transition-colors"
                        >
                            <X className="w-5 h-5 shrink-0" strokeWidth={2} aria-hidden />
                            Quit SOS mode
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full text-center text-gray-400 hover:text-gray-600 font-medium text-xs py-1 underline"
                        >
                            I am safe / false alarm
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
