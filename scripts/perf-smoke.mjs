#!/usr/bin/env node
/**
 * Lightweight route timing smoke test. Run against a running server:
 *   BASE_URL=http://localhost:3000 node scripts/perf-smoke.mjs
 * Budgets are coarse (local dev); tighten in CI with a stable staging URL.
 */

const base = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

/** HTML routes: budget targets first meaningful paint proxy (TTFB + shell). Override with PERF_FCP_BUDGET_MS (default 2500; use 2000 for stricter SLO). */
const fcpBudget = Number(process.env.PERF_FCP_BUDGET_MS);
const htmlMaxMs = Number.isFinite(fcpBudget) && fcpBudget > 0 ? fcpBudget : 2500;

/** @type {{ path: string, method?: string, maxMs: number, body?: object }[]} */
const checks = [
  { path: '/api/health', method: 'GET', maxMs: 3000 },
  { path: '/api/hospitals', method: 'GET', maxMs: 3000 },
  { path: '/', method: 'GET', maxMs: htmlMaxMs },
  { path: '/patient/register', method: 'GET', maxMs: htmlMaxMs },
];

async function one(check) {
  const url = `${base}${check.path}`;
  const init = {
    method: check.method || 'GET',
    headers: check.body ? { 'Content-Type': 'application/json' } : {},
    body: check.body ? JSON.stringify(check.body) : undefined,
  };
  const t0 = performance.now();
  const res = await fetch(url, init);
  await res.arrayBuffer().catch(() => {});
  const ms = Math.round(performance.now() - t0);
  return { ...check, ms, status: res.status };
}

async function main() {
  const failures = [];
  for (const c of checks) {
    try {
      const r = await one(c);
      const ok = r.ms <= c.maxMs;
      console.log(`${r.method} ${r.path} ${r.status} ${r.ms}ms (max ${c.maxMs}ms) ${ok ? 'OK' : 'SLOW'}`);
      if (!ok) failures.push(r);
    } catch (e) {
      console.error(`FAIL ${c.path}:`, e?.message || e);
      failures.push({ ...c, error: String(e?.message || e) });
    }
  }
  if (failures.length) {
    console.error(`\nperf-smoke: ${failures.length} check(s) failed or exceeded budget.`);
    process.exit(1);
  }
  console.log('\nperf-smoke: all checks passed.');
}

main();
