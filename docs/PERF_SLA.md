# Performance SLA (Hexora)

## Product target

- **Stretch goal:** Largest Contentful Paint (LCP) **under 2 seconds** and First Contentful Paint (FCP) **under 2 seconds** on critical patient-facing routes over fast desktop networks.
- **CI gate (incremental):** [lighthouserc.json](../lighthouserc.json) currently asserts **FCP ≤ 2800 ms** and **LCP ≤ 3200 ms** (desktop preset) so merges catch regressions without flaky hard fails on shared runners. Tighten these numbers as the app consistently clears them.

## Instrumentation

- Client: [components/WebVitalsReporter.js](../components/WebVitalsReporter.js) → optional `POST /api/metrics/vitals`.
- CI: [`.github/workflows/performance.yml`](../.github/workflows/performance.yml), `npm run perf:lhci`, [scripts/perf-smoke.mjs](../scripts/perf-smoke.mjs).

## Implementation levers

- Code-split heavy chat UI via `next/dynamic` on `/chat` and `/visit`.
- Keep [app/page.js](../app/page.js) redirect minimal (no large client graphs).
- Trim [next/font](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) subsets (weights actually used in CSS).
