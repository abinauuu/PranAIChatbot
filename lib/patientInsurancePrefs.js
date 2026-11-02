export function newPrefId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** @param {Record<string, unknown>|null|undefined} p */
export function insurancePoliciesFromPrefs(p) {
  const arr = p?.insurancePolicies;
  if (Array.isArray(arr) && arr.length > 0) {
    return arr.map((row) => ({
      id: typeof row?.id === "string" && row.id ? row.id : newPrefId(),
      payerId: row?.payerId || "",
      memberId: row?.memberId || "",
      groupNumber: row?.groupNumber || "",
    }));
  }
  const leg = p?.insurance;
  if (
    leg &&
    (String(leg.payerId || "").trim() ||
      String(leg.memberId || "").trim() ||
      String(leg.groupNumber || "").trim())
  ) {
    return [
      {
        id: newPrefId(),
        payerId: leg.payerId || "",
        memberId: leg.memberId || "",
        groupNumber: leg.groupNumber || "",
      },
    ];
  }
  return [{ id: newPrefId(), payerId: "", memberId: "", groupNumber: "" }];
}

/** Policies actually saved (no placeholder empty row) — for read-only display. */
/** @param {Record<string, unknown>|null|undefined} p */
export function savedInsurancePoliciesList(p) {
  const arr = p?.insurancePolicies;
  if (Array.isArray(arr) && arr.length > 0) {
    const out = arr
      .filter(
        (row) =>
          String(row?.payerId || "").trim() ||
          String(row?.memberId || "").trim() ||
          String(row?.groupNumber || "").trim()
      )
      .map((row) => ({
        id: typeof row?.id === "string" && row.id ? row.id : newPrefId(),
        payerId: row?.payerId || "",
        memberId: row?.memberId || "",
        groupNumber: row?.groupNumber || "",
      }));
    if (out.length > 0) return out;
  }
  const leg = p?.insurance;
  if (
    leg &&
    (String(leg.payerId || "").trim() ||
      String(leg.memberId || "").trim() ||
      String(leg.groupNumber || "").trim())
  ) {
    return [
      {
        id: newPrefId(),
        payerId: leg.payerId || "",
        memberId: leg.memberId || "",
        groupNumber: leg.groupNumber || "",
      },
    ];
  }
  return [];
}
