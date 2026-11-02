"use client";

/**
 * Compact sparkline for wellness metrics (mood 1–5, vitals, etc.).
 * @param {{ values: number[], yMin: number, yMax: number, color?: string, height?: number, emptyMessage?: string }} props
 */
export default function MiniTrendChart({
  values,
  yMin,
  yMax,
  color = "#6366f1",
  height = 76,
  emptyMessage = "Not enough data yet",
}) {
  if (!values || values.length < 2) {
    return (
      <div className="mh-trend-chart-empty" role="img" aria-label={emptyMessage}>
        {emptyMessage}
      </div>
    );
  }

  const width = 320;
  const pad = 6;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const rng = yMax - yMin || 1;

  const pts = values.map((val, i) => {
    const x = pad + (i / (values.length - 1)) * innerW;
    const n = Number(val);
    const clamped = Math.min(yMax, Math.max(yMin, n));
    const y = pad + innerH - ((clamped - yMin) / rng) * innerH;
    return { x, y };
  });

  const line = pts.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="mh-trend-chart-svg"
      preserveAspectRatio="none"
      aria-hidden
    >
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3" fill={color} />
      ))}
    </svg>
  );
}
