"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getTermsAndPrivacySections, TERMS_SERVICE_NAME } from "@/lib/legal/medbotTermsAndPrivacy";

export default function TermsAndPrivacyModal({ open, onClose, version }) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!open) return null;
    if (!mounted) return null;

    const sections = getTermsAndPrivacySections();

    const content = (
        <div
            className="fixed inset-0 z-500 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="terms-modal-title"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] sm:max-h-[85vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
                <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 border-b border-slate-100 shrink-0">
                    <div>
                        <h2 id="terms-modal-title" className="text-lg font-bold text-slate-900">
                            Terms of Service &amp; Privacy Policy
                        </h2>
                        <p className="text-xs text-slate-500 mt-1">
                            {TERMS_SERVICE_NAME}
                            {version ? (
                                <>
                                    {" "}
                                    · version <strong>{version}</strong>
                                </>
                            ) : null}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="shrink-0 w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 transition-colors"
                        aria-label="Close"
                    >
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 text-sm text-slate-700 leading-relaxed space-y-6">
                    {sections.map((s) => (
                        <section key={s.heading}>
                            <h3 className="font-bold text-slate-900 text-sm mb-2">{s.heading}</h3>
                            <div className="space-y-3 text-xs sm:text-sm">
                                {s.paragraphs.map((p, i) => (
                                    <p key={i}>{p}</p>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>

                <div className="px-5 py-4 border-t border-slate-100 shrink-0 bg-slate-50/80 rounded-b-2xl">
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-3 rounded-xl transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );

    return createPortal(content, document.body);
}
