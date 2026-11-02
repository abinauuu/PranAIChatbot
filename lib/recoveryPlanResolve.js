/**
 * Pick a recovery plan template key from JSON plans + patient surgery list.
 * Plans object shape: { [key]: { title, duration_days, ... } }
 */
export function resolveRecoveryPlanKey(surgeries, plansData) {
  if (!plansData || typeof plansData !== "object") return null;
  const keys = Object.keys(plansData).filter(
    (k) => plansData[k] && typeof plansData[k] === "object" && plansData[k].title
  );
  if (keys.length === 0) return null;

  const textFromSurgery = (s) => {
    if (typeof s === "string") return s;
    if (!s || typeof s !== "object") return "";
    return [s.type, s.procedure, s.name, s.title, s.diagnosis, s.notes]
      .filter(Boolean)
      .join(" ");
  };

  const haystack = (Array.isArray(surgeries) ? surgeries : [])
    .map((s) => textFromSurgery(s).toLowerCase())
    .join(" ")
    .trim();

  if (!haystack) return null;

  const rules = [
    { key: "total_knee_replacement", needles: ["knee replacement", "total knee", "tkr", "arthroplasty knee"] },
    { key: "hip_replacement", needles: ["hip replacement", "total hip", "thr", "arthroplasty hip"] },
    { key: "appendectomy", needles: ["appendectomy", "appendix", "appendic"] },
    {
      key: "cholecystectomy",
      needles: ["cholecystectomy", "gallbladder", "gall bladder", "lap chole"],
    },
  ];

  for (const { key, needles } of rules) {
    if (!keys.includes(key)) continue;
    if (needles.some((n) => haystack.includes(n))) return key;
  }

  for (const key of keys) {
    const title = String(plansData[key].title || "").toLowerCase();
    if (!title) continue;
    const words = title.split(/\s+/).filter((w) => w.length > 3);
    for (const w of words) {
      if (haystack.includes(w)) return key;
    }
  }

  return null;
}
