"use client";

import { useReportWebVitals } from "next/web-vitals";

export default function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    if (process.env.NODE_ENV === "development") {
      return;
    }
    const url = process.env.NEXT_PUBLIC_WEB_VITALS_LOG_ENDPOINT?.trim();
    if (url && typeof fetch === "function") {
      const payload = {
        name: metric.name,
        value: metric.value,
        id: metric.id,
        rating: metric.rating,
        path:
          typeof window !== "undefined" && window.location?.pathname
            ? window.location.pathname
            : undefined,
      };
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {});
    }
  });
  return null;
}
