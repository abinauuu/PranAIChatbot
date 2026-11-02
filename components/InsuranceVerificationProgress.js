"use client";

/**
 * @param {{ phase: 'idle' | 'eligibility' | 'coverage' | 'done' }} props
 */
export default function InsuranceVerificationProgress({ phase }) {
  const eDone = phase === "coverage" || phase === "done";
  const cDone = phase === "done";

  return (
    <div style={{ marginBottom: 14 }}>
      <p className="text-muted m-0 mb-2" style={{ fontSize: 13 }}>
        Verification progress
      </p>
      <div className="flex gap-2 items-center">
        <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--neutral-200)" }}>
          <div
            className="h-full transition-all duration-500"
            style={{
              width: eDone ? "100%" : phase === "eligibility" ? "55%" : "8%",
              background: "var(--primary-500, #0d9488)",
            }}
          />
        </div>
        <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: "var(--neutral-200)" }}>
          <div
            className="h-full transition-all duration-500"
            style={{
              width: cDone ? "100%" : eDone && phase !== "done" ? "60%" : "0%",
              background: "var(--primary-500, #0d9488)",
            }}
          />
        </div>
      </div>
      <div className="flex justify-between gap-2 mt-1" style={{ fontSize: 12, color: "var(--neutral-600)" }}>
        <span>Eligibility</span>
        <span>Coverage estimate</span>
      </div>
    </div>
  );
}
