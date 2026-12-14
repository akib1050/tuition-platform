import { describe, expect, it, vi } from "vitest";
import { validateEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

const base = { DATABASE_URL: "postgresql://u:p@db:5432/x", AUTH_SECRET: "x".repeat(40) };

describe("configuration validation", () => {
  it("accepts a minimal development config", () => {
    expect(validateEnv({ ...base, NODE_ENV: "development" }).ok).toBe(true);
  });
  it("rejects short secrets and missing database", () => {
    const r = validateEnv({ AUTH_SECRET: "short", NODE_ENV: "development" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems.join(" ")).toMatch(/DATABASE_URL|AUTH_SECRET/);
  });
  it("demands https, email and real secrets in production", () => {
    const r = validateEnv({ ...base, NODE_ENV: "production", AUTH_URL: "http://x.com", AUTH_SECRET: "dev-only-secret-change-me-0123456789abcdef", AUTH_GOOGLE_ID: "id" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const text = r.problems.join("\n");
      for (const key of ["AUTH_URL", "EMAIL_SERVER", "AUTH_SECRET", "AUTH_GOOGLE_SECRET"]) expect(text).toContain(key);
    }
    expect(validateEnv({ ...base, NODE_ENV: "production", AUTH_URL: "https://app.example.com", EMAIL_SERVER: "smtp://x", EMAIL_FROM: "a@b.co" }).ok).toBe(true);
    expect(validateEnv({ ...base, NODE_ENV: "production", AUTH_URL: "https://app.example.com", AGENTMAIL_API_KEY: "key", AGENTMAIL_INBOX: "tuitionhub@agentmail.to", EMAIL_FROM: "TuitionHub <tuitionhub@agentmail.to>" }).ok).toBe(true);
  });
});

describe("logger", () => {
  it("writes JSON lines and redacts sensitive fields", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logger.error("boom", { userId: "u1", password: "hunter2", nested: { accessToken: "abc", ok: 1 } });
    const line = JSON.parse(spy.mock.calls[0][0] as string);
    expect(line).toMatchObject({ level: "error", msg: "boom", userId: "u1", password: "[redacted]", nested: { accessToken: "[redacted]", ok: 1 } });
    spy.mockRestore();
  });
});
