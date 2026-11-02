"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import { formatSlotForDisplay } from "@/lib/historyDisplay";

/** Pixels per minute in the 24h day column — higher = taller hour rows and more readable events */
const PX_PER_MIN_DAY = 1.28;
const MIN_EVENT_BLOCK_PX = 44;
const LIST_PREVIEW_MAX = 2;

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

function startOfWeek(d) {
  const x = startOfDay(d);
  const day = x.getDay(); // 0 Sun
  const diff = (day + 6) % 7; // monday=0
  return addDays(x, -diff);
}

function startOfMonth(d) {
  const x = new Date(d);
  x.setDate(1);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addMonths(d, n) {
  const x = new Date(d);
  x.setMonth(x.getMonth() + n);
  return x;
}

function lastDayOfMonth(d) {
  const x = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  x.setHours(0, 0, 0, 0);
  return x;
}

function sameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function parseSlotToStart(slot) {
  const s = String(slot || "").trim();
  if (!s) return null;
  const parts = s.split("|").map((p) => p.trim());
  const datePart = parts[0];
  const timePart = parts[1];

  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    let hh = 9;
    let mm = 0;
    if (timePart) {
      const m24 = /^(\d{1,2}):(\d{2})/.exec(timePart);
      if (m24) {
        hh = Number(m24[1]);
        mm = Number(m24[2]);
      } else {
        const m12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)\s*$/i.exec(timePart);
        if (m12) {
          let h12 = Number(m12[1]);
          const isPm = /^PM$/i.test(m12[3]);
          const isAm = /^AM$/i.test(m12[3]);
          if (isPm && h12 !== 12) h12 += 12;
          if (isAm && h12 === 12) h12 = 0;
          hh = h12;
          mm = Number(m12[2]);
        }
      }
    }
    const d = new Date(`${datePart}T00:00:00`);
    if (isNaN(d.getTime())) return null;
    d.setHours(hh, mm, 0, 0);
    return d;
  }

  const isoGuess = datePart || s;
  const d = new Date(isoGuess);
  return isNaN(d.getTime()) ? null : d;
}

function humanizeSlug(s) {
  if (!s || typeof s !== "string") return "";
  return s
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/** Minutes from `dayStart` to `t` (same calendar day clip for layout) */
function minutesSinceDayStart(t, dayStart) {
  const ms = t.getTime() - dayStart.getTime();
  return Math.max(0, Math.floor(ms / 60000));
}

function buildMonthGrid(monthAnchor) {
  const monthStart = startOfMonth(monthAnchor);
  const monthEnd = lastDayOfMonth(monthAnchor);
  const gridStart = startOfWeek(monthStart);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  return { monthStart, monthEnd, cells };
}

export default function PatientAppointmentsCalendar({ appointments = [] }) {
  const [monthCursor, setMonthCursor] = useState(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState(null);
  const [selected, setSelected] = useState(null);

  const closeDetail = useCallback(() => setSelected(null), []);

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeDetail();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [selected, closeDetail]);

  const events = useMemo(() => {
    const out = [];
    for (const a of appointments) {
      const start = parseSlotToStart(a.slot);
      if (!start) continue;
      const end = new Date(start.getTime() + 30 * 60 * 1000);
      out.push({
        id: a.id || `${a.patientId || "p"}:${a.slot}`,
        start,
        end,
        raw: a,
      });
    }
    return out;
  }, [appointments]);

  const appointmentsByDayKey = useMemo(() => {
    const m = new Map();
    for (const e of events) {
      const k = startOfDay(e.start).toDateString();
      m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  }, [events]);

  const dayEventsByDayKey = useMemo(() => {
    const m = new Map();
    for (const e of events) {
      const k = startOfDay(e.start).toDateString();
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(e);
    }
    for (const list of m.values()) {
      list.sort((a, b) => a.start.getTime() - b.start.getTime());
    }
    return m;
  }, [events]);

  const { monthStart, monthEnd, cells } = useMemo(
    () => buildMonthGrid(monthCursor),
    [monthCursor]
  );

  const monthTitle = monthCursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const today = startOfDay(new Date());

  const dayStart = selectedDay ? startOfDay(selectedDay) : null;
  const dayEnd = dayStart ? addDays(dayStart, 1) : null;

  const dayEvents = useMemo(() => {
    if (!dayStart || !dayEnd) return [];
    return events.filter((e) => e.start < dayEnd && e.end > dayStart);
  }, [events, dayStart, dayEnd]);

  const dayGridHeight = 24 * 60 * PX_PER_MIN_DAY;
  const dayHourLabels = Array.from({ length: 24 }, (_, i) => i);

  const goToday = () => {
    const n = new Date();
    const t = startOfDay(n);
    setMonthCursor(startOfMonth(n));
    setSelectedDay(t);
  };

  return (
    <div className="appointments-card" style={{ padding: 0 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 18px",
          borderBottom: "1px solid rgba(15, 118, 110, 0.12)",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setMonthCursor((m) => startOfMonth(addMonths(m, -1)))}
          >
            Prev
          </button>
          <button type="button" className="btn btn-secondary" onClick={goToday}>
            Today
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setMonthCursor((m) => startOfMonth(addMonths(m, 1)))}
          >
            Next
          </button>
        </div>
        <div style={{ fontWeight: 700, color: "var(--primary-800)" }}>{monthTitle}</div>
      </div>

      {/* Month grid */}
      <div style={{ padding: "14px 18px 18px" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: 4,
            marginBottom: 8,
          }}
        >
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => (
            <div
              key={w}
              style={{
                fontSize: 11,
                fontWeight: 700,
                color: "var(--neutral-500)",
                textAlign: "center",
                padding: "4px 0",
              }}
            >
              {w}
            </div>
          ))}
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: 4,
          }}
        >
          {cells.map((d) => {
            const inMonth = d >= monthStart && d <= monthEnd;
            const isToday = sameDay(d, today);
            const isSelected = selectedDay != null && sameDay(d, selectedDay);
            const key = startOfDay(d).toDateString();
            const count = appointmentsByDayKey.get(key) || 0;
            const previews = (dayEventsByDayKey.get(key) || []).slice(0, LIST_PREVIEW_MAX);
            const rest = Math.max(0, count - previews.length);
            return (
              <button
                key={d.toISOString()}
                type="button"
                onClick={() => setSelectedDay(startOfDay(d))}
                style={{
                  minHeight: 72,
                  padding: "6px 4px 8px",
                  borderRadius: 12,
                  border: isSelected
                    ? "2px solid rgba(20, 184, 166, 0.75)"
                    : isToday
                      ? "1px solid rgba(20, 184, 166, 0.45)"
                      : "1px solid rgba(15, 118, 110, 0.10)",
                  background: isSelected
                    ? "rgba(20, 184, 166, 0.14)"
                    : isToday
                      ? "rgba(20, 184, 166, 0.06)"
                      : "var(--bg-primary, #fff)",
                  color: inMonth ? "var(--primary-900)" : "var(--neutral-400)",
                  cursor: "pointer",
                  textAlign: "left",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "stretch",
                  justifyContent: "flex-start",
                  gap: 3,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 4,
                    width: "100%",
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 700, textAlign: "left" }}>{d.getDate()}</span>
                  {isToday && (
                    <span
                      style={{
                        fontSize: 8,
                        fontWeight: 800,
                        color: isSelected ? "var(--primary-900)" : "rgba(20, 184, 166, 0.9)",
                        textTransform: "uppercase",
                        letterSpacing: "0.02em",
                        flexShrink: 0,
                      }}
                    >
                      Today
                    </span>
                  )}
                </div>
                {count > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 2,
                      width: "100%",
                      marginTop: 2,
                    }}
                    aria-label={`${count} appointment${count === 1 ? "" : "s"}`}
                  >
                    {previews.map((e) => {
                      const label = (e.raw?.doctorName || "Visit").trim() || "Visit";
                      const short =
                        label.length > 12 ? `${label.slice(0, 11)}…` : label;
                      const t = e.start.toLocaleTimeString(undefined, {
                        hour: "numeric",
                        minute: "2-digit",
                      });
                      return (
                        <div
                          key={e.id}
                          style={{
                            fontSize: 9,
                            lineHeight: 1.2,
                            fontWeight: 600,
                            color: "var(--primary-800)",
                            background: "rgba(20, 184, 166, 0.12)",
                            borderRadius: 6,
                            padding: "2px 4px",
                            border: "1px solid rgba(20, 184, 166, 0.2)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                          title={`${t} — ${label}`}
                        >
                          {t} {short}
                        </div>
                      );
                    })}
                    {rest > 0 && (
                      <span style={{ fontSize: 9, fontWeight: 700, color: "var(--neutral-500)" }}>
                        +{rest} more
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Daily 24h vertical timeline (opens when a day is selected) */}
      {selectedDay && dayStart && (
        <div
          style={{
            borderTop: "1px solid rgba(15, 118, 110, 0.12)",
            padding: "0 0 16px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "14px 18px 10px",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setSelectedDay(null)}
            >
              ← Month
            </button>
            <div style={{ fontWeight: 800, color: "var(--primary-800)", fontSize: "1.05rem" }}>
              {selectedDay.toLocaleDateString(undefined, {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </div>
          </div>

          <div style={{ padding: "0 18px" }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "56px 1fr",
                maxHeight: "min(70vh, 720px)",
                overflowY: "auto",
                border: "1px solid rgba(15, 118, 110, 0.12)",
                borderRadius: 16,
              }}
            >
              <div
                style={{
                  borderRight: "1px solid rgba(15, 118, 110, 0.10)",
                  paddingTop: 0,
                  background: "rgba(15, 118, 110, 0.03)",
                }}
              >
                {dayHourLabels.map((h) => (
                  <div
                    key={h}
                    style={{
                      height: 60 * PX_PER_MIN_DAY,
                      fontSize: 11,
                      color: "var(--neutral-500)",
                      paddingLeft: 8,
                      paddingTop: 2,
                      boxSizing: "border-box",
                    }}
                  >
                    {String(h).padStart(2, "0")}:00
                  </div>
                ))}
              </div>
              <div
                style={{
                  position: "relative",
                  height: dayGridHeight,
                  backgroundColor: "rgba(15, 118, 110, 0.02)",
                  backgroundImage: `
                    linear-gradient(to bottom, rgba(15,118,110,0.14) 1px, transparent 1px),
                    linear-gradient(to bottom, rgba(15,118,110,0.05) 1px, transparent 1px)
                  `,
                  backgroundSize: `100% ${60 * PX_PER_MIN_DAY}px, 100% ${15 * PX_PER_MIN_DAY}px`,
                }}
              >
                {dayEvents.map((e) => {
                  const segStart = e.start < dayStart ? dayStart : e.start;
                  const segEnd = e.end > dayEnd ? dayEnd : e.end;
                  const startMin = minutesSinceDayStart(segStart, dayStart);
                  const endMin = minutesSinceDayStart(segEnd, dayStart);
                  const top = startMin * PX_PER_MIN_DAY;
                  const rawH = (endMin - startMin) * PX_PER_MIN_DAY;
                  const height = Math.max(MIN_EVENT_BLOCK_PX, rawH);
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setSelected(e.raw)}
                      style={{
                        position: "absolute",
                        left: 8,
                        right: 8,
                        top,
                        height,
                        padding: "8px 12px",
                        borderRadius: 12,
                        border: "1px solid rgba(20,184,166,0.32)",
                        background: "linear-gradient(180deg, rgba(20,184,166,0.2) 0%, rgba(20,184,166,0.1) 100%)",
                        color: "var(--primary-900)",
                        textAlign: "left",
                        cursor: "pointer",
                        overflow: "hidden",
                        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-start",
                        justifyContent: "center",
                        gap: 4,
                        boxSizing: "border-box",
                      }}
                      title={e.raw?.doctorName || "Appointment"}
                    >
                      <div style={{ fontSize: 14, fontWeight: 800, lineHeight: 1.25, letterSpacing: "-0.01em" }}>
                        {e.raw?.doctorName || "Appointment"}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9 }}>
                        {e.start.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                        {" – "}
                        {e.end.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="appt-cal-detail-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
            background: "rgba(15, 23, 42, 0.45)",
            backdropFilter: "blur(4px)",
          }}
          onClick={closeDetail}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "min(92vw, 640px)",
              maxHeight: "min(92vh, 880px)",
              overflowY: "auto",
              borderRadius: 24,
              background: "var(--bg-primary, #fff)",
              border: "1px solid rgba(15, 118, 110, 0.2)",
              boxShadow: "0 28px 72px rgba(15, 23, 42, 0.24)",
              padding: "28px 28px 22px",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
              <h2
                id="appt-cal-detail-title"
                style={{
                  margin: 0,
                  fontSize: "1.35rem",
                  fontWeight: 800,
                  color: "var(--primary-900)",
                  lineHeight: 1.3,
                }}
              >
                {selected.doctorName || "Appointment"}
              </h2>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flexShrink: 0, padding: "8px 12px" }}
                onClick={closeDetail}
                aria-label="Close appointment details"
              >
                ✕
              </button>
            </div>

            <dl
              style={{
                margin: "22px 0 0",
                display: "grid",
                gridTemplateColumns: "minmax(120px, 34%) 1fr",
                gap: "14px 16px",
                fontSize: 15,
                alignItems: "start",
              }}
            >
              {selected.status && (
                <>
                  <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Status</dt>
                  <dd style={{ margin: 0, color: "var(--neutral-800)" }}>{String(selected.status)}</dd>
                </>
              )}
              <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Visit time</dt>
              <dd style={{ margin: 0, color: "var(--neutral-800)" }}>{formatSlotForDisplay(selected.slot)}</dd>
              {(selected.doctorType || selected.appointmentType) && (
                <>
                  <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Type</dt>
                  <dd style={{ margin: 0, color: "var(--neutral-800)" }}>
                    {humanizeSlug(selected.appointmentType) || "Consultation"}
                    {selected.doctorType ? ` · ${humanizeSlug(selected.doctorType)}` : ""}
                  </dd>
                </>
              )}
              {selected.urgency && (
                <>
                  <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Urgency</dt>
                  <dd style={{ margin: 0, color: "var(--neutral-800)", textTransform: "capitalize" }}>
                    {String(selected.urgency)}
                  </dd>
                </>
              )}
              {selected.symptoms && (
                <>
                  <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Notes / symptoms</dt>
                  <dd style={{ margin: 0, color: "var(--neutral-800)", lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                    {selected.symptoms}
                  </dd>
                </>
              )}
              {Array.isArray(selected.vaccines) && selected.vaccines.length > 0 && (
                <>
                  <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Vaccines</dt>
                  <dd style={{ margin: 0, color: "var(--neutral-800)" }}>
                    {selected.vaccines.map((v) => (typeof v === "string" ? v : v?.name || "")).filter(Boolean).join(", ")}
                  </dd>
                </>
              )}
              {selected.createdAt && (
                <>
                  <dt style={{ color: "var(--neutral-500)", fontWeight: 600, fontSize: 14 }}>Booked</dt>
                  <dd style={{ margin: 0, color: "var(--neutral-600)", fontSize: 14 }}>
                    {new Date(selected.createdAt).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </dd>
                </>
              )}
            </dl>

            <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-primary" onClick={closeDetail}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
