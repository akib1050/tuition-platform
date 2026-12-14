import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { validateEnv } = await import("@/lib/env");
  const { logger } = await import("@/lib/logger");
  const result = validateEnv();
  if (!result.ok) {
    logger.error("Invalid configuration", { problems: result.problems });
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Invalid configuration:\n- ${result.problems.join("\n- ")}`);
    }
  } else {
    logger.info("Server starting", { env: result.env.NODE_ENV, google: Boolean(result.env.AUTH_GOOGLE_ID), email: Boolean(result.env.EMAIL_SERVER || result.env.AGENTMAIL_API_KEY) });
  }
}

/** Every server-side error, as one structured log line (hook an error tracker in here). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  const { logger } = await import("@/lib/logger");
  const e = err as Error & { digest?: string };
  logger.error("Request failed", {
    message: e?.message, digest: e?.digest, stack: e?.stack,
    path: request.path, method: request.method, route: context.routePath, kind: context.routeType,
  });
};
