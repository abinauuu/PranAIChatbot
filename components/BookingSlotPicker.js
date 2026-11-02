"use client";

import { useMemo, useState, useCallback, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

function startOfDay(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

function toYmd(d) {
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const da = String(d.getDate()).padStart(2, "0");
    return `${y}-${mo}-${da}`;
}

/** @param {string} dateStr YYYY-MM-DD */
function parseYmdLocal(dateStr) {
    const [y, m, d] = dateStr.split("-").map((n) => Number(n));
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

function formatHourButton(h) {
    const display = h > 12 ? h - 12 : h === 0 ? 12 : h;
    const ampm = h >= 12 ? "PM" : "AM";
    return `${display}:00 ${ampm}`;
}

function buildSlotLabel(dateStr, hour) {
    const date = parseYmdLocal(dateStr);
    if (!date) return `${dateStr} at ${formatHourButton(hour)}`;
    const today = startOfDay(new Date());
    const slotDay = startOfDay(date);
    const diffDays = Math.round((slotDay - today) / 86400000);
    const dayLabel =
        diffDays === 0
            ? "Today"
            : diffDays === 1
              ? "Tomorrow"
              : date.toLocaleDateString("en-IN", { weekday: "short", month: "short", day: "numeric" });
    return `${dayLabel} at ${formatHourButton(hour)}`;
}

function slotKey(dateStr, hour) {
    return `${dateStr} | ${hour.toString().padStart(2, "0")}:00`.trim();
}

/** Inline grid so layout survives CSS load order / Tailwind interaction issues */
const CAL_GRID_STYLE = {
    display: "grid",
    gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
    width: "100%",
    minWidth: 0,
};

function getHoursRangeForDate(dateStr, urgency) {
    const endHour = 18;
    const todayYmd = toYmd(startOfDay(new Date()));
    if (dateStr !== todayYmd) {
        return { startHour: 9, endHour };
    }
    const now = new Date();
    let minHour = now.getHours();
    if (now.getMinutes() > 0 || now.getSeconds() > 0 || now.getMilliseconds() > 0) {
        minHour += 1;
    }
    let startHour = Math.max(9, minHour);
    if (urgency === "emergency") {
        const next = Math.max(now.getHours() + 1, 9);
        startHour = Math.min(Math.max(startHour, next), 17);
    }
    return { startHour, endHour };
}

/**
 * @param {{
 *   urgency: string,
 *   occupiedSlotSet: Set<string>,
 *   selectedSlot: { date?: string, time?: string, label?: string } | null,
 *   onChangeSlot: (slot: { date: string, time: string, label: string }) => void,
 * }} props
 */
export default function BookingSlotPicker({ urgency, occupiedSlotSet, selectedSlot, onChangeSlot }) {
    /** Bumps periodically so “today” hour list and validations track the clock (not only on click/navigation). */
    const [pastSlotClock, setPastSlotClock] = useState(0);
    useEffect(() => {
        const id = setInterval(() => setPastSlotClock((n) => n + 1), 30_000);
        return () => clearInterval(id);
    }, []);

    const allowedDates = useMemo(() => {
        const today = startOfDay(new Date());
        const daysToShow = urgency === "emergency" ? 1 : urgency === "urgent" ? 7 : 21;
        const keys = new Set();
        for (let d = 0; d < daysToShow; d++) {
            const dt = new Date(today);
            dt.setDate(today.getDate() + d);
            keys.add(toYmd(dt));
        }
        return keys;
    }, [urgency]);

    const [visibleMonth, setVisibleMonth] = useState(() => {
        const t = new Date();
        return new Date(t.getFullYear(), t.getMonth(), 1);
    });

    const selectedDateStr = selectedSlot?.date || null;

    const calendarCells = useMemo(() => {
        const y = visibleMonth.getFullYear();
        const m = visibleMonth.getMonth();
        const firstDow = new Date(y, m, 1).getDay();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const cells = [];
        for (let i = 0; i < firstDow; i++) {
            cells.push({ type: "pad", key: `pad-${y}-${m}-${i}` });
        }
        const todayStart = startOfDay(new Date());
        for (let day = 1; day <= daysInMonth; day++) {
            const d = new Date(y, m, day);
            const ymdStr = toYmd(d);
            const beforeToday = startOfDay(d) < todayStart;
            const inAllowed = !beforeToday && allowedDates.has(ymdStr);
            cells.push({ type: "day", day, ymd: ymdStr, inAllowed });
        }
        return cells;
    }, [visibleMonth, allowedDates]);

    const canGoPrevMonth = useMemo(() => {
        const t = startOfDay(new Date());
        const vy = visibleMonth.getFullYear();
        const vm = visibleMonth.getMonth();
        const ty = t.getFullYear();
        const tm = t.getMonth();
        return vy > ty || (vy === ty && vm > tm);
    }, [visibleMonth]);

    const goPrevMonth = useCallback(() => {
        setVisibleMonth((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1));
    }, []);

    const goNextMonth = useCallback(() => {
        setVisibleMonth((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1));
    }, []);

    const hourButtons = useMemo(() => {
        if (!selectedDateStr || !allowedDates.has(selectedDateStr)) return [];
        const { startHour, endHour } = getHoursRangeForDate(selectedDateStr, urgency);
        const out = [];
        for (let h = startHour; h < endHour; h++) {
            out.push(h);
        }
        return out;
    }, [selectedDateStr, allowedDates, urgency, pastSlotClock]);

    useEffect(() => {
        if (!selectedSlot?.date || !selectedSlot?.time) return;
        if (!allowedDates.has(selectedSlot.date)) return;
        const { startHour, endHour } = getHoursRangeForDate(selectedSlot.date, urgency);
        const h = Number(String(selectedSlot.time).slice(0, 2));
        if (!Number.isFinite(h) || h < startHour || h >= endHour) {
            onChangeSlot({ date: selectedSlot.date, time: "", label: "" });
        }
    }, [selectedSlot, allowedDates, urgency, onChangeSlot, pastSlotClock]);

    const monthTitle = visibleMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const dowLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const timesForSelectedDay =
        Boolean(selectedDateStr && allowedDates.has(selectedDateStr));

    return (
        <div className="booking-slot-picker" style={{ width: "100%", minWidth: 0 }}>
            <div className="booking-slot-picker__calendar">
                <div className="booking-slot-picker__cal-header">
                    <button
                        type="button"
                        className="btn btn-secondary booking-slot-picker__nav"
                        onClick={goPrevMonth}
                        disabled={!canGoPrevMonth}
                        aria-label="Previous month"
                    >
                        <ChevronLeft className="w-6 h-6" aria-hidden />
                    </button>
                    <span className="booking-slot-picker__month-title">{monthTitle}</span>
                    <button type="button" className="btn btn-secondary booking-slot-picker__nav" onClick={goNextMonth} aria-label="Next month">
                        <ChevronRight className="w-6 h-6" aria-hidden />
                    </button>
                </div>
                <div className="booking-slot-picker__dow-row" style={{ ...CAL_GRID_STYLE, gap: 8, marginBottom: 14 }}>
                    {dowLabels.map((l) => (
                        <div key={l} className="booking-slot-picker__dow">
                            {l}
                        </div>
                    ))}
                </div>
                <div
                    className="booking-slot-picker__grid"
                    style={{ ...CAL_GRID_STYLE, rowGap: 14, columnGap: 10 }}
                >
                    {calendarCells.map((cell) => {
                        if (cell.type === "pad") {
                            return <div key={cell.key} className="booking-slot-picker__cell booking-slot-picker__cell--empty" />;
                        }
                        const { ymd, inAllowed, day } = cell;
                        const isSelected = selectedDateStr === ymd;
                        return (
                            <button
                                key={ymd}
                                type="button"
                                disabled={!inAllowed}
                                title={!inAllowed ? "Not available for this urgency" : `Select ${ymd}`}
                                className={`booking-slot-picker__cell booking-slot-picker__day${!inAllowed ? " booking-slot-picker__day--disabled" : ""}${isSelected ? " booking-slot-picker__day--selected" : ""}`}
                                onClick={() => {
                                    if (!inAllowed) return;
                                    onChangeSlot({ date: ymd, time: "", label: "" });
                                }}
                            >
                                {day}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="booking-slot-picker__times">
                <h3 className="booking-slot-picker__times-title">Available times</h3>
                {timesForSelectedDay ? (
                    <div className="time-slots-grid">
                        {hourButtons.map((h) => {
                            const time = `${h.toString().padStart(2, "0")}:00`;
                            const label = buildSlotLabel(selectedDateStr, h);
                            const key = slotKey(selectedDateStr, h);
                            const taken = occupiedSlotSet.has(key);
                            const sel = selectedSlot?.date === selectedDateStr && selectedSlot?.time === time && !taken;
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    disabled={taken}
                                    title={taken ? "Already booked" : undefined}
                                    className={`time-slot ${taken ? "time-slot--booked" : ""} ${sel ? "selected" : ""}`}
                                    onClick={() => {
                                        if (!taken) onChangeSlot({ date: selectedDateStr, time, label });
                                    }}
                                >
                                    {formatHourButton(h)}
                                    {taken ? " · Booked" : ""}
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <p className="booking-slot-picker__times-placeholder" role="status">
                        {selectedDateStr && !allowedDates.has(selectedDateStr)
                            ? "That date isn’t available for your current urgency window. Choose another day in the calendar."
                            : "Pick a date on the calendar above. Open hours for that day will show here."}
                    </p>
                )}
            </div>
        </div>
    );
}
