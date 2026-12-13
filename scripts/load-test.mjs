#!/usr/bin/env node
/**
 * Quick load test with autocannon against a running server (use a production build).
 *   BASE_URL=http://localhost:3000 SESSION=<authjs.session-token> SLUG=demo-coaching node scripts/load-test.mjs
 * SESSION/SLUG are optional; with them, authenticated portal pages are included.
 * Never point this at production without warning your users and provider.
 */
import autocannon from "autocannon";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const DURATION = Number(process.env.DURATION ?? 15);
const CONNECTIONS = Number(process.env.CONNECTIONS ?? 25);
const cookie = process.env.SESSION ? `authjs.session-token=${process.env.SESSION}` : undefined;
const slug = process.env.SLUG;

const scenarios = [
  { name: "health (DB ping)", path: "/api/health" },
  { name: "landing page", path: "/" },
  { name: "sign-in page", path: "/signin" },
  ...(cookie && slug
    ? [
        { name: "portal dashboard (auth)", path: `/p/${slug}`, auth: true },
        { name: "attendance report (auth)", path: `/p/${slug}/attendance/report`, auth: true },
        { name: "students list (auth)", path: `/p/${slug}/students`, auth: true },
      ]
    : []),
];

const rows = [];
for (const s of scenarios) {
  const r = await autocannon({
    url: BASE + s.path, connections: CONNECTIONS, duration: DURATION,
    headers: s.auth ? { cookie } : {},
  });
  rows.push({
    scenario: s.name,
    "req/s": Math.round(r.requests.average),
    "p50 ms": r.latency.p50,
    "p97.5 ms": r.latency.p97_5,
    "p99 ms": r.latency.p99,
    "non-2xx": r.non2xx,
    errors: r.errors + r.timeouts,
  });
}
console.log(`\n${BASE} · ${CONNECTIONS} concurrent connections · ${DURATION}s per scenario\n`);
console.table(rows);
const bad = rows.filter((r) => r["non-2xx"] > 0 || r.errors > 0);
process.exit(bad.length ? 1 : 0);
