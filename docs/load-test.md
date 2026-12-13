# Load test: 2026-12-13

**Setup:**
- Production build (`next start` standalone).
- One Node process, Postgres 16 on the same 2-vCPU machine, and autocannon running there too, so all three shared 2 cores.
- Demo portal with 200 students, 3,600 attendance records and 2 exams.
- 25 concurrent connections for 10 seconds per scenario.
- Command: `npm run load-test` with `SESSION`/`SLUG` set.

| Scenario | req/s | p50 | p97.5 | p99 | errors |
|---|---|---|---|---|---|
| `/api/health` (DB ping) | 958 | 24 ms | 69 ms | 94 ms | 0 |
| Landing page | 307 | 72 ms | 244 ms | 319 ms | 0 |
| Sign-in page | 257 | 82 ms | 285 ms | 366 ms | 0 |
| Portal dashboard (signed in) | 28 | 861 ms | 1053 ms | 1065 ms | 0 |
| Attendance report, 200 students (signed in) | 15 | 1546 ms | 1863 ms | 1881 ms | 0 |
| Students list (signed in) | 68 | 301 ms | 1307 ms | 1437 ms | 0 |

**Single request with no contention:**
- Dashboard: about 25 ms server time.
- Attendance report: about 40 ms. Its HTML is about 420 KB for 200 students.
- Students list: about 10 ms.

**Reading these numbers:**
- Under 25 simultaneous users, latency is CPU queueing on a single-threaded Node process sharing 2 cores with the database and the load generator. It is not slow queries.
- There were no errors or timeouts in any scenario.
- Attendance aggregation now runs as SQL `GROUP BY`, so memory stays flat as records grow.

**Capacity guidance:**
- One process handles about 30 portal page loads per second, roughly 1,800 per minute. That's well above an early-stage SaaS.
- Scale horizontally: 2+ replicas on Docker, or Vercel autoscaling.
- Keep the database in the same region as the app.

**Peak exam load:**
- Autosave posts at most once per answer change plus every 10 s.
- 300 students writing at once is about 30 saves per second, within one process's capacity.
- Run this test on staging hardware before your first large exam.
