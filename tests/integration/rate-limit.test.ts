import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { rateLimit } from "@/server/rate-limit";
import { resetDb, testDb } from "../helpers/db";

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

describe("rate limiting", () => {
  const cfg = { limit: 3, windowMs: 60_000 };
  const t0 = new Date("2030-01-01T00:00:00Z");

  it("allows up to the limit, then refuses with a retry time", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await rateLimit(testDb, "k", cfg, new Date(t0.getTime() + i * 1000)));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false]);
    expect(results[3].retryAfterSeconds).toBe(57);
  });

  it("resets after the window and keeps keys separate", async () => {
    for (let i = 0; i < 3; i++) await rateLimit(testDb, "a", cfg, t0);
    expect((await rateLimit(testDb, "a", cfg, t0)).ok).toBe(false);
    expect((await rateLimit(testDb, "b", cfg, t0)).ok).toBe(true);
    expect((await rateLimit(testDb, "a", cfg, new Date(t0.getTime() + 61_000))).ok).toBe(true);
  });

  it("counts correctly under concurrency", async () => {
    const rs = await Promise.all(Array.from({ length: 10 }, () => rateLimit(testDb, "c", cfg, t0)));
    expect(rs.filter((r) => r.ok)).toHaveLength(3);
  });
});
