import { z } from "zod";

/**
 * Validated server configuration. In production a bad config stops the server at boot
 * (see instrumentation.ts) instead of failing on the first request.
 */
const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url("DATABASE_URL must be a postgres connection URL"),
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters (run: npx auth secret)"),
    AUTH_URL: z.string().url().optional(),
    AUTH_GOOGLE_ID: z.string().optional(),
    AUTH_GOOGLE_SECRET: z.string().optional(),
    EMAIL_SERVER: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    AGENTMAIL_API_KEY: z.string().optional(),
    AGENTMAIL_INBOX: z.string().optional(),
    PLATFORM_ADMIN_EMAILS: z.string().optional(),
    SUPPORT_EMAIL: z.string().email().optional(),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).optional(),
    // Set ONLY by the end-to-end test runner (production build on http://localhost). Never in a real deployment.
    E2E: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== "production" || env.E2E === "1") return;
    if (!env.AUTH_URL?.startsWith("https://")) ctx.addIssue({ code: "custom", path: ["AUTH_URL"], message: "must be the public https:// URL in production" });
    if (Boolean(env.AUTH_GOOGLE_ID) !== Boolean(env.AUTH_GOOGLE_SECRET)) ctx.addIssue({ code: "custom", path: ["AUTH_GOOGLE_SECRET"], message: "set both AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET" });
    const emailReady = Boolean(env.EMAIL_SERVER || env.AGENTMAIL_API_KEY);
    if (!emailReady) ctx.addIssue({ code: "custom", path: ["EMAIL_SERVER"], message: "required in production (sign-in links and invitations are emailed)" });
    if (emailReady && !env.EMAIL_FROM) ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "set the sender address" });
    if (env.AGENTMAIL_API_KEY && !env.AGENTMAIL_INBOX) ctx.addIssue({ code: "custom", path: ["AGENTMAIL_INBOX"], message: "set the AgentMail inbox address" });
    if (/change-me|dev-only/i.test(env.AUTH_SECRET)) ctx.addIssue({ code: "custom", path: ["AUTH_SECRET"], message: "is a development placeholder" });
  });

export type ServerEnv = z.infer<typeof schema>;

export function validateEnv(source: Record<string, string | undefined> = process.env) {
  const parsed = schema.safeParse(source);
  if (parsed.success) return { ok: true as const, env: parsed.data };
  return { ok: false as const, problems: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
}
