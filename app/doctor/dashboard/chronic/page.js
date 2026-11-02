"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const cred = { credentials: "include" };

export default function ChronicMonitorDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [patients, setPatients] = useState([]);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const meRes = await fetch("/api/doctor/me", cred);
      if (!meRes.ok) {
        router.replace("/doctor/login");
        return;
      }

      const res = await fetch("/api/doctor/chronic-overview", cred);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to load chronic overview");
        setPatients([]);
        return;
      }
      setPatients(Array.isArray(data.patients) ? data.patients : []);
    } catch (e) {
      setError(e?.message || "Failed to load");
      setPatients([]);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="container" style={{ paddingTop: "40px" }}>
        <p className="text-muted">Loading chronic overview…</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: "40px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h1>Chronic monitoring</h1>
          <p className="text-muted">Vitals from Health Monitor for patients with appointments under your practice</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => router.push("/doctor/dashboard")}>
          Back to dashboard
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginTop: "20px" }}>
          {error}
        </div>
      )}

      <div className="card" style={{ marginTop: "24px" }}>
        <div className="card-body">
          <h3>Patients</h3>

          {patients.length === 0 && !error && (
            <div className="alert alert-info" style={{ marginTop: "12px" }}>
              No vitals yet for patients linked to your appointments. When patients log readings in Health Monitor, they
              appear here with threshold alerts.
            </div>
          )}

          {patients.map((p) => (
            <div
              key={p.patientId}
              className="card"
              style={{
                marginTop: "12px",
                cursor: "pointer",
                borderLeft:
                  (p.alerts?.length || 0) + (p.openCareAlerts?.length || 0) > 0 ? "4px solid #ef4444" : undefined,
              }}
              onClick={() => setSelected(p)}
            >
              <div className="card-body">
                <strong>{p.patientName}</strong>
                <div className="text-muted" style={{ fontSize: "14px", marginTop: "4px" }}>
                  {(p.alerts?.length || 0) + (p.openCareAlerts?.length || 0) > 0 ? (
                    <span style={{ color: "#b91c1c" }}>
                      {(p.alerts?.length || 0) + (p.openCareAlerts?.length || 0)} alert
                      {(p.alerts?.length || 0) + (p.openCareAlerts?.length || 0) > 1 ? "s" : ""}
                    </span>
                  ) : (
                    "No current threshold alerts"
                  )}
                  {" · "}
                  {p.recent?.length || 0} recent reading{(p.recent?.length || 0) !== 1 ? "s" : ""}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {selected && (
        <div className="card" style={{ marginTop: "32px" }}>
          <div className="card-body">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
              <h2 style={{ margin: 0 }}>
                {selected.patientName}
              </h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>

            {selected.openCareAlerts?.length > 0 && (
              <div className="alert alert-danger" style={{ marginTop: "16px" }}>
                <strong>Open care alerts (from logged vitals)</strong>
                <ul style={{ margin: "8px 0 0 18px" }}>
                  {selected.openCareAlerts.map((a) => (
                    <li key={a.id}>
                      {a.message}{" "}
                      <span className="text-muted" style={{ fontSize: "12px" }}>
                        ({a.severity})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selected.alerts?.length > 0 && (
              <div className="alert alert-warning" style={{ marginTop: "16px" }}>
                <strong>Latest-reading threshold flags</strong>
                <ul style={{ margin: "8px 0 0 18px" }}>
                  {selected.alerts.map((a, i) => (
                    <li key={i}>{a.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <h4 style={{ marginTop: "20px" }}>Latest by type</h4>
            <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
              {Object.keys(selected.latestByType || {}).length === 0 && (
                <p className="text-muted">No vitals recorded.</p>
              )}
              {Object.values(selected.latestByType || {}).map((v) => (
                <div key={v.type} className="card" style={{ marginTop: 0 }}>
                  <div className="card-body" style={{ padding: "12px 16px" }}>
                    <strong>{v.type}</strong>: {String(v.value)}
                    {v.unit ? ` ${v.unit}` : ""}
                    <div className="text-muted" style={{ fontSize: "13px" }}>
                      {v.label} · {v.date ? new Date(v.date).toLocaleString() : "—"}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <h4 style={{ marginTop: "24px" }}>Recent readings</h4>
            {(selected.recent || []).slice(0, 10).map((r, i) => (
              <div key={r.id || i} className="card" style={{ marginTop: "8px" }}>
                <div className="card-body" style={{ padding: "12px 16px" }}>
                  <strong>{r.type}</strong>: {String(r.value)}
                  {r.unit ? ` ${r.unit}` : ""}
                  <div className="text-muted" style={{ fontSize: "13px" }}>
                    {r.label} · {r.date ? new Date(r.date).toLocaleString() : "—"}
                  </div>
                </div>
              </div>
            ))}

            <div className="alert alert-info" style={{ marginTop: "16px" }}>
              Review trends in context of the full record. Schedule follow-up if readings stay out of range.
            </div>

            <div style={{ marginTop: "16px" }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => router.push(`/doctor/patient/${selected.patientId}`)}>
                Open patient record
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
